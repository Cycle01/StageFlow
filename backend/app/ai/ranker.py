"""Deterministic capacity-aware ranking (MAP §6.4)."""
from dataclasses import dataclass
from datetime import UTC, datetime
from fractions import Fraction
from hashlib import sha256
from uuid import UUID

from app.ai.solver import FoodCandidate
from app.core import config
from app.modules.food.schemas import FoodConstraints


@dataclass
class RankedFood:
    results: list[dict]
    skipped_surging: list[dict]


def _walking_meal(card: dict) -> bool:
    return bool(card["deadline"] and card["deadline"]["eat_mode"] == "walk")


def _spread(pool: list[FoodCandidate], key: str, now: datetime) -> None:
    best = pool[0].card
    tied = [
        item for item in pool
        if _walking_meal(item.card) == _walking_meal(best)
        and item.card["time_to_food_minutes"] <= best["time_to_food_minutes"] + config.NEAR_TIE_MINUTES
    ]

    def ratio(item):
        return Fraction(item.card["routed_people_10min"], item.throughput_people_per_10min)

    lowest = min(map(ratio, tied))
    finalists = sorted((item for item in tied if ratio(item) == lowest),
                       key=lambda item: item.card["vendor_id"])
    minute = now.astimezone(UTC).strftime("%Y-%m-%dT%H:%M")
    digest = sha256(f"{key}|{minute}".encode()).digest()
    chosen = finalists[int.from_bytes(digest, "big") % len(finalists)]
    pool.remove(chosen)
    pool.insert(0, chosen)


def rank_food_options(candidates: list[FoodCandidate], constraints: FoodConstraints,
                      persona_id: UUID | None, now: datetime, actor_key: str | None = None) -> RankedFood:
    def order(item):
        card = item.card
        time, cost, vendor = card["time_to_food_minutes"], card["total_bani"], card["vendor_id"]
        if constraints.sort == "lowest_price":
            return cost, time, vendor
        if constraints.sort == "shortest_queue":
            return card["queue_minutes_projected"], time, vendor
        return _walking_meal(card), time, cost, vendor

    calm, surging = [], []
    for item in sorted(candidates, key=order):
        if item.card["queue_minutes_projected"] >= config.SURGE_THRESHOLD_MINUTES:
            surging.append(item)
        else:
            calm.append(item)

    pool = calm or surging
    if pool and constraints.sort == "fastest_total":
        _spread(pool, str(persona_id).lower() if persona_id else actor_key or "", now)
    skipped = [
        {key: item.card[key] for key in ("vendor_id", "vendor_name", "queue_minutes_projected")}
        for item in surging if calm
    ]
    results = []
    for rank, item in enumerate((calm + surging)[:constraints.limit], start=1):
        card = dict(item.card, rank=rank)
        if not calm:
            card["warnings"] = [*card["warnings"], "surging_only_option"]
        results.append(card)
    return RankedFood(results, skipped)
