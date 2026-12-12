"""RoutedLoadService (MAP.md §6.4 "Routed load input", §3.4 contract).

Implemented by Bogdan during the takeover: routed-load reads and recommendation events are real.
``simulate_groups`` needs Darius's solver + ranker (``app.ai.ranker``); until those land it answers
``503 upstream_unavailable`` instead of guessing.
"""

from __future__ import annotations

import math
from datetime import datetime, timedelta, timezone
from typing import Any, Callable
from uuid import UUID

from app.core import config
from app.core.contracts import LoadLevel, RecommendationSource, RoutedLoad, SimulationSummary
from app.core.errors import ApiError


def _parse(value: Any) -> datetime:
    parsed = datetime.fromisoformat(str(value).replace("Z", "+00:00"))
    return parsed if parsed.tzinfo else parsed.replace(tzinfo=timezone.utc)


def project_queue(effective_minutes: int | None, routed_people: int, throughput: int) -> int | None:
    """``queue_minutes_projected`` of §6.4. ``None`` stays ``None`` (unknown queue)."""
    if effective_minutes is None:
        return None
    expected_arrivals = routed_people * config.ROUTED_CONVERSION_RATE
    return effective_minutes + math.ceil(expected_arrivals * 10 / throughput)


def load_level(projected: int | None, routed_people: int, throughput: int) -> LoadLevel:
    """Load level table of §2.5 (integer comparisons, no float ratios)."""
    if (projected is not None and projected >= config.SURGE_THRESHOLD_MINUTES) or routed_people >= throughput:
        return "high"
    if routed_people * 2 >= throughput:
        return "moderate"
    return "low"


class RoutedLoadServiceImpl:
    def __init__(
        self,
        db_factory: Callable[[], Any],
        vendors: Callable[[], list[dict[str, Any]]],
        effective_queues: Callable[[], dict[str, Any]],
        now: Callable[[], datetime] | None = None,
    ) -> None:
        self._db = db_factory
        self._vendors = vendors
        self._queues = effective_queues
        self._now = now or (lambda: datetime.now(timezone.utc))

    def _routed_people(self, exclude_actor_key: str | None) -> dict[str, int]:
        since = (self._now() - timedelta(minutes=config.ROUTED_WINDOW_MINUTES)).isoformat()
        events = (
            self._db()
            .table("ai_recommendation_events")
            .select("vendor_id,group_size,actor_key,created_at")
            .gte("created_at", since)
            .execute()
            .data
            or []
        )
        latest: dict[str, dict[str, Any]] = {}  # actor_key -> most recent event
        for event in events:
            actor = event["actor_key"]
            if actor == exclude_actor_key:
                continue
            if actor not in latest or _parse(event["created_at"]) > _parse(latest[actor]["created_at"]):
                latest[actor] = event
        totals: dict[str, int] = {}
        for event in latest.values():
            totals[event["vendor_id"]] = totals.get(event["vendor_id"], 0) + int(event["group_size"])
        return totals

    def get_routed_load(self, exclude_actor_key: str | None = None) -> dict[str, RoutedLoad]:
        routed = self._routed_people(exclude_actor_key)
        queues = self._queues()
        result: dict[str, RoutedLoad] = {}
        for vendor in self._vendors():
            vid = vendor["id"]
            people = routed.get(vid, 0)
            throughput = int(vendor["throughput_people_per_10min"])
            queue = queues.get(vid)
            effective = queue.estimated_minutes if queue is not None else None
            projected = project_queue(effective, people, throughput)
            result[vid] = RoutedLoad(
                vendor_id=vid,
                routed_people_10min=people,
                queue_minutes_projected=projected,
                load_level=load_level(projected, people, throughput),
            )
        return result

    def record_recommendation(
        self,
        vendor_id: str,
        group_size: int,
        actor_key: str,
        persona_id: UUID | None,
        source: RecommendationSource,
    ) -> None:
        self._db().table("ai_recommendation_events").insert(
            {
                "vendor_id": vendor_id,
                "group_size": max(1, min(20, int(group_size))),
                "persona_id": str(persona_id) if persona_id else None,
                "actor_key": actor_key,
                "source": source,
            }
        ).execute()

    def simulate_groups(self, groups: int = config.SIMULATION_GROUPS) -> SimulationSummary:
        try:
            from app.ai import simulation  # Darius: add app/ai/simulation.py with run(groups, service) -> SimulationSummary
        except ImportError:
            raise ApiError(
                "upstream_unavailable",
                "Group simulation needs the food ranker, which is not deployed yet.",
                503,
            ) from None
        return simulation.run(groups, self)
