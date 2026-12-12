"""ClockService + LiveCache + load formulas (MAP.md §4.1 demo_clock, §5.3, §6.4)."""

from datetime import datetime, timedelta, timezone

from test_community_fakes import FakeNow, FakeSupabase

from app.ai.load import load_level, project_queue
from app.core.cache import LiveCacheImpl
from app.core.clock import ClockServiceImpl
from app.core.config import DEMO_PIN_FESTIVAL_TIME


class Now:
    def __init__(self):
        self.t = datetime(2026, 12, 13, 10, 0, 0, tzinfo=timezone.utc)

    def __call__(self):
        return self.t


def make_clock():
    db = FakeSupabase(FakeNow())
    db.tables.setdefault("demo_clock", [])
    db.tables["demo_clock"][:] = [{"id": 1, "mode": "live", "pinned_festival_time": None, "pinned_at": None}]
    now = Now()
    return ClockServiceImpl(lambda: db, now), now, db


def test_live_mode_is_real_time():
    clock, now, _ = make_clock()
    c = clock.get_festival_now()
    assert c.mode == "live" and c.festival_now == now.t


def test_pinned_clock_keeps_ticking():
    clock, now, db = make_clock()
    clock.set_clock("pinned", None)
    assert clock.get_festival_now().festival_now == DEMO_PIN_FESTIVAL_TIME
    now.t += timedelta(seconds=40)
    assert clock.get_festival_now().festival_now == DEMO_PIN_FESTIVAL_TIME + timedelta(seconds=40)
    assert db.tables["demo_clock"][0]["mode"] == "pinned"


def test_back_to_live():
    clock, now, _ = make_clock()
    clock.set_clock("pinned", None)
    c = clock.set_clock("live", None)
    assert c.mode == "live" and c.festival_now == now.t


def test_cache_invalidate_bumps_version_and_rebuilds():
    cache = LiveCacheImpl(ttl_seconds=60)
    calls = []
    build = lambda v: calls.append(v) or {"state_version": v}
    assert cache.get(build)["state_version"] == 1
    assert cache.get(build)["state_version"] == 1 and len(calls) == 1
    cache.invalidate()
    assert cache.get(build)["state_version"] == 2


def test_projection_matches_live_state_surge_fixture():
    # street_burger_west: override 25, 1 routed person, throughput 30 -> 26, high
    assert project_queue(25, 1, 30) == 26
    assert load_level(26, 1, 30) == "high"
    assert project_queue(4, 0, 30) == 4 and load_level(4, 0, 30) == "low"
    assert load_level(5, 15, 30) == "moderate"
    assert project_queue(None, 3, 30) is None
