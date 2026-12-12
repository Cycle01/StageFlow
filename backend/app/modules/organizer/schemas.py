from __future__ import annotations

from datetime import datetime
from typing import Literal
from uuid import UUID

from pydantic import BaseModel, Field

from app.core.contracts import ActiveOffer, ClockMode, EffectiveQueue, FestivalClock, NewsItem

# ---------------------------------------------------------------- surge (§5.7)


class SurgeRequest(BaseModel):
    vendor_id: str = Field(min_length=1)
    active: bool
    queue_minutes: int | None = Field(default=None, ge=0, le=120)


class SurgeResponse(BaseModel):
    is_demo: bool = True
    vendor_id: str
    active: bool
    override_id: UUID | None
    queue: EffectiveQueue
    state_version: int | None


# ---------------------------------------------------------------- flash offer (§5.7)


class FlashOfferRequest(BaseModel):
    vendor_id: str = Field(min_length=1)
    active: bool
    discount_percent: int | None = Field(default=None, ge=5, le=50)
    duration_minutes: int | None = Field(default=None, ge=5, le=180)
    title: str | None = Field(default=None, min_length=1, max_length=80)


class FlashOfferResponse(BaseModel):
    is_demo: bool = True
    active: bool
    offer: ActiveOffer | None
    news_item_id: UUID | None
    state_version: int | None


# ---------------------------------------------------------------- clock (§5.9)


class ClockRequest(BaseModel):
    mode: ClockMode
    pinned_festival_time: datetime | None = None


class ClockResponse(BaseModel):
    is_demo: bool = True
    clock: FestivalClock
    state_version: int | None


# ---------------------------------------------------------------- broadcast (§5.9)


class BroadcastRequest(BaseModel):
    kind: Literal["announcement", "schedule_change", "safety"]
    title: str = Field(min_length=1, max_length=80)
    body: str = Field(default="", max_length=240)


class BroadcastResponse(BaseModel):
    is_demo: bool = True
    news_item: NewsItem
    state_version: int | None


# ---------------------------------------------------------------- reset (§5.9)


class ResetDeleted(BaseModel):
    queue_reports: int
    organizer_overrides: int
    flash_offers: int
    ai_recommendation_events: int
    wallet_expenses: int
    plans: int
    news_items: int


class ResetResponse(BaseModel):
    is_demo: bool = True
    reset_at: datetime
    deleted: ResetDeleted
    wallet_baseline_rows: int
    clock: FestivalClock
    state_version: int | None


# ---------------------------------------------------------------- simulate (§5.9)


class SimulateRequest(BaseModel):
    groups: int = Field(default=40, ge=1, le=200)


class SimulateVendorRow(BaseModel):
    vendor_id: str
    groups: int
    people: int
    queue_minutes_projected: int | None


class SimulateResponse(BaseModel):
    is_demo: bool = True
    groups: int
    people: int
    distribution: list[SimulateVendorRow]
    max_queue_minutes_projected: int | None
    state_version: int | None


# ---------------------------------------------------------------- social feed (0007)


class SocialPostCreate(BaseModel):
    source: Literal["instagram", "tiktok", "facebook", "website", "organizer"] = "instagram"
    account: str = Field(min_length=1, max_length=60)
    kind: Literal["photo", "video", "artist_announcement", "news"] = "photo"
    caption: str = Field(default="", max_length=600)
    artist_name: str | None = Field(default=None, max_length=80)
    url: str | None = Field(default=None, max_length=500)
    image_url: str | None = Field(default=None, max_length=800)
    published_at: datetime | None = None
    is_pinned: bool = False


class SocialPostUpdate(BaseModel):
    caption: str | None = Field(default=None, max_length=600)
    artist_name: str | None = Field(default=None, max_length=80)
    is_pinned: bool | None = None
    is_hidden: bool | None = None


class UploadResponse(BaseModel):
    is_demo: bool = True
    image_url: str


# ---------------------------------------------------------------- emergency (0007)


class EmergencyRequest(BaseModel):
    active: bool
    title: str = Field(default="Emergency: follow the exits", max_length=80)
    body: str = Field(default="Stay calm, follow the red route on your map to the nearest exit and listen to the stewards.", max_length=240)
