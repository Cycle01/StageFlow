import json
from pathlib import Path
from unittest.mock import Mock
from uuid import UUID

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient

from app.core import contracts
from app.core.errors import install_error_handlers
from app.modules.food.router import router
from app.modules.food.schemas import FoodConstraints
from app.modules.food.service import search_food

ANDREI = "a1111111-1111-4111-8111-111111111111"
OTHER = "c3333333-3333-4333-8333-333333333333"
GROUP = dict(group_size=4, special_diners="vegan:1", budget_bani=6000)
DEADLINE = dict(deadline_minutes=25, destination_zone_id="main_stage")
VEG, WRAP, LANGOS = "veggie_lab_east", "wrap_roll_west", "langos_mare_east"


def fixture(name):
    path = Path(__file__).resolve().parents[2] / "shared" / "fixtures" / f"{name}.json"
    return json.loads(path.read_text(encoding="utf-8"))


@pytest.fixture
def services(monkeypatch):
    state = fixture("live_state")
    svc = Mock()
    svc.clock.get_festival_now.return_value = contracts.FestivalClock(**state["clock"])
    svc.queues.get_effective_queues.return_value = {
        row["vendor_id"]: contracts.EffectiveQueue(**row) for row in state["vendors"]
    }
    svc.offers.get_active_offers.return_value = []
    svc.routed_load.get_routed_load.return_value = {}
    monkeypatch.setattr(contracts, "services", svc, raising=False)
    return svc


@pytest.fixture
def search(services):
    app = FastAPI()
    install_error_handlers(app)
    app.include_router(router, prefix="/api/v1")
    with TestClient(app) as client:
        def get(persona=ANDREI, status=200, **params):
            response = client.get("/api/v1/food/search", headers={"X-Demo-Persona": persona},
                                  params={"zone_id": "hydration_central", **params})
            assert response.status_code == status, response.text
            return response.json()
        yield get


def surge(svc):
    state = fixture("live_state_surge")
    svc.queues.get_effective_queues.return_value = {
        row["vendor_id"]: contracts.EffectiveQueue(**row) for row in state["vendors"]
    }
    svc.offers.get_active_offers.return_value = [contracts.ActiveOffer(**o) for o in state["offers"]]


def test_golden_search(search, services):
    surge(services)
    demo = fixture("food_search_demo")
    services.clock.get_festival_now.return_value = contracts.FestivalClock(
        mode="pinned", server_now=demo["generated_at"], festival_now=demo["festival_now"])
    assert search(**GROUP, **DEADLINE, limit=3) == demo
    services.routed_load.get_routed_load.assert_called_once_with(exclude_actor_key=ANDREI)
    services.routed_load.record_recommendation.assert_not_called()
    services.live_cache.invalidate.assert_not_called()


def test_group_ai_cards_are_limited_and_read_only(services):
    surge(services)
    demo = fixture("food_search_demo")
    services.clock.get_festival_now.return_value = contracts.FestivalClock(
        mode="pinned", server_now=demo["generated_at"], festival_now=demo["festival_now"])
    query = FoodConstraints(**{**demo["query"], "record": True})
    result = search_food(query.for_ai(), UUID(ANDREI))
    assert result["results"] == fixture("ai_chat_demo")["results"]
    services.routed_load.record_recommendation.assert_not_called()


@pytest.mark.parametrize("people,deadline,projected", [(40, DEADLINE, 7), (4, {}, 3)])
def test_spread(search, services, people, deadline, projected):
    services.routed_load.get_routed_load.return_value = {VEG: Mock(routed_people_10min=people)}
    data = search(**GROUP, **deadline)
    wrap, veg, langos = data["results"]
    assert [r["vendor_id"] for r in data["results"]] == [WRAP, VEG, LANGOS]
    assert veg["queue_minutes_projected"] == projected
    assert veg["time_to_food_minutes"] == projected + 8
    assert langos["allergens_unverified"]
    assert [r["total_bani"] for r in data["results"]] == [5600, 5800, 4000]
    if deadline:
        assert veg["load_level"] == "high"
        assert [r["deadline"]["total_minutes"] for r in data["results"]] == [23, 19, 20]
        assert [r["deadline"]["eat_mode"] for r in data["results"]] == ["sit", "walk", "walk"]


def test_hash_spread(search, services):
    services.clock.get_festival_now.return_value = contracts.FestivalClock(
        mode="pinned", server_now="2026-12-12T12:00:30Z", festival_now="2027-07-09T22:20:00Z")
    assert search(**GROUP)["results"][0]["vendor_id"] == WRAP
    assert search(persona=OTHER, **GROUP)["results"][0]["vendor_id"] == VEG


def test_only_surging(search, services):
    services.queues.get_effective_queues.return_value[VEG].estimated_minutes = 18
    card, = search(dietary="vegan,gluten_free", budget_bani=2500)["results"]
    assert card["vendor_id"] == VEG and card["total_bani"] == 2200
    assert card["time_to_food_minutes"] == 26 and card["load_level"] == "high"
    assert card["warnings"] == ["surging_only_option"]


def test_solo_demo_and_record(search, services):
    first = search(budget_bani=1200, record=True)["results"][0]
    assert first["vendor_id"] == "street_burger_west"
    services.routed_load.record_recommendation.assert_called_once_with(
        first["vendor_id"], 1, ANDREI, UUID(ANDREI), "smart_finder")
    services.live_cache.invalidate.assert_called_once()
    surge(services)
    data = search(budget_bani=1200, limit=2)
    assert data["results"] == fixture("ai_voice_demo")["results"]
    assert data["skipped_surging"] == fixture("ai_voice_demo")["skipped_surging"]


def test_near_misses_and_allergen_exclusions(search, services):
    data = search(budget_bani=999, avoid_allergens="sesame", record=True)
    assert not data["results"]
    assert data["near_misses"][0]["near_miss"] == {"relaxed": "budget", "over_by_bani": 201}
    reasons = {r["vendor_id"]: r for r in data["rejected"]}
    assert reasons[LANGOS]["reason"] == "allergen_conflict"
    assert reasons[WRAP]["detail"]["cheapest_total_bani"] == 1600
    services.routed_load.record_recommendation.assert_not_called()
    late = search(deadline_minutes=1)
    assert late["near_misses"][0]["near_miss"] == {"relaxed": "deadline", "late_by_minutes": 10}
    assert not search(deadline_minutes=1, budget_bani=1)["near_misses"]


@pytest.mark.parametrize("params", [dict(group_size=0), dict(limit=13), dict(special_diners="vegan:2"),
                                    dict(special_diners="vegan:0"), dict(dietary="unknown"),
                                    dict(avoid_allergens="milkk"), dict(sort="invalid")])
def test_bad_input(search, params):
    assert search(status=422, **params)["error"]["code"] == "validation_error"


def test_auth_and_zone_validation(search):
    assert search(persona="invalid", status=401)["error"]["code"] == "invalid_persona"
    assert search(zone_id="missing", status=404)["error"]["field"] == "zone_id"
    assert search(destination_zone_id="missing", status=404)["error"]["field"] == "destination_zone_id"


def test_categories_and_sort_modes(search, services):
    assert search(sort="lowest_price")["results"][0]["vendor_id"] == LANGOS
    assert search(sort="shortest_queue")["results"][0]["vendor_id"] == VEG
    assert search(meal_type="snack", sort="lowest_price")["results"][0]["total_bani"] == 500
    assert search(meal_type="drink", sort="lowest_price")["results"][0]["total_bani"] == 800
    assert not search(offers_only=True)["results"]
    surge(services)
    assert [r["vendor_id"] for r in search(offers_only=True)["results"]] == [VEG]


def test_projected_queue_threshold_and_unknown(search, services):
    queues = services.queues.get_effective_queues.return_value
    queues[VEG].estimated_minutes = None
    queues[VEG].source = queues[VEG].level = "unknown"
    services.routed_load.get_routed_load.return_value = {LANGOS: Mock(routed_people_10min=1)}
    data = search(short_queue_only=True)
    veg = next(r for r in data["results"] if r["vendor_id"] == VEG)
    assert veg["queue_minutes_now"] is None and veg["queue_minutes_projected"] == 8
    assert "queue_unknown" in veg["warnings"]
    assert any(r["vendor_id"] == LANGOS and r["reason"] == "filtered_long_queue"
               for r in data["rejected"])


def test_multi_tag_diner_and_profile(search):
    assert search(special_diners="vegan+gluten_free:1")["results"][0]["total_bani"] == 2200
    for card in search(persona=OTHER)["results"]:
        assert "gluten_free" in card["picks"][0]["dietary_tags"]
