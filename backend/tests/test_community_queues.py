"""QueueService (MAP.md §6.1) and POST /queues/report (§5.7)."""

from __future__ import annotations

import pytest
from test_community_fakes import (
    ANDREI,
    IOANA,
    SAM,
    FakeClockService,
    FakeLiveCache,
    FakeNow,
    FakeRoutedLoad,
    FakeSupabase,
    error_code,
    error_retry_after,
    error_status,
)

from app.core import contracts
from app.modules.organizer import common
from app.modules.queues.service import QueueService, crowd_confidence, median_half_up


@pytest.fixture()
def env(monkeypatch):
    now = FakeNow()
    db = FakeSupabase(now)
    monkeypatch.setattr(common, "get_db", lambda: db)
    common.static_tables.clear()
    queues = QueueService(db_factory=lambda: db, now=now)
    cache = FakeLiveCache()
    services = type("S", (), {})()
    services.clock = FakeClockService(now)
    services.queues = queues
    services.offers = None
    services.news = None
    services.routed_load = FakeRoutedLoad()
    services.live_cache = cache
    monkeypatch.setattr(contracts, "services", services, raising=False)
    yield type("Env", (), {"now": now, "db": db, "queues": queues, "cache": cache})()
    common.static_tables.clear()


def add_report(env, vendor_id: str, reporter: str, minutes: int, seconds_ago: float = 0) -> None:
    from datetime import timedelta

    env.db.tables.setdefault("queue_reports", []).append(
        {
            "id": f"r-{len(env.db.tables['queue_reports'])}",
            "vendor_id": vendor_id,
            "persona_id": None,
            "reporter_key": reporter,
            "bucket": "20+",
            "minutes": minutes,
            "created_at": (env.now() - timedelta(seconds=seconds_ago)).isoformat(),
        }
    )


# ---------------------------------------------------------------- pure helpers


def test_median_odd_and_even_half_up():
    assert median_half_up([25]) == 25
    assert median_half_up([3, 25, 8]) == 8
    assert median_half_up([3, 8]) == 6  # 5.5 rounds half up
    assert median_half_up([8, 15, 3, 25]) == 12  # (8 + 15) / 2 = 11.5 -> 12


def test_confidence_bands():
    assert [crowd_confidence(n) for n in (1, 2, 3, 4, 5, 9)] == ["low", "low", "medium", "medium", "high", "high"]


# ---------------------------------------------------------------- effective queue


def test_baseline_for_every_vendor_in_seed_order(env):
    queues = env.queues.get_effective_queues()
    assert list(queues)[0] == "street_burger_west"
    assert list(queues)[-1] == "bar_trap"
    assert len(queues) == 12
    q = queues["mici_grill_east"]
    assert (q.estimated_minutes, q.level, q.source, q.confidence, q.sample_size, q.updated_at) == (
        11,
        "moderate",
        "baseline",
        "low",
        0,
        None,
    )
    assert queues["street_burger_west"].level == "short"


def test_unknown_when_no_baseline(env):
    env.db.tables["vendors"][0]["baseline_queue_minutes"] = None
    q = env.queues.get_effective_queues()["street_burger_west"]
    assert (q.estimated_minutes, q.level, q.source, q.confidence) == (None, "unknown", "unknown", "none")


def test_crowd_median_uses_latest_report_per_reporter(env):
    add_report(env, "street_burger_west", ANDREI, 3, seconds_ago=300)
    add_report(env, "street_burger_west", ANDREI, 25, seconds_ago=60)  # newer one wins for Andrei
    add_report(env, "street_burger_west", IOANA, 15, seconds_ago=120)
    add_report(env, "street_burger_west", SAM, 8, seconds_ago=30)
    q = env.queues.get_effective_queues()["street_burger_west"]
    assert q.source == "crowd"
    assert q.sample_size == 3
    assert q.estimated_minutes == 15  # median of 25, 15, 8
    assert q.level == "surge"
    assert q.confidence == "medium"
    assert q.updated_at == env.now() - __import__("datetime").timedelta(seconds=30)


def test_crowd_reports_older_than_window_are_ignored(env):
    add_report(env, "street_burger_west", ANDREI, 25, seconds_ago=15 * 60 + 1)
    q = env.queues.get_effective_queues()["street_burger_west"]
    assert q.source == "baseline"


def test_five_reporters_is_high_confidence(env):
    for i in range(5):
        add_report(env, "veggie_lab_east", f"demo-{i}", 8)
    q = env.queues.get_effective_queues()["veggie_lab_east"]
    assert (q.source, q.sample_size, q.confidence, q.level) == ("crowd", 5, "high", "moderate")


def test_override_beats_crowd(env):
    add_report(env, "street_burger_west", ANDREI, 3)
    env.db.tables["organizer_overrides"] = [
        {
            "id": "d0000000-0000-4000-8000-000000000001",
            "vendor_id": "street_burger_west",
            "queue_minutes": 25,
            "cleared_at": None,
            "created_at": env.now().isoformat(),
        }
    ]
    q = env.queues.get_effective_queues()["street_burger_west"]
    assert (q.source, q.confidence, q.estimated_minutes, q.level, q.sample_size) == (
        "organizer_override",
        "high",
        25,
        "surge",
        0,
    )


def test_cleared_override_is_ignored(env):
    env.db.tables["organizer_overrides"] = [
        {
            "id": "d1",
            "vendor_id": "street_burger_west",
            "queue_minutes": 25,
            "cleared_at": env.now().isoformat(),
            "created_at": env.now().isoformat(),
        }
    ]
    assert env.queues.get_effective_queues()["street_burger_west"].source == "baseline"


# ---------------------------------------------------------------- reports and cooldown


def test_report_stores_bucket_minutes_and_returns_next_allowed(env):
    from datetime import timedelta
    from uuid import UUID

    row, next_allowed = env.queues.submit_report(UUID(ANDREI), "street_burger_west", "20+")
    assert row["minutes"] == 25
    assert row["reporter_key"] == ANDREI
    assert row["persona_id"] == ANDREI
    assert next_allowed == env.now() + timedelta(minutes=10)
    q = env.queues.get_effective_queue("street_burger_west")
    assert (q.estimated_minutes, q.source, q.sample_size, q.confidence) == (25, "crowd", 1, "low")


def test_second_report_inside_cooldown_is_rate_limited(env):
    from uuid import UUID

    env.queues.submit_report(UUID(ANDREI), "street_burger_west", "20+")
    env.now.advance(minutes=3)
    with pytest.raises(Exception) as caught:
        env.queues.submit_report(UUID(ANDREI), "street_burger_west", "0-5")
    assert error_status(caught.value) == 429
    assert error_code(caught.value) == "rate_limited"
    assert error_retry_after(caught.value) == 7 * 60


def test_cooldown_is_per_vendor_and_expires(env):
    from uuid import UUID

    env.queues.submit_report(UUID(ANDREI), "street_burger_west", "20+")
    env.queues.submit_report(UUID(ANDREI), "veggie_lab_east", "0-5")  # different vendor is fine
    env.now.advance(minutes=10, seconds=1)
    env.queues.submit_report(UUID(ANDREI), "street_burger_west", "5-10")
    q = env.queues.get_effective_queue("street_burger_west")
    assert q.estimated_minutes == 8  # latest report of the same reporter replaces the old one


def test_report_unknown_vendor_is_404(env):
    from uuid import UUID

    with pytest.raises(Exception) as caught:
        env.queues.submit_report(UUID(ANDREI), "no_such_vendor", "0-5")
    assert error_status(caught.value) == 404
    assert error_code(caught.value) == "not_found"


# ---------------------------------------------------------------- HTTP layer


def test_report_endpoint_201_and_invalidates(env):
    from fastapi import FastAPI
    from fastapi.testclient import TestClient
    from uuid import UUID

    from app.core.auth import require_persona
    from app.modules.queues import router as queues_router

    app = FastAPI()
    app.include_router(queues_router.router, prefix="/api/v1")
    app.dependency_overrides[require_persona] = lambda: UUID(ANDREI)
    app.dependency_overrides[queues_router.get_queue_service] = lambda: env.queues
    client = TestClient(app)

    response = client.post("/api/v1/queues/report", json={"vendor_id": "street_burger_west", "bucket": "20+"})
    assert response.status_code == 201, response.text
    body = response.json()
    assert body["is_demo"] is True
    assert body["accepted"] is True
    assert body["queue"]["estimated_minutes"] == 25
    assert body["queue"]["level"] == "surge"
    assert body["queue"]["source"] == "crowd"
    assert body["next_allowed_at"].endswith("Z")
    assert body["state_version"] == 2
    assert env.cache.invalidations == 1

    bad = client.post("/api/v1/queues/report", json={"vendor_id": "street_burger_west", "bucket": "30+"})
    assert bad.status_code == 422
