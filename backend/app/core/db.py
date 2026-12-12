"""supabase-py client singleton (service-role key, server side only)."""

from __future__ import annotations

from functools import lru_cache

from supabase import Client, create_client

from app.core import config


@lru_cache(maxsize=1)
def get_db() -> Client:
    if not config.SUPABASE_URL or not config.SUPABASE_SERVICE_ROLE_KEY:
        raise RuntimeError("SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY must be set")
    return create_client(config.SUPABASE_URL, config.SUPABASE_SERVICE_ROLE_KEY)
