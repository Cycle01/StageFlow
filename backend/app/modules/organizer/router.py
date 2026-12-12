"""All /organizer endpoints (MAP.md §5.1 rows 14–19). Every one requires X-Organizer-Key."""

from __future__ import annotations

from typing import Any

from fastapi import APIRouter, Depends, File, UploadFile

from app.core import contracts
from app.core.auth import require_organizer
from app.core.config import DEMO_PIN_FESTIVAL_TIME
from app.core.db import get_db
from app.core.errors import ApiError
from app.core.utils import utc_now
from app.modules.news.social import SocialPost, delete_social, insert_social, list_social, update_social, upload_social_image
from app.modules.news.store import insert_news
from app.modules.organizer import safety
from app.modules.organizer.schemas import (
    BroadcastRequest,
    BroadcastResponse,
    ClockRequest,
    ClockResponse,
    EmergencyRequest,
    FlashOfferRequest,
    FlashOfferResponse,
    ResetDeleted,
    ResetResponse,
    SimulateRequest,
    SimulateResponse,
    SimulateVendorRow,
    SocialPostCreate,
    SocialPostUpdate,
    UploadResponse,
    SurgeRequest,
    SurgeResponse,
)
from app.modules.organizer.service import OfferService, pin_demo_clock

router = APIRouter(prefix="/organizer", tags=["organizer"])

_service = OfferService()


def get_offer_service() -> OfferService:
    return _service


def get_community_db() -> Any:
    """Supabase client for the social / staff / emergency endpoints (overridden in tests)."""
    return get_db()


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


# ---------------------------------------------------------------- social feed (migration 0007)

MAX_IMAGE_BYTES = 6_000_000
IMAGE_TYPES = {"image/jpeg", "image/png", "image/webp", "image/gif"}


@router.get("/social", response_model=list[SocialPost])
def social_list(_organizer: Any = Depends(require_organizer), db: Any = Depends(get_community_db)) -> list[SocialPost]:
    return list_social(db, include_hidden=True)


@router.post("/social", status_code=201, response_model=SocialPost)
def social_create(body: SocialPostCreate, _organizer: Any = Depends(require_organizer), db: Any = Depends(get_community_db)) -> SocialPost:
    post = insert_social(db, body.model_dump(), utc_now())
    contracts.services.live_cache.invalidate()
    return post


@router.patch("/social/{post_id}", response_model=SocialPost)
def social_update(post_id: str, body: SocialPostUpdate, _organizer: Any = Depends(require_organizer), db: Any = Depends(get_community_db)) -> SocialPost:
    values = body.model_dump(exclude_none=True)
    if not values:
        raise ApiError("validation_error", "Nothing to update.", 422)
    post = update_social(db, post_id, values)
    if post is None:
        raise ApiError("not_found", "Unknown post.", 404, field="post_id")
    contracts.services.live_cache.invalidate()
    return post


@router.delete("/social/{post_id}", status_code=204)
def social_delete(post_id: str, _organizer: Any = Depends(require_organizer), db: Any = Depends(get_community_db)) -> None:
    if not delete_social(db, post_id):
        raise ApiError("not_found", "Unknown post.", 404, field="post_id")
    contracts.services.live_cache.invalidate()


@router.post("/upload", response_model=UploadResponse)
async def upload_image(image: UploadFile = File(...), _organizer: Any = Depends(require_organizer), db: Any = Depends(get_community_db)) -> UploadResponse:
    content_type = (image.content_type or "").lower()
    if content_type not in IMAGE_TYPES:
        raise ApiError("validation_error", "Upload a JPEG, PNG, WebP or GIF image.", 422, field="image")
    data = await image.read()
    if not data or len(data) > MAX_IMAGE_BYTES:
        raise ApiError("validation_error", "Image must be between 1 byte and 6 MB.", 422, field="image")
    return UploadResponse(image_url=upload_social_image(db, data, content_type, image.filename))


# ---------------------------------------------------------------- emergency staff + broadcast (migration 0007)


@router.get("/staff", response_model=list[safety.StaffPosition])
def staff_list(_organizer: Any = Depends(require_organizer), db: Any = Depends(get_community_db)) -> list[safety.StaffPosition]:
    return safety.list_staff(db, include_inactive=True)


@router.put("/staff", response_model=list[safety.StaffPosition])
def staff_upsert(
    body: list[safety.StaffPosition],
    _organizer: Any = Depends(require_organizer),
    db: Any = Depends(get_community_db),
) -> list[safety.StaffPosition]:
    safety.upsert_staff(db, body, utc_now())
    contracts.services.live_cache.invalidate()
    return safety.list_staff(db, include_inactive=True)


@router.delete("/staff/{staff_id}", status_code=204)
def staff_delete(staff_id: str, _organizer: Any = Depends(require_organizer), db: Any = Depends(get_community_db)) -> None:
    if not safety.delete_staff(db, staff_id):
        raise ApiError("not_found", "Unknown staff position.", 404, field="staff_id")
    contracts.services.live_cache.invalidate()


@router.post("/emergency", response_model=safety.EmergencyState)
def emergency(
    body: EmergencyRequest,
    _organizer: Any = Depends(require_organizer),
    db: Any = Depends(get_community_db),
) -> safety.EmergencyState:
    """Every phone polling /live-state switches its map to emergency mode while ``active``."""
    now = utc_now()
    state = safety.set_emergency(db, body.active, body.title, body.body, now)
    if body.active:
        insert_news(db, now, "safety", f"🚨 {body.title}", body.body, None)
    else:
        insert_news(db, now, "safety", "All clear", "The emergency is over. Thank you for following the stewards.", None)
    contracts.services.live_cache.invalidate()
    return state
