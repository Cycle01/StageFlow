"""All /organizer endpoints (MAP.md §5.1 rows 14–19). Every one requires X-Organizer-Key."""

from __future__ import annotations

from typing import Any

from fastapi import APIRouter, Depends

from app.core import contracts
from app.core.auth import require_organizer
from app.core.config import DEMO_PIN_FESTIVAL_TIME
from app.modules.organizer.schemas import (
    BroadcastRequest,
    BroadcastResponse,
    ClockRequest,
    ClockResponse,
    FlashOfferRequest,
    FlashOfferResponse,
    ResetDeleted,
    ResetResponse,
    SimulateRequest,
    SimulateResponse,
    SimulateVendorRow,
    SurgeRequest,
    SurgeResponse,
)
from app.modules.organizer.service import OfferService, pin_demo_clock

router = APIRouter(prefix="/organizer", tags=["organizer"])

_service = OfferService()


def get_offer_service() -> OfferService:
    return _service


@router.post("/surge", response_model=SurgeResponse)
def surge(
    body: SurgeRequest,
    _organizer: Any = Depends(require_organizer),
    service: OfferService = Depends(get_offer_service),
) -> SurgeResponse:
    override_id = service.set_surge(body.vendor_id, body.active, body.queue_minutes)
    contracts.services.live_cache.invalidate()
    return SurgeResponse(
        vendor_id=body.vendor_id,
        active=body.active,
        override_id=override_id,
        queue=contracts.get_effective_queues()[body.vendor_id],
        state_version=contracts.services.live_cache.state_version,
    )


@router.post("/flash-offer", response_model=FlashOfferResponse)
def flash_offer(
    body: FlashOfferRequest,
    _organizer: Any = Depends(require_organizer),
    service: OfferService = Depends(get_offer_service),
) -> FlashOfferResponse:
    offer, news = service.set_flash_offer(
        body.vendor_id, body.active, body.discount_percent, body.duration_minutes, body.title
    )
    contracts.services.live_cache.invalidate()
    return FlashOfferResponse(
        active=body.active,
        offer=offer,
        news_item_id=news.id if news else None,
        state_version=contracts.services.live_cache.state_version,
    )


@router.post("/clock", response_model=ClockResponse)
def clock(body: ClockRequest, _organizer: Any = Depends(require_organizer)) -> ClockResponse:
    pinned = body.pinned_festival_time
    if body.mode == "pinned" and pinned is None:
        pinned = DEMO_PIN_FESTIVAL_TIME
    if body.mode == "live":
        pinned = None
    festival_clock = contracts.services.clock.set_clock(body.mode, pinned)
    contracts.services.live_cache.invalidate()
    return ClockResponse(clock=festival_clock, state_version=contracts.services.live_cache.state_version)


@router.post("/broadcast", status_code=201, response_model=BroadcastResponse)
def broadcast(
    body: BroadcastRequest,
    _organizer: Any = Depends(require_organizer),
    service: OfferService = Depends(get_offer_service),
) -> BroadcastResponse:
    item = service.broadcast(body.kind, body.title, body.body)
    contracts.services.live_cache.invalidate()
    return BroadcastResponse(news_item=item, state_version=contracts.services.live_cache.state_version)


@router.post("/reset", response_model=ResetResponse)
def reset(
    _body: dict[str, Any] | None = None,
    _organizer: Any = Depends(require_organizer),
    service: OfferService = Depends(get_offer_service),
) -> ResetResponse:
    reset_at, deleted, wallet_rows = service.reset()
    festival_clock = pin_demo_clock()
    contracts.services.live_cache.invalidate()
    return ResetResponse(
        reset_at=reset_at,
        deleted=ResetDeleted(**deleted),
        wallet_baseline_rows=wallet_rows,
        clock=festival_clock,
        state_version=contracts.services.live_cache.state_version,
    )


@router.post("/simulate-groups", response_model=SimulateResponse)
def simulate_groups(
    body: SimulateRequest | None = None,
    _organizer: Any = Depends(require_organizer),
) -> SimulateResponse:
    groups = body.groups if body else 40
    summary = contracts.services.routed_load.simulate_groups(groups)
    contracts.services.live_cache.invalidate()
    load = contracts.services.routed_load.get_routed_load()
    distribution = [
        SimulateVendorRow(
            vendor_id=row.vendor_id,
            groups=row.groups,
            people=row.people,
            queue_minutes_projected=load[row.vendor_id].queue_minutes_projected if row.vendor_id in load else None,
        )
        for row in summary.distribution
    ]
    projected = [row.queue_minutes_projected for row in distribution if row.queue_minutes_projected is not None]
    return SimulateResponse(
        groups=summary.groups,
        people=summary.people,
        distribution=distribution,
        max_queue_minutes_projected=max(projected) if projected else None,
        state_version=contracts.services.live_cache.state_version,
    )
