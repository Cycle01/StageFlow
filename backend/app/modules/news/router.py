from __future__ import annotations

from uuid import UUID

from fastapi import APIRouter, Depends, Query

from app.core import contracts
from app.core.auth import require_persona
from app.core.db import get_db
from app.modules.news.schemas import NewsFeedResponse
from app.modules.news.service import NEWS_FEED_MAX
from app.modules.news.social import SocialPost, list_social

router = APIRouter(tags=["news"])


def get_news_db():
    return get_db()


@router.get("/news", response_model=NewsFeedResponse)
def get_news(
    include: str | None = Query(default=None, description="'social' adds the curated social feed"),
    persona_id: UUID = Depends(require_persona),
    db=Depends(get_news_db),
) -> NewsFeedResponse:
    items = contracts.services.news.get_latest_news(limit=NEWS_FEED_MAX)
    social = list_social(db) if include and "social" in include.split(",") else None
    return NewsFeedResponse(items=items, social=social)


@router.get("/social", response_model=list[SocialPost])
def get_social(persona_id: UUID = Depends(require_persona), db=Depends(get_news_db)) -> list[SocialPost]:
    return list_social(db)
