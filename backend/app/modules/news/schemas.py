from __future__ import annotations

from pydantic import BaseModel

from app.core.contracts import NewsItem
from app.modules.news.social import SocialPost


class NewsFeedResponse(BaseModel):
    is_demo: bool = True
    items: list[NewsItem]
    social: list[SocialPost] | None = None  # only with ?include=social
