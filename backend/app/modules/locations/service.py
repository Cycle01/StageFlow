"""Pedestrian routing over zone_edges (MAP.md §4.3). The mobile app has an identical copy (dijkstra.ts).

Tie-break, identical on both sides: lowest walking minutes → fewer hops → the path whose ids
joined with ">" sort first lexicographically.
"""

from __future__ import annotations

import heapq
from functools import lru_cache
from typing import Iterable

from app.core.errors import ApiError
from app.core.pack import pack

Route = tuple[int, list[str]]  # (walking_minutes, path_zone_ids)


def _adjacency(edges: Iterable[dict]) -> dict[str, list[tuple[str, int]]]:
    adj: dict[str, list[tuple[str, int]]] = {}
    for edge in edges:
        a, b, minutes = edge["from_zone_id"], edge["to_zone_id"], int(edge["walking_minutes"])
        adj.setdefault(a, []).append((b, minutes))
        adj.setdefault(b, []).append((a, minutes))
    return adj


def shortest_path(edges: Iterable[dict], from_zone_id: str, to_zone_id: str) -> Route | None:
    adj = _adjacency(edges)
    if from_zone_id == to_zone_id:
        return 0, [from_zone_id]
    # Priority (minutes, hops, joined path) gives the exact tie-break order of §4.3.
    heap: list[tuple[int, int, str, list[str]]] = [(0, 0, from_zone_id, [from_zone_id])]
    settled: set[str] = set()
    while heap:
        minutes, hops, _, path = heapq.heappop(heap)
        node = path[-1]
        if node in settled:
            continue
        settled.add(node)
        if node == to_zone_id:
            return minutes, path
        for nxt, cost in adj.get(node, []):
            if nxt not in settled:
                new_path = path + [nxt]
                heapq.heappush(heap, (minutes + cost, hops + 1, ">".join(new_path), new_path))
    return None


@lru_cache(maxsize=256)
def _cached(from_zone_id: str, to_zone_id: str) -> Route | None:
    return shortest_path(pack.zone_edges, from_zone_id, to_zone_id)


def route(from_zone_id: str, to_zone_id: str) -> Route:
    """Raises ``404 not_found`` for unknown zones."""
    for field, zone_id in (("from_zone_id", from_zone_id), ("to_zone_id", to_zone_id)):
        if pack.zone(zone_id) is None:
            raise ApiError("not_found", f"Unknown zone '{zone_id}'.", 404, field=field)
    found = _cached(from_zone_id, to_zone_id)
    if found is None:
        raise ApiError("not_found", "No walking path between these zones.", 404)
    return found[0], list(found[1])


def walking_minutes(from_zone_id: str, to_zone_id: str) -> int:
    return route(from_zone_id, to_zone_id)[0]
