"""ClockService: the demo-overridable festival clock (MAP.md §4.1 demo_clock semantics, §7.5).

``festival_now`` = real UTC in ``live`` mode, or ``pinned_festival_time + (now − pinned_at)`` in
``pinned`` mode (the pinned clock keeps ticking). The single ``demo_clock`` row is cached in memory
and re-read at most every few seconds, so a manual SQL reset is picked up quickly.
"""

from __future__ import annotations

from datetime import datetime, timezone
from threading import Lock
from typing import Any, Callable

from app.core import config
from app.core.contracts import ClockMode, FestivalClock

REFRESH_SECONDS = 5.0


def _parse(value: Any) -> datetime | None:
    if value is None:
        return None
    if isinstance(value, datetime):
        return value if value.tzinfo else value.replace(tzinfo=timezone.utc)
    parsed = datetime.fromisoformat(str(value).replace("Z", "+00:00"))
    return parsed if parsed.tzinfo else parsed.replace(tzinfo=timezone.utc)


def _iso(dt: datetime) -> str:
    return dt.astimezone(timezone.utc).isoformat().replace("+00:00", "Z")


class ClockServiceImpl:
    def __init__(self, db_factory: Callable[[], Any], now: Callable[[], datetime] | None = None) -> None:
        self._db = db_factory
        self._now = now or (lambda: datetime.now(timezone.utc))
        self._lock = Lock()
        self._row: dict[str, Any] | None = None
        self._read_at: datetime | None = None

    def _load(self, force: bool = False) -> dict[str, Any]:
        now = self._now()
        with self._lock:
            stale = self._read_at is None or (now - self._read_at).total_seconds() > REFRESH_SECONDS
            if self._row is not None and not stale and not force:
                return self._row
        data = self._db().table("demo_clock").select("mode,pinned_festival_time,pinned_at").eq("id", 1).execute().data
        row = data[0] if data else {"mode": "live", "pinned_festival_time": None, "pinned_at": None}
        with self._lock:
            self._row, self._read_at = row, now
        return row

    def get_festival_now(self) -> FestivalClock:
        row = self._load()
        now = self._now()
        if row["mode"] == "pinned" and row.get("pinned_festival_time") and row.get("pinned_at"):
            festival_now = _parse(row["pinned_festival_time"]) + (now - _parse(row["pinned_at"]))
            return FestivalClock(mode="pinned", festival_now=festival_now, server_now=now)
        return FestivalClock(mode="live", festival_now=now, server_now=now)

    def set_clock(self, mode: ClockMode, pinned_festival_time: datetime | None) -> FestivalClock:
        now = self._now()
        if mode == "pinned":
            pinned = pinned_festival_time or config.DEMO_PIN_FESTIVAL_TIME
            row = {"mode": "pinned", "pinned_festival_time": _iso(pinned), "pinned_at": _iso(now), "updated_at": _iso(now)}
        else:
            row = {"mode": "live", "pinned_festival_time": None, "pinned_at": None, "updated_at": _iso(now)}
        result = self._db().table("demo_clock").update(row).eq("id", 1).execute().data
        if not result:  # the seed row is missing: create it
            self._db().table("demo_clock").insert({"id": 1, **row}).execute()
        with self._lock:
            self._row, self._read_at = row, now
        return self.get_festival_now()
