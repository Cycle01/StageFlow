"""Pure group meal selection and feasibility calculations (MAP §6.3)."""
from collections import Counter
from dataclasses import dataclass

from app.core import config
from app.modules.food.schemas import FoodConstraints

CATEGORIES = {
    "meal": {"main"}, "snack": {"snack", "dessert"}, "drink": {"drink"},
    "any": {"main", "snack", "dessert", "drink"},
}


@dataclass
class FoodCandidate:
    card: dict
    throughput_people_per_10min: int


@dataclass
class Rejection:
    reason: str
    detail: dict


def diner_requirements(query: FoodConstraints, profile: list[str]) -> list[set[str]]:
    diners = [set(query.dietary_all) for _ in range(query.group_size)]
    if not query.dietary_all and not query.special_diners:
        diners[0].update(profile)
    index = 0
    for extra in query.special_diners:
        for _ in range(extra.count):
            diners[index].update(extra.dietary)
            index += 1
    return diners


def discounted_price(price: int, percent: int) -> int:
    return price * (100 - percent) // 100


def choose_items(items: list[dict], diners: list[set[str]], avoid: list[str],
                 discount: int) -> list[dict] | Rejection:
    # Each diner can independently buy the cheapest compatible item.
    def price(item):
        return discounted_price(item["price_bani"], discount)

    ordered = sorted(items, key=lambda item: (price(item), item["sort_order"]))
    counts = Counter()
    for tags in diners:
        matching = [item for item in ordered if tags.issubset(item["dietary_tags"])]
        if not matching:
            return Rejection("no_item_for_dietary", {"dietary": sorted(tags)})
        for item in matching:
            allergens = item["allergens"]
            if avoid and (allergens is None or not set(avoid).isdisjoint(allergens)):
                continue
            counts[item["id"]] += 1
            break
        else:
            return Rejection("allergen_conflict", {"avoid_allergens": avoid})

    return [
        dict(menu_item_id=i["id"], name=i["name"], quantity=counts[i["id"]],
             unit_price_bani=i["price_bani"], unit_price_final_bani=price(i),
             dietary_tags=i["dietary_tags"], allergens=i["allergens"])
        for i in ordered if i["id"] in counts
    ]


def deadline_details(query: FoodConstraints, time_to_food: int, return_walk: int) -> dict | None:
    if query.deadline_minutes is None:
        return None
    minimum = time_to_food + return_walk
    sit = minimum + config.EAT_SIT_MINUTES <= query.deadline_minutes
    eating = config.EAT_SIT_MINUTES if sit else config.EAT_WALK_MINUTES
    total = minimum + eating
    return dict(deadline_minutes=query.deadline_minutes,
                destination_zone_id=query.destination_zone_id or query.zone_id,
                eat_mode="sit" if sit else "walk", eat_minutes=eating,
                return_walking_minutes=return_walk, total_minutes=total,
                slack_minutes=query.deadline_minutes - total)


def feasibility(card: dict) -> list[Rejection]:
    """Keep both failures so a near miss never relaxes two constraints."""
    failures = []
    left = card["budget_left_bani"]
    if left is not None and left < 0:
        failures.append(Rejection("over_budget", {
            "cheapest_total_bani": card["total_bani"], "over_by_bani": -left,
        }))
    deadline = card["deadline"]
    if deadline and deadline["slack_minutes"] < 0:
        failures.append(Rejection("misses_deadline", {
            "minimum_total_minutes": deadline["total_minutes"],
            "late_by_minutes": -deadline["slack_minutes"],
        }))
    return failures


def near_misses(misses: list[tuple[dict, Rejection]]) -> list[dict]:
    cards = []
    for reason, relaxed, metric, delta in (
        ("over_budget", "budget", "total_bani", "over_by_bani"),
        ("misses_deadline", "deadline", "time_to_food_minutes", "late_by_minutes"),
    ):
        choices = [(card, failure) for card, failure in misses if failure.reason == reason]
        if choices:
            card, failure = min(choices, key=lambda pair: (pair[0][metric], pair[0]["vendor_id"]))
            cards.append(dict(card, rank=len(cards) + 1,
                              near_miss={"relaxed": relaxed, delta: failure.detail[delta]}))
    return cards
