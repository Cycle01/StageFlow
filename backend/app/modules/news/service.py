"""NewsService — latest news items, newest first (MAP.md §3.4 NewsReadService)."""

from __future__ import annotations

from datetime import datetime
from typing import Any, Callable

from app.core.contracts import NewsItem
from app.core.db import get_db
from app.core.utils import rows, utc_now
from app.modules.news.store import NEWS_COLUMNS, insert_news, to_news_item

NEWS_FEED_MAX = 50


class NewsService:
    """Implements ``contracts.NewsReadService``."""

    def __init__(self, db_factory: Callable[[], Any] = get_db, now: Callable[[], datetime] = utc_now) -> None:
        self._db = db_factory
        self._now = now

    def get_latest_news(self, limit: int = 10) -> list[NewsItem]:
        data = rows(
            self._db()
            .table("news_items")
            .select(NEWS_COLUMNS)
            .order("created_at", desc=True)
            .limit(max(1, min(limit, NEWS_FEED_MAX)))
            .execute()
        )
        return [to_news_item(row) for row in data]

    def create(self, kind: str, title: str, body: str, vendor_id: str | None = None) -> NewsItem:
        return insert_news(self._db(), self._now(), kind, title, body, vendor_id)
