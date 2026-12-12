"""QueueService — the effective queue per vendor (MAP.md §6.1) and crowd queue reports (§5.7)."""

from __future__ import annotations

from datetime import datetime, timedelta
from typing import Any, Callable
from uuid import UUID

from app.core.config import BUCKET_MINUTES, QUEUE_REPORT_COOLDOWN_MINUTES, QUEUE_WINDOW_MINUTES
from app.core.contracts import EffectiveQueue
from app.core.db import get_db
from app.core.errors import ApiError
from app.core.pack import pack
from app.core.utils import ceil_minutes, iso, parse_ts, queue_level, rows, utc_now


def median_half_up(values: list[int]) -> int:
    """Median; for an even count the mean of the two middle values rounded half up (§6.1)."""
    ordered = sorted(values)
    n = len(ordered)
    mid = n // 2
    if n % 2:
        return ordered[mid]
    return (ordered[mid - 1] + ordered[mid] + 1) // 2


def crowd_confidence(sample_size: int) -> str:
    if sample_size >= 5:
        return "high"
    if sample_size >= 3:
        return "medium"
    return "low"


class QueueService:
    """Implements ``contracts.QueueReadService``."""

    def __init__(self, db_factory: Callable[[], Any] = get_db, now: Callable[[], datetime] = utc_now) -> None:
        self._db = db_factory
        self._now = now

    # ------------------------------------------------------------------ read side (protocol)

    def get_effective_queues(self) -> dict[str, EffectiveQueue]:
        now = self._now()
        db = self._db()
        overrides = rows(
            db.table("organizer_overrides")
            .select("id,vendor_id,queue_minutes,created_at")
            .is_("cleared_at", "null")
            .execute()
        )
        reports = rows(
            db.table("queue_reports")
            .select("vendor_id,reporter_key,minutes,created_at")
            .gte("created_at", iso(now - timedelta(minutes=QUEUE_WINDOW_MINUTES)))
            .execute()
        )
        return self._compute(pack.vendors, overrides, reports)

    def get_effective_queue(self, vendor_id: str) -> EffectiveQueue:
        return self.get_effective_queues()[vendor_id]

    @staticmethod
    def _compute(
        vendors: list[dict[str, Any]],
        overrides: list[dict[str, Any]],
        reports: list[dict[str, Any]],
    ) -> dict[str, EffectiveQueue]:
        override_by_vendor: dict[str, dict[str, Any]] = {}
        for row in overrides:
            current = override_by_vendor.get(row["vendor_id"])
            if current is None or parse_ts(row["created_at"]) > parse_ts(current["created_at"]):
                override_by_vendor[row["vendor_id"]] = row

        # Latest report per (vendor, reporter) inside the window.
        latest: dict[str, dict[str, dict[str, Any]]] = {}
        for row in reports:
            per_vendor = latest.setdefault(row["vendor_id"], {})
            current = per_vendor.get(row["reporter_key"])
            if current is None or parse_ts(row["created_at"]) > parse_ts(current["created_at"]):
                per_vendor[row["reporter_key"]] = row

        result: dict[str, EffectiveQueue] = {}
        for vendor in vendors:
            vid = vendor["id"]
            override = override_by_vendor.get(vid)
            crowd = latest.get(vid)
            if override is not None:
                minutes = int(override["queue_minutes"])
                queue = EffectiveQueue(
                    vendor_id=vid,
                    estimated_minutes=minutes,
                    level=queue_level(minutes),
                    source="organizer_override",
                    sample_size=0,
                    confidence="high",
                    updated_at=parse_ts(override["created_at"]),
                )
            elif crowd:
                contributing = list(crowd.values())
                minutes = median_half_up([int(r["minutes"]) for r in contributing])
                queue = EffectiveQueue(
                    vendor_id=vid,
                    estimated_minutes=minutes,
                    level=queue_level(minutes),
                    source="crowd",
                    sample_size=len(contributing),
                    confidence=crowd_confidence(len(contributing)),
                    updated_at=max(parse_ts(r["created_at"]) for r in contributing),
                )
            elif vendor.get("baseline_queue_minutes") is not None:
                minutes = int(vendor["baseline_queue_minutes"])
                queue = EffectiveQueue(
                    vendor_id=vid,
                    estimated_minutes=minutes,
                    level=queue_level(minutes),
                    source="baseline",
                    sample_size=0,
                    confidence="low",
                    updated_at=None,
                )
            else:
                queue = EffectiveQueue(
                    vendor_id=vid,
                    estimated_minutes=None,
                    level="unknown",
                    source="unknown",
                    sample_size=0,
                    confidence="none",
                    updated_at=None,
                )
            result[vid] = queue
        return result

    # ------------------------------------------------------------------ write side

    def submit_report(self, persona_id: UUID, vendor_id: str, bucket: str) -> tuple[dict[str, Any], datetime]:
        """Store a crowd report. Returns ``(row, next_allowed_at)``; raises 404 / 429."""
        pack.require_vendor(vendor_id)
        now = self._now()
        reporter_key = str(persona_id)
        cooldown = timedelta(minutes=QUEUE_REPORT_COOLDOWN_MINUTES)
        db = self._db()

        previous = rows(
            db.table("queue_reports")
            .select("created_at")
            .eq("vendor_id", vendor_id)
            .eq("reporter_key", reporter_key)
            .gte("created_at", iso(now - cooldown))
            .order("created_at", desc=True)
            .limit(1)
            .execute()
        )
        if previous:
            allowed_at = parse_ts(previous[0]["created_at"]) + cooldown
            retry_after = max(1, int((allowed_at - now).total_seconds() + 0.999))
            raise ApiError(
                "rate_limited",
                f"You already reported this queue. Try again in {ceil_minutes(retry_after)} minutes.",
                429,
                retry_after_seconds=retry_after,
            )

        inserted = rows(
            db.table("queue_reports")
            .insert(
                {
                    "vendor_id": vendor_id,
                    "persona_id": reporter_key,
                    "reporter_key": reporter_key,
                    "bucket": bucket,
                    "minutes": BUCKET_MINUTES[bucket],
                    "created_at": iso(now),
                }
            )
            .execute()
        )
        row = inserted[0]
        created_at = parse_ts(row.get("created_at")) or now
        return row, created_at + cooldown
