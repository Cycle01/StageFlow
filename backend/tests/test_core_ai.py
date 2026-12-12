"""Wave 2 integration checks. All network and database calls are replaced."""
import asyncio
import json
from unittest.mock import AsyncMock, Mock
from uuid import UUID

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient

from app.ai import intent_rules, llm, tools
from app.ai.router import router
from app.ai.schemas import Intent
from app.core import config, contracts
from app.core.errors import install_error_handlers
from app.core.pack import pack
from app.modules.lineup.service import next_favorite, resolve_deadline
from test_core_ranker import ANDREI, fixture, services, surge

ZONE = "hydration_central"
CHAT = "/ai/chat"
VOICE = "/ai/voice"
# ADTS frame with a 44.1 kHz header. Speech extraction is mocked.
FRAME = bytes.fromhex("fff15080011ffc00")


@pytest.fixture
def client(services, monkeypatch):
    monkeypatch.setattr(config, "GEMINI_API_KEY", "")
    monkeypatch.setattr(config, "GEMINI_MODEL", "primary-test")
    monkeypatch.setattr(config, "GEMINI_MODEL_FALLBACK", "backup-test")
    app = FastAPI()
    install_error_handlers(app)
    app.include_router(router)
    with TestClient(app, headers={"X-Demo-Persona": ANDREI}) as test_client:
        yield test_client


def chat(client, message, **fields):
    response = client.post(CHAT, json=dict(message=message, zone_id=ZONE, **fields))
    assert response.status_code == 200, response.text
    return response.json()


def voice(client, data=FRAME, mime="audio/aac", **fields):
    return client.post(VOICE, files={"audio": ("voice.m4a", data, mime)}, data=dict(zone_id=ZONE, **fields))


def model(monkeypatch, fn):
    monkeypatch.setattr(config, "GEMINI_API_KEY", "fake")
    monkeypatch.setattr(llm, "generate", fn)


@pytest.mark.parametrize("kind,chip", [("chat", "copilot_group_vegan"), ("voice", "copilot_budget_solo")])
def test_golden_response(client, services, monkeypatch, kind, chip):
    expected = fixture(f"ai_{kind}_demo")
    prompt = pack.demo_prompt(chip)
    surge(services)
    services.clock.get_festival_now.return_value = contracts.FestivalClock(
        mode="pinned", server_now=expected["generated_at"], festival_now=expected["festival_now"])
    payload = dict(prompt["intent"], transcript=expected["transcript"])
    generate = AsyncMock(return_value=llm.decode(json.dumps(payload), kind == "voice"))
    model(monkeypatch, generate)
    actual = chat(client, prompt["text"]) if kind == "chat" else voice(client).json()
    generate.assert_awaited_once()
    assert generate.await_args.args[2] == (FRAME if kind == "voice" else None)
    assert UUID(actual["request_id"])
    assert actual["meta"]["latency_ms"] >= 0
    expected["request_id"] = actual["request_id"]
    expected["meta"]["latency_ms"] = actual["meta"]["latency_ms"]
    assert actual == expected
    services.routed_load.record_recommendation.assert_called_once_with(
        expected["results"][0]["vendor_id"], expected["constraints"]["group_size"],
        ANDREI, UUID(ANDREI), "ai_" + kind)
    services.live_cache.invalidate.assert_called_once()


def test_chips_skip_model(client, monkeypatch):
    generate = AsyncMock()
    model(monkeypatch, generate)
    assert len(pack.demo_prompts) == 9
    for chip in pack.demo_prompts:
        data = chat(client, chip["text"], demo_prompt_id=chip["id"], mode=chip["mode"])
        assert data["meta"]["intent_source"] == "chip"
        assert data["intent"] == chip["intent"]["intent"]
    generate.assert_not_called()


@pytest.mark.parametrize("text,kind,language", [
    ("Ce pot mânca cu 15 lei?", "food_search", "ro"),
    ("We are 3, one gluten free, 80 lei budget", "food_search", "en"),
    ("Unde e cea mai mică coadă la burgeri?", "queue_status", "ro"),
    ("How long is the wait at Mici & Grill East?", "queue_status", "en"),
    ("Cum ajung la Nibiru Arena?", "route", "ro"),
    ("Where is the nearest water point?", "poi", "en"),
    ("Unde sunt toaletele?", "poi", "ro"),
    ("Cine cântă acum?", "lineup_now", "ro"),
    ("Who is playing right now?", "lineup_now", "en"),
    ("Când cântă Alex Velea?", "lineup_artist", "ro"),
    ("When does Alex Botea play?", "lineup_artist", "en"),
    ("Când e ultimul autobuz spre Costinești?", "transport", "ro"),
    ("How do I order an Uber or Bolt?", "transport", "en"),
    ("Ce oferte active sunt acum?", "offers", "ro"),
    ("Any active discounts nearby?", "offers", "en"),
    ("Câți bani mai am în buget?", "wallet_status", "ro"),
    ("How much budget do I have left?", "wallet_status", "en"),
    ("Fă-mi un plan cu Iuly Neamțu și ceva de mâncare", "plan_night", "ro"),
    ("I feel dizzy and overheated", "emergency", "en"),
    ("Salut!", "smalltalk", "ro"),
    ("How do I get to the main stage?", "route", "en"),
])
def test_qa_offline(client, services, monkeypatch, text, kind, language):
    fake_db = Mock()
    fake_db.table.return_value.select.return_value.eq.return_value.execute.return_value.data = [{"amount_bani": 4000}]
    monkeypatch.setattr(tools, "get_db", lambda: fake_db)
    services.routed_load.get_routed_load.return_value = {
        row["vendor_id"]: contracts.RoutedLoad(**row) for row in fixture("live_state")["vendors"]}
    data = chat(client, text)
    assert (data["intent"], data["language"]) == (kind, language)
    assert data["reply"] and not data["meta"]["llm_used"]
    if kind not in {"smalltalk", "plan_night", "offers"}:
        assert data["results"]
    if kind == "route":
        assert data["results"][0]["to_zone_id"] == "main_stage"
    if kind == "wallet_status":
        assert data["results"][0]["remaining_bani"] == 11000
    if kind == "emergency":
        assert data["results"][0]["guidance_id"] == "heat"
    if kind == "lineup_now":
        assert len(data["results"][0]["stages"]) == 3


def test_emergency_has_priority(client, monkeypatch):
    generate = AsyncMock()
    model(monkeypatch, generate)
    data = chat(client, "Where can I eat?", mode="emergency")
    card, = data["results"]
    assert card["disclaimer"] and card["guidance_id"] == "first_aid"
    assert card["nearest_first_aid"]["walking_minutes"] == 4
    assert data["meta"]["fallback_reason"] == "emergency_mode"
    generate.assert_not_called()


def test_profile_wallet_and_no_fit(client, services, monkeypatch):
    wallet = Mock(return_value={"remaining_bani": 200})
    monkeypatch.setattr(tools, "get_wallet_remaining", wallet)
    result = chat(client, "Food please", wallet_access=True)
    assert result["constraints"]["budget_source"] == "wallet" and not result["results"]
    services.routed_load.record_recommendation.assert_not_called()
    services.live_cache.invalidate.assert_not_called()
    result = chat(client, "Food for two, 12,50 lei each", wallet_access=True, profile={"dietary": ["vegan"]})
    assert result["constraints"]["budget_bani"] == 2500
    assert all(any("vegan" in p["dietary_tags"] for p in r["picks"]) for r in result["results"])
    wallet.assert_called_once()


def test_schedule_and_destination(client, services):
    now = services.clock.get_festival_now.return_value.festival_now
    assert next_favorite(["kronos_808"], now)["id"] == "p_main_4"
    assert resolve_deadline(None, "kronos_808", [], ZONE, now) == (25, "main_stage", "performance:p_main_4")
    assert resolve_deadline(40, None, ["ecou_modular"], ZONE, now)[1] == "electronic_tent"
    card = chat(client, "When is the last shuttle to Constanta?")["results"][0]
    # Answered from the official bus program: the night return line, with a walking route to the bus station.
    assert card["type"] == "bus_line" and card["line_id"] == "coast_return"
    assert card["actions"][0] == {"type": "show_path", "to_zone_id": "shuttle_hub", "from_zone_id": ZONE,
                                  "label": "Directions to the bus station"}
    assert tools.resolve_entity("zone", "bus station") == "shuttle_hub"
    assert tools.resolve_entity("zone", "the tent") == "electronic_tent"
    assert tools.resolve_entity("artist", "Bogdan de la Ploiesti") == "sapte_valuri"
    assert tools.resolve_entity("zone", "missing") is None


def test_invalid_or_missing_slots():
    for payload in ("not json", "{}", '{"language":"en","intent":"food_search"}'):
        with pytest.raises(ValueError):
            llm.decode(payload, False)
    parsed = intent_rules.parse("Suntem patru, un vegan, fără arahide, 20 de lei fiecare, jumătate de oră. Mâncăm?")
    assert parsed.deadline_minutes == 30 and parsed.budget_scope == "per_person"
    assert parsed.special_diners[0].dietary == ["vegan"] and parsed.avoid_allergens == ["peanuts"]


def test_immediate_fallback_and_invalid_json(client, monkeypatch):
    generate = AsyncMock(side_effect=[ValueError(), Intent(language="en", intent="smalltalk")])
    model(monkeypatch, generate)
    result = chat(client, "Hi")
    assert result["meta"]["llm_model_role"] == "fallback"
    assert "backup-test" not in str(result)
    generate.side_effect = ValueError()
    failed = chat(client, "Cine cântă?")
    assert failed["meta"]["fallback_reason"] == "llm_invalid_json"
    assert failed["results"][0]["type"] == "now_playing"


def test_hedge_and_wall(client, monkeypatch):
    cancelled = []

    async def slow(name, *args):
        try:
            await asyncio.sleep(10)
        finally:
            cancelled.append(name)

    async def hedge(name, *args):
        if name == config.GEMINI_MODEL:
            await slow(name)
        return Intent(language="en", intent="smalltalk")

    monkeypatch.setattr(config, "LLM_HEDGE_DELAY_SECONDS", 0.01)
    monkeypatch.setattr(config, "LLM_TOTAL_BUDGET_SECONDS", 0.1)
    model(monkeypatch, hedge)
    assert chat(client, "hi")["meta"]["llm_model_role"] == "fallback"
    assert cancelled == [config.GEMINI_MODEL]
    model(monkeypatch, slow)
    assert chat(client, "hi")["meta"]["fallback_reason"] == "llm_timeout"
    assert len(cancelled) == 3


def test_voice_failure_and_validation(client):
    data = voice(client, language_hint="ro").json()
    assert data["meta"]["fallback_reason"] == "stt_failed"
    assert data["transcript"] is None and data["intent"] == "unknown" and not data["results"]
    for clip, mime in [(b"", "audio/mp4"), (b"bad", "audio/mp4"), (FRAME, "text/plain"),
                       (FRAME * 700, "audio/aac"), (b"x" * 2_000_001, "audio/aac")]:
        response = voice(client, clip, mime)
        assert response.status_code == 400
        assert response.json()["error"]["code"] == "audio_invalid"
    assert client.post(CHAT, json={"message": " ", "zone_id": ZONE}).status_code == 422
    assert client.post(CHAT, json={"message": "hi", "zone_id": "missing"}).status_code == 404


def test_m4a_playback_limit(client):
    def box(tag, body):
        return (8 + len(body)).to_bytes(4, "big") + tag + body

    def header(ms):
        return bytes(12) + (1000).to_bytes(4, "big") + ms.to_bytes(4, "big")

    def clip(ms):
        sample = box(b"stsd", bytes(12) + b"mp4a")
        media = (box(b"mdhd", header(ms + 23)) + box(b"hdlr", bytes(8) + b"soun")
                 + box(b"minf", box(b"stbl", sample)))
        movie = box(b"mvhd", header(ms)) + box(b"trak", box(b"mdia", media))
        return box(b"ftyp", b"M4A ") + box(b"moov", movie) + box(b"mdat", FRAME)

    assert voice(client, clip(15000), "audio/mp4").status_code == 200
    assert voice(client, clip(15001), "audio/mp4").status_code == 400
    assert voice(client, clip(1000)[:-1], "audio/mp4").status_code == 400


def test_provider_failure_preserves_rules_and_voice_retry(client, monkeypatch):
    generate = AsyncMock(side_effect=RuntimeError("unavailable"))
    model(monkeypatch, generate)
    result = chat(client, "Am 12 lei, ce pot mânca?")
    assert result["meta"]["fallback_reason"] == "llm_error"
    assert result["results"][0]["vendor_id"] == "street_burger_west"
    assert voice(client).json()["meta"]["fallback_reason"] == "stt_failed"
    assert generate.await_count == 4


def test_recognized_allergen_survives_model_omission(client, monkeypatch):
    model(monkeypatch, AsyncMock(return_value=Intent(language="en", intent="food_search")))
    result = chat(client, "Food without sesame")
    assert result["constraints"]["avoid_allergens"] == ["sesame"]
    assert result["results"]
    for card in result["results"]:
        for pick in card["picks"]:
            assert pick["allergens"] is not None and "sesame" not in pick["allergens"]


def test_deadline_and_offer_cards(client, services):
    data = chat(client, "What can I eat before Alex Velea?")
    assert data["constraints"]["destination_zone_id"] == "main_stage"
    assert data["constraints"]["deadline_minutes"] == 25
    surge(services)
    services.routed_load.get_routed_load.return_value = {
        row["vendor_id"]: contracts.RoutedLoad(**row) for row in fixture("live_state_surge")["vendors"]}
    card, = chat(client, "Ce oferte sunt?")["results"]
    assert card["discount_percent"] == 20 and card["walking_minutes"] == 4


def test_official_bus_program(client):
    data = chat(client, "When is the next bus back to Neptun?")
    card = data["results"][0]
    assert data["intent"] == "transport" and card["line_id"] == "coast_return"
    assert card["stop_name"].startswith("Neptun 1") and card["next_departures"]
    assert "bus station" in data["reply"] and card["next_departures"][0] in data["reply"]
    airport = chat(client, "Is there a bus from Otopeni airport?")["results"][0]
    assert airport["line_id"] == "otopeni_in" and airport["direction"] == "to_festival"
    ro = chat(client, "Când pleacă autobuzul spre Eforie Sud?")
    assert ro["results"][0]["stop_name"].startswith("Eforie Sud") and "stația de autobuz" in ro["reply"].lower()
    taxi = chat(client, "Where is the rideshare pickup?")["results"]
    assert all(c["type"] != "bus_line" for c in taxi)


def test_euro_budget_and_one_of_us():
    solo = intent_rules.parse("I have 10 euros, what can I eat?")
    assert solo.intent == "food_search" and solo.budget_lei == 50 and solo.budget_scope == "total"
    group = intent_rules.parse("We are 4, one of us is vegan, and we have 25 minutes left. What can we do?")
    assert group.group_size == 4 and group.deadline_minutes == 25 and group.dietary_all == []
    assert [(d.dietary, d.count) for d in group.special_diners] == [(["vegan"], 1)]
