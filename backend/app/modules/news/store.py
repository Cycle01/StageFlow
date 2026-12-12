"""news_items row helpers, shared by the news feed and the organizer (broadcast, flash-offer news).

Seam rule 1 forbids importing another module's ``service.py``, so these live in their own file.
"""

from __future__ import annotations

from datetime import datetime
from typing import Any

from app.core.contracts import NewsItem
from app.core.utils import iso, parse_ts, rows

NEWS_COLUMNS = "id,kind,title,body,vendor_id,created_at,is_demo"


def to_news_item(row: dict[str, Any]) -> NewsItem:
    return NewsItem(
        id=row["id"],
        kind=row["kind"],
        title=row["title"],
        body=row["body"],
        vendor_id=row.get("vendor_id"),
        created_at=parse_ts(row["created_at"]),
        is_demo=bool(row.get("is_demo", True)),
    )


def insert_news(db: Any, now: datetime, kind: str, title: str, body: str, vendor_id: str | None = None) -> NewsItem:
    inserted = rows(
        db.table("news_items")
        .insert({"kind": kind, "title": title, "body": body, "vendor_id": vendor_id, "is_seed": False, "created_at": iso(now)})
        .execute()
    )
    return to_news_item(inserted[0])
