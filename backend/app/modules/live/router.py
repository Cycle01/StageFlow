"""GET /health, /bootstrap, /live-state (MAP.md §5.1 rows 1–3)."""

from __future__ import annotations

from uuid import UUID

from fastapi import APIRouter, Depends

from app.core.auth import require_persona, require_persona_or_organizer
from app.modules.live import service

router = APIRouter(tags=["live"])


@router.get("/health")
def health() -> dict:
    return service.build_health()


@router.get("/bootstrap")
def bootstrap(persona_id: UUID = Depends(require_persona)) -> dict:
    return service.build_bootstrap(persona_id)


@router.get("/live-state")
def live_state(_: UUID | None = Depends(require_persona_or_organizer)) -> dict:
    return service.get_live_state()
