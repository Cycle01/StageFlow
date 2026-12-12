from __future__ import annotations

from datetime import datetime
from typing import Literal
from uuid import UUID

from pydantic import BaseModel, Field

PlanItemKind = Literal["performance", "meal", "walk", "note"]


class PlanItem(BaseModel):
    """One item of the ``plan`` card (MAP.md §6.6), stored unchanged."""

    kind: PlanItemKind
    starts_at: datetime
    ends_at: datetime
    title: str
    zone_id: str | None = None
    ref_id: str | None = None
    note: str | None = None


class PlanSaveRequest(BaseModel):
    title: str = Field(min_length=1, max_length=60)
    items: list[PlanItem] = Field(max_length=50)


class Plan(BaseModel):
    id: UUID
    persona_id: UUID
    title: str
    items: list[PlanItem]
    created_at: datetime
    updated_at: datetime


class PlanResponse(BaseModel):
    is_demo: bool = True
    plan: Plan | None
