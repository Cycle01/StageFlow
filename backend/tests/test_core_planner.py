"""Exercise the Wave 3 paths through FastAPI, with an isolated clock and fake database."""
from datetime import timedelta
from unittest.mock import AsyncMock, Mock
from uuid import UUID

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient

from app.ai import planner, simulation, tools
from app.ai.load import RoutedLoadServiceImpl
from app.ai.schemas import Intent
from app.core import config, contracts
from app.core.errors import install_error_handlers
from app.core.pack import pack
from app.core.utils import parse_ts
from app.modules.organizer.router import router as organizer
from app.modules.plans.schemas import PlanSaveRequest
from test_community_fakes import FakeLiveCache, FakeNow, FakeSupabase
from test_core_ai import FRAME, chat, client, model, voice
from test_core_ranker import ANDREI, services, surge


def test_demo_plan(client, services):
    result = chat(client, "Plan my night", mode="planner", demo_prompt_id="planner_kronos_food")
    plan, = result["results"]
    assert plan["type"] == "plan" and plan["actions"][0]["type"] == "save_plan"
    PlanSaveRequest.model_validate(plan)
    assert plan["warnings"] == ["ends_after_last_shuttle"]
    assert plan["skipped"] == [dict(performance_id="p_trap_4", artist_name="Bogdan de la Ploiești",
                                    reason="overlaps_higher_priority", conflicts_with_performance_id="p_main_4")]
    meal, walk, first, second_walk, last, note = plan["items"]
    assert meal["kind"] == "meal" and 0 < plan["estimated_spend_bani"] <= 1600
    assert walk["zone_id"] == "main_stage" and walk["ends_at"] <= "2027-07-09T22:40:00Z"
    assert first["ref_id"] == "p_main_4" and first["ends_at"] == second_walk["starts_at"]
    assert last["ref_id"] == "p_elec_3" and "Joining late" in last["note"]
    assert last["starts_at"] == second_walk["ends_at"] == "2027-07-10T00:04:00Z"
    assert note["kind"] == "note" and "03:40" in note["title"]
    assert "Bogdan de la Ploiești" in result["reply"]
    assert not result["meta"]["recommendation_recorded"]
    services.routed_load.record_recommendation.assert_not_called()
    services.live_cache.invalidate.assert_not_called()


def test_plan_no_budget_and_empty_favorites(client, services, monkeypatch):
    wallet = Mock(return_value={"remaining_bani": 50})
    monkeypatch.setattr(tools, "get_wallet_remaining", wallet)
    result = chat(client, "Fă-mi planul", mode="planner", wallet_access=True)
    plan, notice = result["results"]
    assert plan["estimated_spend_bani"] == 0 and notice["type"] == "notice"
    assert all(item["kind"] != "meal" for item in plan["items"])
    assert "Fără" in notice["title"]
    assert wallet.call_count == 1
    empty = chat(client, "Plan my night", profile={"favorite_artist_ids": []})
    assert not any(i["kind"] == "performance" for i in empty["results"][0]["items"])
    assert "No favorite" in empty["reply"]


def test_artist_override_and_voice_planner(client, services, monkeypatch):
    result = chat(client, "Plan my night around Sapte Valuri", mode="planner")
    shows = [item["ref_id"] for item in result["results"][0]["items"] if item["kind"] == "performance"]
    assert "p_trap_4" in shows and "p_main_4" not in shows
    parsed = Intent(intent="food_search", language="en", transcript="Food for two",
                    group_size=2, budget_lei=5, budget_scope="per_person")
    model(monkeypatch, AsyncMock(return_value=parsed))
    data = voice(client, FRAME, mode="planner").json()
    assert data["intent"] == "plan_night"
    assert data["results"][0]["estimated_spend_bani"] == 0
    services.routed_load.record_recommendation.assert_not_called()


def test_late_join_exact_boundary(services):
    now = parse_ts("2027-07-10T00:30:00Z")
    chosen, _ = planner._schedule(["ecou_modular"], "electronic_tent", now)
    assert chosen[0].start == now
    assert not planner._schedule(["ecou_modular"], "electronic_tent", now + timedelta(seconds=1))[0]


def test_meal_in_later_gap(services):
    clock = services.clock.get_festival_now.return_value
    now = parse_ts("2027-07-09T18:55:00Z")
    plan = planner.build_plan(UUID(ANDREI), ["tomis_wave", "kronos_808"], "main_stage",
                              now, 6000, 3, ["vegan"], clock=clock)
    meal, = [item for item in plan["items"] if item["kind"] == "meal"]
    assert meal["starts_at"] == "2027-07-09T20:15:00Z"
    assert "3 ×" in meal["title"]
    assert plan["estimated_spend_bani"] <= 6000


@pytest.mark.parametrize("text,topic", [("Sunt amețită", "heat"), ("I feel unsafe", "security"),
                                        ("Mi-am pierdut grupul", "lost_person"), ("Help", "first_aid")])
def test_emergency_works_during_outage(client, services, monkeypatch, text, topic):
    generate = AsyncMock()
    model(monkeypatch, generate)
    services.clock.get_festival_now.side_effect = ConnectionError()
    data = chat(client, text, mode="emergency", demo_prompt_id="stale_chip")
    card, = data["results"]
    assert card["guidance_id"] == topic and card["disclaimer"] and "112" in data["reply"]
    assert data["meta"]["fallback_reason"] == "emergency_mode"
    generate.assert_not_called()
    services.routed_load.record_recommendation.assert_not_called()


def test_model_unknown_and_write_failure(client, services, monkeypatch, caplog):
    model(monkeypatch, AsyncMock(return_value=Intent(intent="unknown", language="en")))
    services.routed_load.record_recommendation.side_effect = ConnectionError("private-error")
    with caplog.at_level("INFO", logger="app.ai.orchestrator"):
        result = chat(client, "Food please private-input")
    assert result["meta"]["intent_source"] == "rules" and result["results"]
    assert not result["meta"]["recommendation_recorded"]
    services.live_cache.invalidate.assert_not_called()
    assert "private-" not in caplog.text
    for stage in ("rules", "model", "clock", "food", "phrasing", "record", "total"):
        assert f"request_id={result['request_id']} stage={stage} duration_ms=" in caplog.text


@pytest.fixture
def simulation_env(services, monkeypatch):
    now = FakeNow()
    db = FakeSupabase(now)
    services.live_cache = FakeLiveCache()
    services.routed_load = RoutedLoadServiceImpl(lambda: db, lambda: pack.vendors,
                                                services.queues.get_effective_queues, now)
    monkeypatch.setattr(simulation, "utc_now", now)
    monkeypatch.setattr(config, "ORGANIZER_KEY", "local-test")
    app = FastAPI()
    install_error_handlers(app)
    app.include_router(organizer)
    with TestClient(app, headers={"X-Organizer-Key": "local-test"}) as api:
        yield api, db, now


@pytest.mark.parametrize("surging", [False, True])
def test_simulation_endpoint(simulation_env, services, surging):
    api, db, now = simulation_env
    if surging:
        surge(services)
    result = api.post("/organizer/simulate-groups", json={"groups": 40})
    assert result.status_code == 200, result.text
    data = result.json()
    assert data["groups"] == 40 and data["people"] == 125
    distribution = data["distribution"]
    assert sum(row["people"] for row in distribution) == 125
    assert sum(row["groups"] for row in distribution) == 40
    assert data["max_queue_minutes_projected"] < 15
    if surging:
        assert all(row["vendor_id"] != "street_burger_west" for row in distribution)
    else:
        assert max(row["people"] for row in distribution) <= 0.35 * 125
    events = db.tables["ai_recommendation_events"]
    assert len(events) == 40 and {e["actor_key"] for e in events} == {f"sim-{i:02d}" for i in range(40)}
    assert all(e["source"] == "simulation" and e["persona_id"] is None for e in events)
    assert data["state_version"] == 2
    now.advance(seconds=1)
    again = api.post("/organizer/simulate-groups", json={"groups": 40}).json()
    assert again["groups"] == 40
    assert sum(row.routed_people_10min for row in services.routed_load.get_routed_load().values()) == 125


def test_simulation_size_validation(simulation_env):
    api, db, _ = simulation_env
    for n in (0, 201):
        assert api.post("/organizer/simulate-groups", json={"groups": n}).status_code == 422
    assert api.post("/organizer/simulate-groups", json={"groups": 1}).json()["groups"] == 1
    assert len(db.tables["ai_recommendation_events"]) == 1


def test_simulation_write_failure_returns_envelope(simulation_env, services, monkeypatch):
    api, db, _ = simulation_env
    monkeypatch.setattr(services.routed_load, "record_recommendation", Mock(side_effect=ConnectionError()))
    response = api.post("/organizer/simulate-groups", json={"groups": 2})
    assert response.status_code == 503
    assert response.json()["error"]["code"] == "upstream_unavailable"
    assert services.live_cache.invalidations == 1


def test_disabled_voice_skips_model(client, monkeypatch):
    generate = AsyncMock()
    model(monkeypatch, generate)
    monkeypatch.setattr(config, "VOICE_ENABLED", False)
    data = voice(client, mode="planner").json()
    assert data["meta"]["fallback_reason"] == "stt_failed"
    assert data["intent"] == "unknown" and not data["results"]
    generate.assert_not_called()
