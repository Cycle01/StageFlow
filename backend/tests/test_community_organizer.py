"""Organizer endpoints (MAP.md §5.7, §5.9), offers, news, wallet and plans."""

from __future__ import annotations

from datetime import datetime, timedelta, timezone
from uuid import UUID

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient
from test_community_fakes import (
    ANDREI,
    IOANA,
    FakeClockService,
    FakeLiveCache,
    FakeNow,
    FakeRoutedLoad,
    FakeSupabase,
    error_code,
    error_status,
)

from app.core import contracts
from app.core.auth import require_organizer, require_persona
from app.modules.news import router as news_router
from app.modules.news.service import NewsService
from app.modules.organizer import common
from app.modules.organizer import router as organizer_router
from app.modules.organizer.service import OfferService
from app.modules.plans import router as plans_router
from app.modules.plans.service import PlanService
from app.modules.queues.service import QueueService
from app.modules.wallet import router as wallet_router
from app.modules.wallet.service import WalletService

DEMO_PIN = datetime(2027, 7, 9, 22, 20, tzinfo=timezone.utc)


@pytest.fixture()
def env(monkeypatch):
    now = FakeNow()
    db = FakeSupabase(now)
    monkeypatch.setattr(common, "get_db", lambda: db)
    common.static_tables.clear()

    offers = OfferService(db_factory=lambda: db, now=now)
    wallet = WalletService(db_factory=lambda: db, now=now)
    plans = PlanService(db_factory=lambda: db, now=now)
    services = type("S", (), {})()
    services.clock = FakeClockService(now)
    services.queues = QueueService(db_factory=lambda: db, now=now)
    services.offers = offers
    services.news = NewsService(db_factory=lambda: db, now=now)
    services.routed_load = FakeRoutedLoad()
    services.live_cache = FakeLiveCache()
    monkeypatch.setattr(contracts, "services", services, raising=False)
    # The module-level helpers delegate to contracts.services (§3.4).
    monkeypatch.setattr(contracts, "get_effective_queues", lambda: services.queues.get_effective_queues(), raising=False)
    monkeypatch.setattr(contracts, "get_active_offers", lambda: services.offers.get_active_offers(), raising=False)

    app = FastAPI()
    for module in (organizer_router, wallet_router, plans_router, news_router):
        app.include_router(module.router, prefix="/api/v1")
    app.dependency_overrides[require_organizer] = lambda: True
    app.dependency_overrides[require_persona] = lambda: UUID(ANDREI)
    app.dependency_overrides[organizer_router.get_offer_service] = lambda: offers
    app.dependency_overrides[wallet_router.get_wallet_service] = lambda: wallet
    app.dependency_overrides[plans_router.get_plan_service] = lambda: plans

    yield type(
        "Env",
        (),
        {"now": now, "db": db, "services": services, "offers": offers, "client": TestClient(app), "app": app},
    )()
    common.static_tables.clear()


# ---------------------------------------------------------------- surge


def test_surge_on_and_off(env):
    c = env.client
    r = c.post("/api/v1/organizer/surge", json={"vendor_id": "street_burger_west", "active": True, "queue_minutes": 25})
    assert r.status_code == 200, r.text
    body = r.json()
    assert body["active"] is True and body["override_id"]
    assert body["queue"] == {
        "vendor_id": "street_burger_west",
        "estimated_minutes": 25,
        "level": "surge",
        "source": "organizer_override",
        "sample_size": 0,
        "confidence": "high",
        "updated_at": "2026-12-13T10:00:00Z",
    }
    assert body["state_version"] == 2

    # A second surge replaces the first (one active override per vendor).
    env.now.advance(seconds=5)
    r2 = c.post("/api/v1/organizer/surge", json={"vendor_id": "street_burger_west", "active": True, "queue_minutes": 40})
    assert r2.json()["queue"]["estimated_minutes"] == 40
    active = [o for o in env.db.tables["organizer_overrides"] if o["cleared_at"] is None]
    assert len(active) == 1

    off = c.post("/api/v1/organizer/surge", json={"vendor_id": "street_burger_west", "active": False, "queue_minutes": None})
    assert off.status_code == 200
    assert off.json()["override_id"] is None
    assert off.json()["queue"]["source"] == "baseline"
    assert env.services.live_cache.invalidations == 3


def test_surge_defaults_to_25_and_validates(env):
    c = env.client
    r = c.post("/api/v1/organizer/surge", json={"vendor_id": "mici_grill_east", "active": True})
    assert r.json()["queue"]["estimated_minutes"] == 25
    assert c.post("/api/v1/organizer/surge", json={"vendor_id": "mici_grill_east", "active": True, "queue_minutes": 121}).status_code == 422


def test_surge_unknown_vendor_404(env):
    with pytest.raises(Exception) as caught:
        env.offers.set_surge("nope", True, 25)
    assert error_status(caught.value) == 404 and error_code(caught.value) == "not_found"


# ---------------------------------------------------------------- flash offer


def test_flash_offer_publish_creates_offer_and_news(env):
    c = env.client
    r = c.post(
        "/api/v1/organizer/flash-offer",
        json={"vendor_id": "veggie_lab_east", "active": True, "discount_percent": 20, "duration_minutes": 30, "title": None},
    )
    assert r.status_code == 200, r.text
    body = r.json()
    offer = body["offer"]
    assert offer["title"] == "-20% at Veggie Lab East"
    assert offer["discount_percent"] == 20
    assert offer["starts_at"] == "2026-12-13T10:00:00Z"
    assert offer["ends_at"] == "2026-12-13T10:30:00Z"
    assert body["news_item_id"]

    news = env.services.news.get_latest_news(5)
    assert news[0].kind == "flash_offer"
    assert news[0].title == "⚡ -20% at Veggie Lab East"
    assert news[0].body == "Valid for the next 30 minutes."
    assert news[0].vendor_id == "veggie_lab_east"

    active = env.offers.get_active_offers()
    assert [o.vendor_id for o in active] == ["veggie_lab_east"]

    # Republishing deactivates the previous offer of the same vendor.
    env.now.advance(seconds=10)
    c.post("/api/v1/organizer/flash-offer", json={"vendor_id": "veggie_lab_east", "active": True, "discount_percent": 30})
    active = env.offers.get_active_offers()
    assert len(active) == 1 and active[0].discount_percent == 30


def test_flash_offer_expires_by_real_utc(env):
    env.client.post("/api/v1/organizer/flash-offer", json={"vendor_id": "veggie_lab_east", "active": True})
    assert len(env.offers.get_active_offers()) == 1
    env.now.advance(minutes=30)
    assert env.offers.get_active_offers() == []


def test_flash_offer_deactivate(env):
    c = env.client
    c.post("/api/v1/organizer/flash-offer", json={"vendor_id": "veggie_lab_east", "active": True})
    r = c.post(
        "/api/v1/organizer/flash-offer",
        json={"vendor_id": "veggie_lab_east", "active": False, "discount_percent": None, "duration_minutes": None, "title": None},
    )
    assert r.json() == {"is_demo": True, "active": False, "offer": None, "news_item_id": None, "state_version": 3}
    assert env.offers.get_active_offers() == []


def test_flash_offer_bounds(env):
    c = env.client
    assert c.post("/api/v1/organizer/flash-offer", json={"vendor_id": "veggie_lab_east", "active": True, "discount_percent": 4}).status_code == 422
    assert c.post("/api/v1/organizer/flash-offer", json={"vendor_id": "veggie_lab_east", "active": True, "duration_minutes": 181}).status_code == 422


# ---------------------------------------------------------------- clock and broadcast


def test_clock_pinned_defaults_to_demo_pin_and_live(env):
    c = env.client
    r = c.post("/api/v1/organizer/clock", json={"mode": "pinned"})
    assert r.status_code == 200
    assert r.json()["clock"]["festival_now"] == "2027-07-09T22:20:00Z"
    assert env.services.clock.calls[-1] == ("pinned", DEMO_PIN)
    r = c.post("/api/v1/organizer/clock", json={"mode": "live", "pinned_festival_time": None})
    assert r.json()["clock"]["mode"] == "live"
    assert env.services.clock.calls[-1] == ("live", None)
    assert env.services.live_cache.invalidations == 2


def test_broadcast(env):
    c = env.client
    r = c.post(
        "/api/v1/organizer/broadcast",
        json={"kind": "schedule_change", "title": "Main Stage set moved +15 min", "body": "KRONOS 808 now starts at 02:00."},
    )
    assert r.status_code == 201
    item = r.json()["news_item"]
    assert item["kind"] == "schedule_change" and item["vendor_id"] is None and item["is_demo"] is True
    assert c.post("/api/v1/organizer/broadcast", json={"kind": "flash_offer", "title": "x", "body": ""}).status_code == 422
    assert c.post("/api/v1/organizer/broadcast", json={"kind": "safety", "title": "", "body": ""}).status_code == 422


# ---------------------------------------------------------------- reset


def test_reset_restores_baseline(env):
    c = env.client
    c.post("/api/v1/organizer/surge", json={"vendor_id": "street_burger_west", "active": True})
    c.post("/api/v1/organizer/flash-offer", json={"vendor_id": "veggie_lab_east", "active": True})
    c.post("/api/v1/organizer/broadcast", json={"kind": "announcement", "title": "Hi", "body": ""})
    c.post("/api/v1/wallet/expenses", json={"amount_bani": 1120, "category": "food", "label": "Toast", "vendor_id": None})
    c.post("/api/v1/plans", json={"title": "Night", "items": []})
    env.db.tables["ai_recommendation_events"] = [{"id": "x1", "vendor_id": "pizza_felie_east"}]
    env.db.tables["queue_reports"] = [{"id": "q1", "vendor_id": "bar_trap", "reporter_key": ANDREI, "minutes": 3, "created_at": env.now().isoformat()}]

    env.now.advance(minutes=1)
    r = c.post("/api/v1/organizer/reset", json={})
    assert r.status_code == 200, r.text
    body = r.json()
    assert body["deleted"] == {
        "queue_reports": 1,
        "organizer_overrides": 1,
        "flash_offers": 1,
        "ai_recommendation_events": 1,
        "wallet_expenses": 1,
        "plans": 1,
        "news_items": 2,  # flash-offer news + broadcast; seed news stays
    }
    assert body["wallet_baseline_rows"] == 6
    assert body["clock"]["festival_now"] == "2027-07-09T22:20:00Z"
    assert env.services.clock.calls[-1] == ("pinned", DEMO_PIN)

    assert len(env.db.tables["news_items"]) == 2
    assert all(n["is_seed"] for n in env.db.tables["news_items"])
    assert env.offers.get_active_offers() == []
    assert env.services.queues.get_effective_queues()["street_burger_west"].source == "baseline"

    wallet = c.get("/api/v1/wallet").json()
    assert wallet["spent_bani"] == 4000
    assert wallet["remaining_bani"] == 11000
    assert wallet["by_category"] == {"food": 0, "drinks": 1500, "transport": 2500, "other": 0}
    assert [e["label"] for e in wallet["expenses"]] == ["Bere Draft 400 ml", "Shuttle S1"]


# ---------------------------------------------------------------- simulate


def test_simulate_groups(env):
    r = env.client.post("/api/v1/organizer/simulate-groups", json={"groups": 40})
    assert r.status_code == 200, r.text
    body = r.json()
    assert body["groups"] == 40 and body["people"] == 86
    assert body["distribution"][0] == {"vendor_id": "pizza_felie_east", "groups": 20, "people": 43, "queue_minutes_projected": 11}
    assert body["max_queue_minutes_projected"] == 11
    assert env.services.routed_load.simulated == [40]
    assert env.services.live_cache.invalidations == 1


# ---------------------------------------------------------------- wallet


def test_wallet_with_voucher_and_expense(env):
    c = env.client
    c.post("/api/v1/organizer/reset", json={})
    c.post("/api/v1/organizer/flash-offer", json={"vendor_id": "veggie_lab_east", "active": True})
    w = c.get("/api/v1/wallet").json()
    assert w["persona_id"] == ANDREI and w["initial_budget_bani"] == 15000
    assert w["vouchers"][0]["vendor_name"] == "Veggie Lab East"
    assert w["vouchers"][0]["is_simulated"] is True

    env.now.advance(minutes=3)
    r = c.post("/api/v1/wallet/expenses", json={"amount_bani": 1120, "category": "food", "label": "Toast cu Halloumi", "vendor_id": "veggie_lab_east"})
    assert r.status_code == 201
    assert (r.json()["spent_bani"], r.json()["remaining_bani"]) == (5120, 9880)
    assert c.get("/api/v1/wallet").json()["expenses"][0]["label"] == "Toast cu Halloumi"

    assert c.post("/api/v1/wallet/expenses", json={"amount_bani": 0, "category": "food", "label": "x"}).status_code == 422
    assert c.post("/api/v1/wallet/expenses", json={"amount_bani": 1, "category": "beer", "label": "x"}).status_code == 422
    assert c.post("/api/v1/wallet/expenses", json={"amount_bani": 1, "category": "food", "label": "x" * 61}).status_code == 422


def test_overspending_goes_negative(env):
    r = env.client.post("/api/v1/wallet/expenses", json={"amount_bani": 20000, "category": "other", "label": "Merch"})
    assert r.json()["remaining_bani"] == 15000 - 20000


# ---------------------------------------------------------------- plans and news


PLAN_ITEM = {
    "kind": "performance",
    "starts_at": "2027-07-09T22:45:00Z",
    "ends_at": "2027-07-10T00:00:00Z",
    "title": "KRONOS 808",
    "zone_id": "main_stage",
    "ref_id": "p_main_4",
    "note": None,
}


def test_plans_upsert_and_read(env):
    c = env.client
    assert c.get("/api/v1/plans/current").json() == {"is_demo": True, "plan": None}
    r = c.post("/api/v1/plans", json={"title": "Andrei's night", "items": [PLAN_ITEM]})
    assert r.status_code == 200, r.text
    plan = r.json()["plan"]
    assert plan["persona_id"] == ANDREI and plan["items"] == [PLAN_ITEM]

    env.now.advance(minutes=1)
    r2 = c.post("/api/v1/plans", json={"title": "Second", "items": []})
    assert r2.json()["plan"]["id"] == plan["id"]
    assert r2.json()["plan"]["created_at"] == plan["created_at"]
    assert r2.json()["plan"]["updated_at"] != plan["updated_at"]
    assert c.get("/api/v1/plans/current").json()["plan"]["title"] == "Second"
    assert len(env.db.tables["plans"]) == 1

    env.app.dependency_overrides[require_persona] = lambda: UUID(IOANA)
    assert c.get("/api/v1/plans/current").json()["plan"] is None


def test_news_feed_newest_first(env):
    c = env.client
    env.now.advance(minutes=1)
    c.post("/api/v1/organizer/broadcast", json={"kind": "announcement", "title": "Newest", "body": ""})
    items = c.get("/api/v1/news").json()["items"]
    assert [i["title"] for i in items] == ["Newest", "Free water at 3 points", "Welcome to LITORAL NIGHTS (demo)"]
