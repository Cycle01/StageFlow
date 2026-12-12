"""social_posts helpers: the organizer-curated social feed (Instagram, TikTok, website).

Posts are picked by the organizer in the panel; nothing is scraped. Images live in the public
Supabase Storage bucket ``social``. Every read is defensive: before migration 0007 runs the feed
is simply empty instead of breaking /news or /live-state.
"""

from __future__ import annotations

import logging
import uuid
from datetime import datetime
from typing import Any, Literal

from pydantic import BaseModel

from app.core.utils import iso, parse_ts, rows

log = logging.getLogger(__name__)

SocialSource = Literal["instagram", "tiktok", "facebook", "website", "organizer"]
SocialKind = Literal["photo", "video", "artist_announcement", "news"]

SOCIAL_COLUMNS = "id,source,account,kind,caption,artist_name,url,image_url,published_at,is_pinned,is_hidden"
SOCIAL_BUCKET = "social"
SOCIAL_FEED_MAX = 60


class SocialPost(BaseModel):
    id: uuid.UUID
    source: SocialSource
    account: str
    kind: SocialKind
    caption: str
    artist_name: str | None
    url: str | None
    image_url: str | None
    published_at: datetime
    is_pinned: bool
    is_hidden: bool = False


def to_social_post(row: dict[str, Any]) -> SocialPost:
    return SocialPost(
        id=row["id"],
        source=row["source"],
        account=row["account"],
        kind=row["kind"],
        caption=row.get("caption") or "",
        artist_name=row.get("artist_name"),
        url=row.get("url"),
        image_url=row.get("image_url"),
        published_at=parse_ts(row["published_at"]),
        is_pinned=bool(row.get("is_pinned")),
        is_hidden=bool(row.get("is_hidden")),
    )


def list_social(db: Any, limit: int = SOCIAL_FEED_MAX, include_hidden: bool = False) -> list[SocialPost]:
    """Pinned first, then newest first. Empty list if the table does not exist yet."""
    try:
        query = db.table("social_posts").select(SOCIAL_COLUMNS)
        if not include_hidden:
            query = query.eq("is_hidden", False)
        data = rows(
            query.order("is_pinned", desc=True)
            .order("published_at", desc=True)
            .limit(max(1, min(limit, SOCIAL_FEED_MAX)))
            .execute()
        )
    except Exception as exc:  # noqa: BLE001 — table missing before 0007, or a transient DB error
        log.warning("social feed unavailable: %s", exc)
        return []
    return [to_social_post(row) for row in data]


def insert_social(db: Any, values: dict[str, Any], now: datetime) -> SocialPost:
    payload = {"is_hidden": False, **values, "created_at": iso(now)}
    if payload.get("published_at") is None:
        payload["published_at"] = iso(now)
    elif isinstance(payload["published_at"], datetime):
        payload["published_at"] = iso(payload["published_at"])
    inserted = rows(db.table("social_posts").insert(payload).execute())
    return to_social_post(inserted[0])


def update_social(db: Any, post_id: str, values: dict[str, Any]) -> SocialPost | None:
    if isinstance(values.get("published_at"), datetime):
        values = {**values, "published_at": iso(values["published_at"])}
    updated = rows(db.table("social_posts").update(values).eq("id", post_id).execute())
    return to_social_post(updated[0]) if updated else None


def delete_social(db: Any, post_id: str) -> bool:
    return bool(rows(db.table("social_posts").delete().eq("id", post_id).execute()))


def upload_social_image(db: Any, data: bytes, content_type: str, filename: str | None = None) -> str:
    """Store an image in the public ``social`` bucket and return its public URL."""
    storage = db.storage
    try:
        storage.create_bucket(SOCIAL_BUCKET, options={"public": True})
    except Exception:  # noqa: BLE001 — already exists
        pass
    ext = {"image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "image/gif": "gif"}.get(content_type, "jpg")
    path = f"{uuid.uuid4().hex}.{ext}"
    storage.from_(SOCIAL_BUCKET).upload(path, data, {"content-type": content_type, "upsert": "true"})
    url = storage.from_(SOCIAL_BUCKET).get_public_url(path)
    return url.rstrip("?")
