"""The frozen seam between modules (MAP.md §3.4). Changes only through the Contract Change Protocol."""

from __future__ import annotations

from dataclasses import dataclass
from datetime import datetime
from typing import Literal, Protocol
from uuid import UUID

from pydantic import BaseModel

QueueSource = Literal["crowd", "organizer_override", "baseline", "unknown"]
QueueLevel = Literal["short", "moderate", "surge", "unknown"]
Confidence = Literal["high", "medium", "low", "none"]
LoadLevel = Literal["low", "moderate", "high"]
ClockMode = Literal["live", "pinned"]
NewsKind = Literal["announcement", "schedule_change", "flash_offer", "safety"]
RecommendationSource = Literal["ai_chat", "ai_voice", "smart_finder", "simulation"]


class FestivalClock(BaseModel):
    mode: ClockMode
    festival_now: datetime  # UTC
    server_now: datetime  # UTC, real time


class EffectiveQueue(BaseModel):
    vendor_id: str
    estimated_minutes: int | None  # None only when source == "unknown"
    level: QueueLevel
    source: QueueSource
    sample_size: int  # unique crowd reporters in the window; 0 for other sources
    confidence: Confidence
    updated_at: datetime | None  # real UTC of newest contributing row


class ActiveOffer(BaseModel):
    id: UUID
    vendor_id: str
    title: str
    discount_percent: int  # 5..50
    starts_at: datetime  # real UTC
    ends_at: datetime  # real UTC
    is_demo: bool


class NewsItem(BaseModel):
    id: UUID
    kind: NewsKind
    title: str
    body: str
    vendor_id: str | None
    created_at: datetime  # real UTC
    is_demo: bool


class RoutedLoad(BaseModel):
    vendor_id: str
    routed_people_10min: int
    queue_minutes_projected: int | None
    load_level: LoadLevel


class SimulationVendorCount(BaseModel):
    vendor_id: str
    groups: int
    people: int


class SimulationSummary(BaseModel):
    groups: int
    people: int
    distribution: list[SimulationVendorCount]


class ClockService(Protocol):  # core/clock.py
    def get_festival_now(self) -> FestivalClock: ...
    def set_clock(self, mode: ClockMode, pinned_festival_time: datetime | None) -> FestivalClock: ...


class QueueReadService(Protocol):  # modules/queues/service.py
    def get_effective_queues(self) -> dict[str, EffectiveQueue]: ...


class OfferReadService(Protocol):  # modules/organizer/service.py
    def get_active_offers(self) -> list[ActiveOffer]: ...


class NewsReadService(Protocol):  # modules/news/service.py
    def get_latest_news(self, limit: int = 10) -> list[NewsItem]: ...


class RoutedLoadService(Protocol):  # ai/load.py
    def get_routed_load(self, exclude_actor_key: str | None = None) -> dict[str, RoutedLoad]: ...
    def record_recommendation(
        self,
        vendor_id: str,
        group_size: int,
        actor_key: str,
        persona_id: UUID | None,
        source: RecommendationSource,
    ) -> None: ...
    def simulate_groups(self, groups: int = 40) -> SimulationSummary: ...


class LiveCache(Protocol):  # core/cache.py
    def invalidate(self) -> None: ...


@dataclass
class Services:
    clock: ClockService
    queues: QueueReadService
    offers: OfferReadService
    news: NewsReadService
    routed_load: RoutedLoadService
    live_cache: LiveCache


services: Services  # assigned exactly once, in main.py, at startup


def get_festival_now() -> FestivalClock:
    return services.clock.get_festival_now()


def get_effective_queues() -> dict[str, EffectiveQueue]:
    return services.queues.get_effective_queues()


def get_active_offers() -> list[ActiveOffer]:
    return services.offers.get_active_offers()
