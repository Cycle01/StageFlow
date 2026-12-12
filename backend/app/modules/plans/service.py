"""Plans: one saved plan per persona, upserted (MAP.md §5.9)."""

from __future__ import annotations

from datetime import datetime
from typing import Any, Callable
from uuid import UUID

from app.core.db import get_db
from app.core.utils import iso, parse_ts, rows, utc_now
from app.modules.plans.schemas import Plan, PlanItem

PLAN_COLUMNS = "id,persona_id,title,items,created_at,updated_at"


def to_plan(row: dict[str, Any]) -> Plan:
    return Plan(
        id=row["id"],
        persona_id=row["persona_id"],
        title=row["title"],
        items=[PlanItem.model_validate(item) for item in (row.get("items") or [])],
        created_at=parse_ts(row["created_at"]),
        updated_at=parse_ts(row["updated_at"]),
    )


class PlanService:
    def __init__(self, db_factory: Callable[[], Any] = get_db, now: Callable[[], datetime] = utc_now) -> None:
        self._db = db_factory
        self._now = now

    def get_current(self, persona_id: UUID) -> Plan | None:
        data = rows(
            self._db().table("plans").select(PLAN_COLUMNS).eq("persona_id", str(persona_id)).limit(1).execute()
        )
        return to_plan(data[0]) if data else None

    def save(self, persona_id: UUID, title: str, items: list[PlanItem]) -> Plan:
        now = iso(self._now())
        payload = {
            "persona_id": str(persona_id),
            "title": title,
            "items": [item.model_dump(mode="json") for item in items],
            "updated_at": now,
        }
        db = self._db()
        existing = self.get_current(persona_id)
        if existing is None:
            payload["created_at"] = now
            data = rows(db.table("plans").insert(payload).execute())
        else:
            data = rows(db.table("plans").update(payload).eq("persona_id", str(persona_id)).execute())
        return to_plan(data[0])
