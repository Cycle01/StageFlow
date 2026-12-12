"""Small shared helpers: real-UTC time, timestamp parsing/formatting, supabase rows, queue levels."""

from __future__ import annotations

import math
from datetime import datetime, timezone
from typing import Any

from app.core import config


def utc_now() -> datetime:
    """Real server UTC. Every rolling window and cooldown uses this, never the festival clock."""
    return datetime.now(timezone.utc)


def parse_ts(value: Any) -> datetime | None:
    """Parse a PostgREST / ISO timestamp into an aware UTC datetime (``None`` stays ``None``)."""
    if value is None:
        return None
    if isinstance(value, datetime):
        return value if value.tzinfo else value.replace(tzinfo=timezone.utc)
    parsed = datetime.fromisoformat(str(value).strip().replace("Z", "+00:00"))
    return parsed if parsed.tzinfo else parsed.replace(tzinfo=timezone.utc)


def iso(dt: datetime | None) -> str | None:
    """ISO-8601 UTC with a ``Z`` suffix, as the API contract and PostgREST filters expect."""
    if dt is None:
        return None
    return dt.astimezone(timezone.utc).isoformat().replace("+00:00", "Z")


def z_suffix(value: Any) -> Any:
    """Rewrite a ``+00:00`` timestamp string to the contract's ``Z`` form; anything else unchanged."""
    if isinstance(value, str) and len(value) >= 20 and value[10] == "T" and value.endswith("+00:00"):
        return value[:-6] + "Z"
    return value


def rows(response: Any) -> list[dict[str, Any]]:
    """The ``data`` list of a supabase-py response."""
    return list(getattr(response, "data", None) or [])


def queue_level(minutes: int | None) -> str:
    """Queue level thresholds of MAP.md §2.5."""
    if minutes is None:
        return "unknown"
    if minutes <= config.QUEUE_SHORT_MAX:
        return "short"
    if minutes <= config.QUEUE_MODERATE_MAX:
        return "moderate"
    return "surge"


def ceil_minutes(seconds: float) -> int:
    return max(1, math.ceil(seconds / 60))
