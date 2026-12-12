"""Social feed, emergency staff positions and emergency broadcast (migration 0007)."""

from __future__ import annotations

from uuid import UUID

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient
from test_community_fakes import ANDREI, FakeClockService, FakeLiveCache, FakeNow, FakeRoutedLoad, FakeSupabase

from app.core import contracts
from app.core.auth import require_organizer, require_persona
from app.core.errors import install_error_handlers
from app.modules.live import service as live_service
from app.modules.news import router as news_router
from app.modules.news.service import NewsService
from app.modules.organizer import router as organizer_router
from app.modules.organizer import safety
from app.modules.organizer.service import OfferService
from app.modules.queues.service import QueueService


@pytest.fixture()
def env(monkeypatch):
    now = FakeNow()
    db = FakeSupabase(now)
    offers = OfferService(db_factory=lambda: db, now=now)
    services = type("S", (), {})()
    services.clock = FakeClockService(now)
    services.queues = QueueService(db_factory=lambda: db, now=now)
    services.offers = offers
    services.news = NewsService(db_factory=lambda: db, now=now)
    services.routed_load = FakeRoutedLoad()
    services.live_cache = FakeLiveCache()
    monkeypatch.setattr(contracts, "services", services, raising=False)
    monkeypatch.setattr("app.core.db.get_db", lambda: db)

    app = FastAPI()
    install_error_handlers(app)
    for module in (organizer_router, news_router):
        app.include_router(module.router, prefix="/api/v1")
    app.dependency_overrides[require_organizer] = lambda: True
    app.dependency_overrides[require_persona] = lambda: UUID(ANDREI)
    app.dependency_overrides[organizer_router.get_offer_service] = lambda: offers
    app.dependency_overrides[organizer_router.get_community_db] = lambda: db
    app.dependency_overrides[news_router.get_news_db] = lambda: db
    return type("Env", (), {"db": db, "services": services, "client": TestClient(app)})()


def test_social_post_lifecycle(env):
    c = env.client
    r = c.post(
        "/api/v1/organizer/social",
        json={
            "source": "instagram",
            "account": "nibiru.universe",
            "kind": "artist_announcement",
            "caption": "First names for NIBIRU 2027!",
            "artist_name": "Headliner",
            "url": "https://www.instagram.com/p/example/",
            "image_url": "https://example.supabase.co/storage/v1/object/public/social/a.jpg",
        },
    )
    assert r.status_code == 201, r.text
    post = r.json()
    assert post["kind"] == "artist_announcement" and post["is_pinned"] is False

    # Without include=social the news payload is unchanged (social stays null).
    plain = c.get("/api/v1/news").json()
    assert plain["social"] is None and len(plain["items"]) == 2
    feed = c.get("/api/v1/news?include=social").json()
    assert [p["id"] for p in feed["social"]] == [post["id"]]

    # Hide it: gone from the public feed, still listed for the organizer.
    assert c.patch(f"/api/v1/organizer/social/{post['id']}", json={"is_hidden": True}).status_code == 200
    assert c.get("/api/v1/social").json() == []
    assert len(c.get("/api/v1/organizer/social").json()) == 1

    assert c.delete(f"/api/v1/organizer/social/{post['id']}").status_code == 204
    assert c.delete(f"/api/v1/organizer/social/{post['id']}").status_code == 404


def test_social_feed_empty_when_table_missing():
    class Broken:
        def table(self, _name):
            raise RuntimeError('relation "social_posts" does not exist')

    from app.modules.news.social import list_social

    assert list_social(Broken()) == []
    assert safety.list_staff(Broken()) == []
    assert safety.get_emergency(Broken()).active is False


def test_staff_upsert_and_live_state(env):
    c = env.client
    r = c.put(
        "/api/v1/organizer/staff",
        json=[
            {"id": "fire_arena", "kind": "fire", "name": "Fire crew · Arena", "px": 2330, "py": 1700},
            {"id": "steward_gate", "kind": "steward", "name": "Stewards · Gate", "px": 1600, "py": 560, "active": False},
        ],
    )
    assert r.status_code == 200, r.text
    assert {s["id"] for s in r.json()} == {"fire_arena", "steward_gate"}
    # Move one.
    c.put("/api/v1/organizer/staff", json=[{"id": "fire_arena", "kind": "fire", "name": "Fire crew · Arena", "px": 2400, "py": 1650}])
    live = live_service._safety_json()
    assert [(s["id"], s["px"]) for s in live["staff"]] == [("fire_arena", 2400)]  # inactive ones hidden
    assert c.put("/api/v1/organizer/staff", json=[{"id": "Bad Id", "kind": "fire", "name": "x", "px": 1, "py": 1}]).status_code == 422


def test_emergency_broadcast_and_reset(env):
    c = env.client
    r = c.post("/api/v1/organizer/emergency", json={"active": True, "title": "Evacuate the Arena"})
    assert r.status_code == 200, r.text
    assert r.json()["active"] is True and r.json()["title"] == "Evacuate the Arena"
    assert live_service._safety_json()["emergency"]["active"] is True
    assert env.db.tables["news_items"][-1]["kind"] == "safety"
    assert env.services.live_cache.state_version >= 2

    # The demo reset ends a left-over emergency.
    env.services.offers.reset()
    assert live_service._safety_json()["emergency"]["active"] is False
