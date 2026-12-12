"""Crowd queue reports for the real NIBIRU food brands (the 72 stands of the food directory).

The demo pack tracks only 12 vendors; festival-goers report queues for every NIBIRU stand from the
phone's Queue Report screen. Reports are stored in ``brand_queue_reports`` (migration 0008) and,
until that migration is applied or when the DB is unreachable, kept in memory so the feature
still works for the single Railway worker.

Endpoints
- ``POST /queues/brand-report``      (persona) one report: brand_id, stand_id?, bucket, note?
- ``GET  /queues/brands``            (public)  current estimate per brand, for every phone
- ``GET  /organizer/queue-reports``  (organizer) estimates + the latest reports (vendor and brand)
"""

from __future__ import annotations

import json
import logging
import threading
from functools import lru_cache
from pathlib import Path
from collections import deque
from datetime import datetime, timedelta
from typing import Any, Literal
from uuid import UUID, uuid4

from fastapi import APIRouter, Depends, Query
from pydantic import BaseModel, Field

from app.core.auth import require_organizer, require_persona
from app.core.config import BUCKET_MINUTES
from app.core.errors import ApiError
from app.core.utils import iso, parse_ts, utc_now

log = logging.getLogger(__name__)


@lru_cache(maxsize=1)
def _brand_names() -> dict[str, str]:
    try:
        data = json.loads((Path(__file__).resolve().parents[2] / "ai" / "data" / "food_directory.json").read_text("utf-8"))
        return {b["id"]: b["name"] for b in data.get("brands", [])}
    except Exception:  # noqa: BLE001
        return {}


def brand_name(brand_id: str) -> str:
    from app.core.pack import pack

    vendor = next((v for v in pack.vendors if v["id"] == brand_id), None)
    return _brand_names().get(brand_id) or (vendor or {}).get("name") or brand_id

Bucket = Literal["0-5", "5-10", "10-20", "20+"]
WINDOW_MINUTES = 45
COOLDOWN_SECONDS = 120
MEMORY_LIMIT = 2000

router = APIRouter(tags=["queues"])
organizer_router = APIRouter(prefix="/organizer", tags=["organizer"])


class BrandReportRequest(BaseModel):
    brand_id: str = Field(min_length=1, max_length=80)
    stand_id: str | None = Field(default=None, max_length=80)
    bucket: Bucket
    note: str | None = Field(default=None, max_length=140)


class BrandEstimate(BaseModel):
    brand_id: str
    name: str = ""
    minutes: int
    level: Literal["short", "moderate", "surge"]
    count: int
    last_at: datetime


class BrandReport(BaseModel):
    id: str
    kind: Literal["brand", "vendor"] = "brand"
    brand_id: str
    name: str = ""
    stand_id: str | None = None
    bucket: str
    minutes: int
    note: str | None = None
    reporter: str
    created_at: datetime


class BrandReportResponse(BaseModel):
    is_demo: bool = True
    accepted: bool = True
    report: BrandReport
    estimate: BrandEstimate | None


class BrandsResponse(BaseModel):
    is_demo: bool = True
    window_minutes: int = WINDOW_MINUTES
    server_now: datetime
    brands: list[BrandEstimate]


class OrganizerQueueResponse(BrandsResponse):
    reports: list[BrandReport]
    reports_last_hour: int
    storage: Literal["db", "memory"]


class _Store:
    """DB first; memory when the table is missing or the DB is down."""

    def __init__(self) -> None:
        self._memory: deque[dict[str, Any]] = deque(maxlen=MEMORY_LIMIT)
        self._lock = threading.Lock()
        self._db_ok: bool | None = None
        self._last_by_reporter: dict[tuple[str, str], datetime] = {}

    def _db(self) -> Any | None:
        if self._db_ok is False:
            return None
        try:
            from app.core.db import get_db

            return get_db()
        except Exception:  # noqa: BLE001 - no Supabase configured
            self._db_ok = False
            return None

    @property
    def storage(self) -> Literal["db", "memory"]:
        return "db" if self._db_ok else "memory"

    def add(self, row: dict[str, Any]) -> None:
        db = self._db()
        if db is not None:
            try:
                db.table("brand_queue_reports").insert({**row, "created_at": iso(row["created_at"])}).execute()
                self._db_ok = True
                return
            except Exception as exc:  # noqa: BLE001 - table missing before migration 0008
                log.warning("brand_queue_reports insert failed (%s); keeping reports in memory", type(exc).__name__)
                self._db_ok = False
        with self._lock:
            self._memory.append(row)

    def since(self, since: datetime) -> list[dict[str, Any]]:
        db = self._db()
        if db is not None:
            try:
                data = (db.table("brand_queue_reports")
                        .select("id,brand_id,stand_id,bucket,minutes,note,reporter_key,created_at")
                        .gte("created_at", iso(since)).order("created_at", desc=True).limit(500).execute().data)
                self._db_ok = True
                return [{**r, "created_at": parse_ts(r["created_at"])} for r in data or []]
            except Exception:  # noqa: BLE001
                self._db_ok = False
        with self._lock:
            return sorted((r for r in self._memory if r["created_at"] >= since), key=lambda r: r["created_at"], reverse=True)

    def check_cooldown(self, reporter: str, brand_id: str, now: datetime) -> None:
        last = self._last_by_reporter.get((reporter, brand_id))
        if last and (now - last).total_seconds() < COOLDOWN_SECONDS:
            raise ApiError("report_cooldown", "You reported this stand a moment ago.", 429,
                           retry_after_seconds=int(COOLDOWN_SECONDS - (now - last).total_seconds()))
        self._last_by_reporter[(reporter, brand_id)] = now


store = _Store()


def estimates(rows: list[dict[str, Any]], now: datetime) -> list[BrandEstimate]:
    """Weighted mean of the bucket minutes, newer reports weigh more (same formula as the phone)."""
    groups: dict[str, list[dict[str, Any]]] = {}
    for row in rows:
        if now - row["created_at"] <= timedelta(minutes=WINDOW_MINUTES):
            groups.setdefault(row["brand_id"], []).append(row)
    out = []
    for brand_id, items in groups.items():
        total = weight = 0.0
        for item in items:
            w = 1 / (1 + (now - item["created_at"]).total_seconds() / 600)
            total += item["minutes"] * w
            weight += w
        minutes = round(total / weight)
        level = "short" if minutes <= 6 else "moderate" if minutes <= 14 else "surge"
        out.append(BrandEstimate(brand_id=brand_id, name=brand_name(brand_id), minutes=minutes, level=level, count=len(items),
                                 last_at=max(i["created_at"] for i in items)))
    return sorted(out, key=lambda e: (-e.minutes, e.brand_id))


def _report(row: dict[str, Any]) -> BrandReport:
    return BrandReport(id=str(row["id"]), brand_id=row["brand_id"], name=brand_name(row["brand_id"]), stand_id=row.get("stand_id"), bucket=row["bucket"],
                       minutes=row["minutes"], note=row.get("note"), reporter=str(row.get("reporter_key", ""))[:8],
                       created_at=row["created_at"])


@router.post("/queues/brand-report", status_code=201, response_model=BrandReportResponse)
def report_brand(body: BrandReportRequest, persona_id: UUID = Depends(require_persona)) -> BrandReportResponse:
    now = utc_now()
    reporter = str(persona_id)
    store.check_cooldown(reporter, body.brand_id, now)
    row = {"id": str(uuid4()), "brand_id": body.brand_id, "stand_id": body.stand_id, "bucket": body.bucket,
           "minutes": BUCKET_MINUTES[body.bucket], "note": (body.note or "").strip() or None,
           "reporter_key": reporter, "created_at": now}
    store.add(row)
    current = [e for e in estimates(store.since(now - timedelta(minutes=WINDOW_MINUTES)), now) if e.brand_id == body.brand_id]
    return BrandReportResponse(report=_report(row), estimate=current[0] if current else None)


@router.get("/queues/brands", response_model=BrandsResponse)
def brand_queues() -> BrandsResponse:
    now = utc_now()
    return BrandsResponse(server_now=now, brands=estimates(store.since(now - timedelta(minutes=WINDOW_MINUTES)), now))


def _vendor_reports(since: datetime) -> list[BrandReport]:
    """Reports for the 12 demo vendors (queue_reports), so the organizer sees one feed."""
    try:
        from app.core.db import get_db

        data = (get_db().table("queue_reports").select("id,vendor_id,bucket,minutes,reporter_key,created_at")
                .gte("created_at", iso(since)).order("created_at", desc=True).limit(200).execute().data)
    except Exception:  # noqa: BLE001
        return []
    return [BrandReport(id=str(r["id"]), kind="vendor", brand_id=r["vendor_id"], name=brand_name(r["vendor_id"]), bucket=r["bucket"], minutes=r["minutes"],
                        reporter=str(r.get("reporter_key", ""))[:8], created_at=parse_ts(r["created_at"])) for r in data or []]


@organizer_router.get("/queue-reports", response_model=OrganizerQueueResponse)
def organizer_queue_reports(_: bool = Depends(require_organizer), hours: int = Query(default=2, ge=1, le=24)) -> OrganizerQueueResponse:
    now = utc_now()
    since = now - timedelta(hours=hours)
    rows = store.since(since)
    feed = sorted([_report(r) for r in rows] + _vendor_reports(since), key=lambda r: r.created_at, reverse=True)[:200]
    return OrganizerQueueResponse(
        server_now=now, brands=estimates(rows, now), reports=feed,
        reports_last_hour=sum(1 for r in feed if now - r.created_at <= timedelta(hours=1)),
        storage=store.storage,
    )
