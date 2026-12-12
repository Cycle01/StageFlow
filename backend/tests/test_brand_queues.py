"""Brand queue reports: phone report → shared estimate → organizer feed (memory store, no Supabase)."""

from datetime import timedelta

from fastapi.testclient import TestClient

from app.core import config
from app.core.utils import utc_now
from app.main import app
from app.modules.queues import brands

PERSONA = {"X-Demo-Persona": "a1111111-1111-4111-8111-111111111111"}
OTHER = {"X-Demo-Persona": "b2222222-2222-4222-8222-222222222222"}


def fresh_store(monkeypatch):
    store = brands._Store()
    store._db_ok = False
    monkeypatch.setattr(brands, "store", store)
    return store


def test_report_estimate_and_cooldown(monkeypatch):
    fresh_store(monkeypatch)
    client = TestClient(app)
    first = client.post("/api/v1/queues/brand-report", json={"brand_id": "kfc", "bucket": "20+"}, headers=PERSONA)
    assert first.status_code == 201
    assert first.json()["estimate"]["minutes"] == 25
    again = client.post("/api/v1/queues/brand-report", json={"brand_id": "kfc", "bucket": "0-5"}, headers=PERSONA)
    assert again.status_code == 429
    other = client.post("/api/v1/queues/brand-report", json={"brand_id": "kfc", "bucket": "0-5"}, headers=OTHER)
    assert other.status_code == 201
    listed = client.get("/api/v1/queues/brands").json()["brands"]
    assert listed[0]["brand_id"] == "kfc" and listed[0]["count"] == 2 and 3 < listed[0]["minutes"] < 25


def test_old_reports_drop_out():
    now = utc_now()
    rows = [{"brand_id": "kfc", "minutes": 25, "created_at": now - timedelta(minutes=50)},
            {"brand_id": "taco_bell", "minutes": 3, "created_at": now - timedelta(minutes=5)}]
    assert [e.brand_id for e in brands.estimates(rows, now)] == ["taco_bell"]


def test_organizer_feed_needs_key(monkeypatch):
    fresh_store(monkeypatch)
    client = TestClient(app)
    client.post("/api/v1/queues/brand-report", json={"brand_id": "kfc", "bucket": "5-10", "note": "two tills open"}, headers=PERSONA)
    assert client.get("/api/v1/organizer/queue-reports").status_code == 401
    body = client.get("/api/v1/organizer/queue-reports", headers={"X-Organizer-Key": config.ORGANIZER_KEY}).json()
    assert body["storage"] == "memory"
    assert body["reports"][0]["note"] == "two tills open"
    assert body["reports_last_hour"] == 1
