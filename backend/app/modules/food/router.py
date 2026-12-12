"""GET /food/search: PLACEHOLDER until Darius's solver + ranker land (MAP.md §5.4).

Darius replaces this file. Until then the endpoint answers the contract's 503 envelope so the
mobile app falls back to its mock (shared/fixtures/food_search_demo.json).
"""

from __future__ import annotations

from uuid import UUID

from fastapi import APIRouter, Depends

from app.core.auth import require_persona
from app.core.errors import ApiError

router = APIRouter(prefix="/food", tags=["food"])


@router.get("/search")
def food_search(_: UUID = Depends(require_persona)) -> dict:
    raise ApiError("upstream_unavailable", "Food search is not deployed yet.", 503)
