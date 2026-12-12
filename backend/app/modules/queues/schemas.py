from __future__ import annotations

from datetime import datetime
from typing import Literal
from uuid import UUID

from pydantic import BaseModel, Field

from app.core.contracts import EffectiveQueue

Bucket = Literal["0-5", "5-10", "10-20", "20+"]


class QueueReportRequest(BaseModel):
    vendor_id: str = Field(min_length=1)
    bucket: Bucket


class QueueReportResponse(BaseModel):
    is_demo: bool = True
    report_id: UUID
    accepted: bool = True
    next_allowed_at: datetime
    queue: EffectiveQueue
    state_version: int | None
