"""Shared helpers for the five Agent 3 modules (queues, wallet, news, plans, organizer).

Everything here only *imports* from ``app.core`` (Agent 2); nothing in core is reimplemented.
The small adapters below exist because Agent 3 code is written against the frozen interface
of MAP.md §3.4 / §5.8 and must keep working with whatever exact helper names Agent 2 ships.
"""

from __future__ import annotations

import math
from datetime import datetime, timezone
from threading import Lock
from typing import Any
from uuid import UUID

from fastapi import HTTPException

from app.core import config, contracts

# --------------------------------------------------------------------------- constants (§6.1)

QUEUE_WINDOW_MINUTES: int = getattr(config, "QUEUE_WINDOW_MINUTES", 15)
QUEUE_REPORT_COOLDOWN_MINUTES: int = getattr(config, "QUEUE_REPORT_COOLDOWN_MINUTES", 10)
BUCKET_MINUTES: dict[str, int] = getattr(
    config, "BUCKET_MINUTES", {"0-5": 3, "5-10": 8, "10-20": 15, "20+": 25}
)
QUEUE_SHORT_MAX: int = getattr(config, "QUEUE_SHORT_MAX", 5)
QUEUE_MODERATE_MAX: int = getattr(config, "QUEUE_MODERATE_MAX", 14)
DEFAULT_SURGE_MINUTES: int = getattr(config, "DEFAULT_SURGE_MINUTES", 25)
DEFAULT_OFFER_PERCENT: int = getattr(config, "DEFAULT_OFFER_PERCENT", 20)
DEFAULT_OFFER_DURATION_MINUTES: int = getattr(config, "DEFAULT_OFFER_DURATION_MINUTES", 30)
SIMULATION_GROUPS: int = getattr(config, "SIMULATION_GROUPS", 40)


def demo_pin_festival_time() -> datetime:
    value = getattr(config, "DEMO_PIN_FESTIVAL_TIME", "2027-07-09T22:20:00Z")
    return value if isinstance(value, datetime) else parse_ts(value)


# --------------------------------------------------------------------------- time


def utc_now() -> datetime:
    """Real server UTC. Every rolling window and cooldown uses this, never the festival clock."""
    return datetime.now(timezone.utc)


def parse_ts(value: Any) -> datetime | None:
    if value is None:
        return None
    if isinstance(value, datetime):
        return value if value.tzinfo else value.replace(tzinfo=timezone.utc)
    text = str(value).strip().replace("Z", "+00:00")
    # PostgREST may return fractional seconds with fewer than 6 digits; fromisoformat handles it on 3.11+.
    parsed = datetime.fromisoformat(text)
    return parsed if parsed.tzinfo else parsed.replace(tzinfo=timezone.utc)


def iso(dt: datetime) -> str:
    """ISO-8601 UTC with a ``Z`` suffix, as PostgREST filters and the API contract expect."""
    return dt.astimezone(timezone.utc).isoformat().replace("+00:00", "Z")


# --------------------------------------------------------------------------- database


def get_db() -> Any:
    """Return the supabase-py client singleton from ``app.core.db`` (Agent 2)."""
    from app.core import db as core_db

    for name in ("get_db", "get_client", "get_supabase", "client", "db", "supabase"):
        candidate = getattr(core_db, name, None)
        if candidate is None:
            continue
        return candidate() if callable(candidate) and not hasattr(candidate, "table") else candidate
    raise RuntimeError("app.core.db exposes no supabase client")


def rows(response: Any) -> list[dict[str, Any]]:
    data = getattr(response, "data", None)
    if data is None and isinstance(response, dict):
        data = response.get("data")
    return list(data or [])


# --------------------------------------------------------------------------- errors (§5.8)


def api_error(
    code: str,
    message: str,
    http_status: int,
    field: str | None = None,
    retry_after_seconds: int | None = None,
) -> Exception:
    """Build the normalized error from ``app.core.errors`` (Agent 2).

    Falls back to an HTTPException that carries the same envelope if the core error class
    has a different constructor, so the client always receives the §5.8 shape.
    """
    try:
        from app.core import errors as core_errors

        for name in ("ApiError", "APIError", "AppError", "StageFlowError"):
            cls = getattr(core_errors, name, None)
            if cls is None:
                continue
            try:
                return cls(
                    code=code,
                    message=message,
                    http_status=http_status,
                    field=field,
                    retry_after_seconds=retry_after_seconds,
                )
            except TypeError:
                continue
    except ImportError:
        pass
    headers = {"Retry-After": str(retry_after_seconds)} if retry_after_seconds else None
    return HTTPException(
        status_code=http_status,
        detail={
            "is_demo": True,
            "error": {
                "code": code,
                "message": message,
                "http_status": http_status,
                "field": field,
                "retry_after_seconds": retry_after_seconds,
                "request_id": None,
            },
        },
        headers=headers,
    )


def not_found(what: str, value: str, field: str | None = None) -> Exception:
    return api_error("not_found", f"Unknown {what}: {value}.", 404, field=field)


# --------------------------------------------------------------------------- auth adapters


def persona_uuid(principal: Any) -> UUID:
    """Turn whatever ``app.core.auth.require_persona`` returns into the persona UUID."""
    if isinstance(principal, UUID):
        return principal
    if isinstance(principal, str):
        return UUID(principal)
    if isinstance(principal, dict):
        return UUID(str(principal.get("id") or principal.get("persona_id")))
    for attr in ("id", "persona_id"):
        value = getattr(principal, attr, None)
        if value is not None:
            return UUID(str(value))
    raise api_error("invalid_persona", "Unknown persona.", 401)


# --------------------------------------------------------------------------- live cache seam


def invalidate_live_cache() -> None:
    """Seam rule 3: every mutation that changes /live-state ends with this call."""
    contracts.services.live_cache.invalidate()


def current_state_version() -> int | None:
    cache = contracts.services.live_cache
    for name in ("state_version", "version", "get_state_version"):
        value = getattr(cache, name, None)
        if value is None:
            continue
        value = value() if callable(value) else value
        if isinstance(value, int):
            return value
    return None


# --------------------------------------------------------------------------- static data
#
# vendors and personas are static tables (§4.4). They are read once from Supabase and kept
# in memory, exactly like the festival pack; no per-request query for them.


class StaticTables:
    def __init__(self) -> None:
        self._lock = Lock()
        self._vendors: list[dict[str, Any]] | None = None
        self._personas: dict[str, dict[str, Any]] | None = None

    def vendors(self) -> list[dict[str, Any]]:
        if self._vendors is None:
            with self._lock:
                if self._vendors is None:
                    data = rows(
                        get_db()
                        .table("vendors")
                        .select("id,zone_id,name,category,baseline_queue_minutes,throughput_people_per_10min,is_open")
                        .execute()
                    )
                    self._vendors = sorted(data, key=lambda v: VENDOR_SEED_ORDER.get(v["id"], 999))
        return self._vendors

    def vendor(self, vendor_id: str) -> dict[str, Any] | None:
        return next((v for v in self.vendors() if v["id"] == vendor_id), None)

    def require_vendor(self, vendor_id: str) -> dict[str, Any]:
        vendor = self.vendor(vendor_id)
        if vendor is None:
            raise not_found("vendor", vendor_id, field="vendor_id")
        return vendor

    def personas(self) -> dict[str, dict[str, Any]]:
        if self._personas is None:
            with self._lock:
                if self._personas is None:
                    data = rows(get_db().table("personas").select("id,display_name,initial_budget_bani").execute())
                    self._personas = {str(p["id"]): p for p in data}
        return self._personas

    def require_persona(self, persona_id: UUID) -> dict[str, Any]:
        persona = self.personas().get(str(persona_id))
        if persona is None:
            raise api_error("invalid_persona", "Unknown persona.", 401)
        return persona

    def clear(self) -> None:
        with self._lock:
            self._vendors = None
            self._personas = None


# Seed order of §4.4 (the vendors table has no sort column; /live-state lists vendors in seed order).
VENDOR_SEED_ORDER: dict[str, int] = {
    vendor_id: index
    for index, vendor_id in enumerate(
        [
            "street_burger_west",
            "wrap_roll_west",
            "covrig_co_west",
            "bar_litoral_west",
            "veggie_lab_east",
            "langos_mare_east",
            "mici_grill_east",
            "pizza_felie_east",
            "bar_val_east",
            "gelato_tent",
            "espresso_poarta",
            "bar_trap",
        ]
    )
}

static_tables = StaticTables()


def queue_level(minutes: int | None) -> str:
    """§2.5 thresholds."""
    if minutes is None:
        return "unknown"
    if minutes <= QUEUE_SHORT_MAX:
        return "short"
    if minutes <= QUEUE_MODERATE_MAX:
        return "moderate"
    return "surge"


def ceil_minutes(seconds: float) -> int:
    return max(1, math.ceil(seconds / 60))


# --------------------------------------------------------------------------- news rows
#
# Both the news module (feed) and the organizer module (broadcast, flash-offer news) write
# news_items. Seam rule 1 forbids importing another module's service.py, so the row helpers
# live here.

NEWS_COLUMNS = "id,kind,title,body,vendor_id,created_at,is_demo"


def to_news_item(row: dict[str, Any]) -> contracts.NewsItem:
    return contracts.NewsItem(
        id=row["id"],
        kind=row["kind"],
        title=row["title"],
        body=row["body"],
        vendor_id=row.get("vendor_id"),
        created_at=parse_ts(row["created_at"]),
        is_demo=bool(row.get("is_demo", True)),
    )


def insert_news(db: Any, now: datetime, kind: str, title: str, body: str, vendor_id: str | None = None) -> contracts.NewsItem:
    inserted = rows(
        db.table("news_items")
        .insert(
            {
                "kind": kind,
                "title": title,
                "body": body,
                "vendor_id": vendor_id,
                "is_seed": False,
                "created_at": iso(now),
            }
        )
        .execute()
    )
    return to_news_item(inserted[0])
