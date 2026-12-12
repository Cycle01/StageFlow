"""Emergency staff positions and the emergency broadcast state (migration 0007).

Read by /live-state (every phone polls it every 5 s), written by the organizer panel.
Reads are defensive: before 0007 runs, staff is empty and the emergency is inactive.
"""

from __future__ import annotations

import logging
from datetime import datetime
from typing import Any, Literal

from pydantic import BaseModel, Field

from app.core.utils import iso, parse_ts, rows

log = logging.getLogger(__name__)

StaffKind = Literal["medic", "police", "fire", "steward", "help_desk"]


class StaffPosition(BaseModel):
    id: str = Field(min_length=1, max_length=60, pattern=r"^[a-z0-9_]+$")
    kind: StaffKind
    name: str = Field(min_length=1, max_length=80)
    px: int = Field(ge=0, le=4000)
    py: int = Field(ge=0, le=2200)
    active: bool = True
    updated_at: datetime | None = None


class EmergencyState(BaseModel):
    active: bool = False
    title: str = ""
    body: str = ""
    started_at: datetime | None = None
    ended_at: datetime | None = None


def list_staff(db: Any, include_inactive: bool = False) -> list[StaffPosition]:
    try:
        query = db.table("staff_positions").select("id,kind,name,px,py,active,updated_at")
        if not include_inactive:
            query = query.eq("active", True)
        data = rows(query.order("kind").order("id").execute())
    except Exception as exc:  # noqa: BLE001
        log.warning("staff positions unavailable: %s", exc)
        return []
    return [
        StaffPosition(
            id=r["id"], kind=r["kind"], name=r["name"], px=int(r["px"]), py=int(r["py"]),
            active=bool(r.get("active", True)), updated_at=parse_ts(r.get("updated_at")),
        )
        for r in data
    ]


def upsert_staff(db: Any, staff: list[StaffPosition], now: datetime) -> None:
    payload = [{**s.model_dump(exclude={"updated_at"}), "updated_at": iso(now)} for s in staff]
    if payload:
        db.table("staff_positions").upsert(payload).execute()


def delete_staff(db: Any, staff_id: str) -> bool:
    return bool(rows(db.table("staff_positions").delete().eq("id", staff_id).execute()))


def get_emergency(db: Any) -> EmergencyState:
    try:
        data = rows(
            db.table("emergency_state").select("active,title,body,started_at,ended_at").eq("id", 1).limit(1).execute()
        )
    except Exception as exc:  # noqa: BLE001
        log.warning("emergency state unavailable: %s", exc)
        return EmergencyState()
    if not data:
        return EmergencyState()
    r = data[0]
    return EmergencyState(
        active=bool(r.get("active")), title=r.get("title") or "", body=r.get("body") or "",
        started_at=parse_ts(r.get("started_at")), ended_at=parse_ts(r.get("ended_at")),
    )


def set_emergency(db: Any, active: bool, title: str, body: str, now: datetime) -> EmergencyState:
    values: dict[str, Any] = {"id": 1, "active": active, "updated_at": iso(now)}
    if active:
        values.update({"title": title, "body": body, "started_at": iso(now), "ended_at": None})
    else:
        values["ended_at"] = iso(now)
    db.table("emergency_state").upsert(values).execute()
    return get_emergency(db)
