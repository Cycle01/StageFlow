"""GET /locations/route (MAP.md §5.1 row 5, payload §5.9)."""

from __future__ import annotations

from uuid import UUID

from fastapi import APIRouter, Depends, Query

from app.core.auth import require_persona
from app.modules.locations import service

router = APIRouter(prefix="/locations", tags=["locations"])


@router.get("/route")
def get_route(
    from_zone_id: str = Query(...),
    to_zone_id: str = Query(...),
    _: UUID = Depends(require_persona),
) -> dict:
    minutes, path = service.route(from_zone_id, to_zone_id)
    return {
        "is_demo": True,
        "from_zone_id": from_zone_id,
        "to_zone_id": to_zone_id,
        "walking_minutes": minutes,
        "path_zone_ids": path,
    }
