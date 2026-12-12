from __future__ import annotations

from uuid import UUID

from fastapi import APIRouter, Depends

from app.core import contracts
from app.core.auth import require_persona
from app.modules.news.schemas import NewsFeedResponse
from app.modules.news.service import NEWS_FEED_MAX

router = APIRouter(tags=["news"])


@router.get("/news", response_model=NewsFeedResponse)
def get_news(persona_id: UUID = Depends(require_persona)) -> NewsFeedResponse:
    return NewsFeedResponse(items=contracts.services.news.get_latest_news(limit=NEWS_FEED_MAX))
