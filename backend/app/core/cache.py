"""LiveCache: 1-second in-process cache for /live-state plus ``state_version`` (MAP.md §5.3)."""

from __future__ import annotations

import time
from threading import Lock
from typing import Any, Callable

from app.core import config


class LiveCacheImpl:
    def __init__(self, ttl_seconds: float = config.LIVE_CACHE_TTL_SECONDS) -> None:
        self._ttl = ttl_seconds
        self._lock = Lock()
        self._value: Any = None
        self._built_at = 0.0
        self.state_version = 1  # restarts at 1 on server restart; clients compare for inequality

    def invalidate(self) -> None:
        with self._lock:
            self.state_version += 1
            self._value = None

    def get(self, build: Callable[[int], Any]) -> Any:
        """Return the cached value or rebuild it with ``build(state_version)``."""
        with self._lock:
            fresh = self._value is not None and time.monotonic() - self._built_at < self._ttl
            if fresh:
                return self._value
            version = self.state_version
        value = build(version)
        with self._lock:
            if self.state_version == version:
                self._value = value
                self._built_at = time.monotonic()
        return value
