from __future__ import annotations

from pydantic import BaseModel

from app.core.contracts import NewsItem


class NewsFeedResponse(BaseModel):
    is_demo: bool = True
    items: list[NewsItem]
