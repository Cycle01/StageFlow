"""Load shared/data/social_seed.json into social_posts (migration 0007). Idempotent: posts match on url.

Usage (repo root): npm run seed:social
"""

from __future__ import annotations

import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "backend"))

from dotenv import load_dotenv  # noqa: E402

load_dotenv(ROOT / "backend" / ".env")

from app.core.db import get_db  # noqa: E402
from app.core.utils import rows  # noqa: E402

FIELDS = ("source", "account", "kind", "caption", "artist_name", "url", "image_url", "published_at", "is_pinned")


def main() -> None:
    posts = json.loads((ROOT / "shared" / "data" / "social_seed.json").read_text(encoding="utf-8"))["posts"]
    db = get_db()
    existing = {r["url"]: r["id"] for r in rows(db.table("social_posts").select("id,url").execute()) if r.get("url")}
    created = updated = 0
    for post in posts:
        values = {k: post.get(k) for k in FIELDS}
        if post["url"] in existing:
            db.table("social_posts").update(values).eq("id", existing[post["url"]]).execute()
            updated += 1
        else:
            db.table("social_posts").insert({**values, "is_seed": True, "is_hidden": False}).execute()
            created += 1
    print(f"social_posts: {created} created, {updated} updated, {len(posts)} in seed")


if __name__ == "__main__":
    main()
