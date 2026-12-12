"""Adapt the festival pack and current services to the food solver."""
from uuid import UUID

from app.ai import solver
from app.ai.load import load_level, project_queue
from app.ai.ranker import rank_food_options
from app.core import config, contracts
from app.core.errors import ApiError
from app.core.pack import pack
from app.core.utils import iso
from app.modules.food.schemas import FoodConstraints
from app.modules.locations.service import route, walking_minutes


def _card(query, vendor, picks, offer, queue, people, projected):
    vid, zone = vendor["id"], vendor["zone_id"]
    subtotal = sum(p["quantity"] * p["unit_price_bani"] for p in picks)
    total = sum(p["quantity"] * p["unit_price_final_bani"] for p in picks)
    walk, path = route(query.zone_id, zone)
    time = walk + projected + vendor["prep_minutes"]
    back = 0
    if query.deadline_minutes is not None:
        back = walking_minutes(zone, query.destination_zone_id or query.zone_id)
    deadline = solver.deadline_details(query, time, back)
    unverified = any(p["allergens"] is None for p in picks)
    warnings = []
    if unverified:
        warnings.append("allergens_unverified")
    if deadline and deadline["eat_mode"] == "walk":
        warnings.append("eat_on_the_way")
    if queue.estimated_minutes is None:
        warnings.append("queue_unknown")
    return dict(
        type="food_option", vendor_id=vid, vendor_name=vendor["name"],
        zone_id=zone, zone_name=pack.zone(zone)["name"], picks=picks,
        subtotal_bani=subtotal, discount_bani=subtotal - total, total_bani=total,
        budget_bani=query.budget_bani,
        budget_left_bani=None if query.budget_bani is None else query.budget_bani - total,
        offer=None if not offer else dict(id=str(offer.id), title=offer.title,
                                          discount_percent=offer.discount_percent, ends_at=iso(offer.ends_at)),
        walking_minutes=walk, path_zone_ids=path, queue_minutes_now=queue.estimated_minutes,
        queue_minutes_projected=projected, queue_level=queue.level, queue_source=queue.source,
        prep_minutes=vendor["prep_minutes"], time_to_food_minutes=time, deadline=deadline,
        routed_people_10min=people,
        load_level=load_level(projected, people, vendor["throughput_people_per_10min"]),
        allergens_unverified=unverified, warnings=warnings,
        actions=[dict(type="view_on_map", label="View on Map", vendor_id=vid),
                 dict(type="open_menu", label="Open Menu", vendor_id=vid)],
    )


def search_food(query: FoodConstraints, persona_id: UUID, *, profile_dietary=None, clock=None,
                actor_key: str | None = None) -> dict:
    for field in ("zone_id", "destination_zone_id"):
        zone = getattr(query, field)
        if zone is not None and pack.zone(zone) is None:
            raise ApiError("not_found", "Unknown zone.", 404, field=field)
    if query.destination_zone_id is None:
        query = query.model_copy(update={"destination_zone_id": query.zone_id})

    if profile_dietary is None:
        profile_dietary = pack.require_persona(persona_id)["dietary"]
    diners = solver.diner_requirements(query, profile_dietary)
    actor = actor_key or str(persona_id)
    clock = clock or contracts.get_festival_now()
    queues = contracts.get_effective_queues()
    offers = {o.vendor_id: o for o in contracts.get_active_offers()}
    load = contracts.services.routed_load.get_routed_load(exclude_actor_key=actor)
    people = {vid: row.routed_people_10min for vid, row in load.items()}
    result = rank_snapshot(query, diners, queues, offers, people, clock.server_now, persona_id, actor)
    if query.record and result["results"]:
        contracts.services.routed_load.record_recommendation(
            result["results"][0]["vendor_id"], query.group_size, actor, persona_id, "smart_finder")
        contracts.services.live_cache.invalidate()
    return dict(is_demo=True, generated_at=iso(clock.server_now), festival_now=iso(clock.festival_now),
                query=query.model_dump(), **result)


def rank_snapshot(query, diners, queues, offers, routed_people, now, persona_id, actor):
    """Run the same feasibility checks and ranking for real and simulated requests."""
    candidates, rejected, misses = [], [], []
    for vendor in pack.vendors:
        vid = vendor["id"]
        items = [i for i in pack.menu_items_for(vid)
                 if i["is_available"] and i["category"] in solver.CATEGORIES[query.meal_type]]
        if not items:
            continue
        queue = queues[vid]
        people = routed_people.get(vid, 0)
        minutes = queue.estimated_minutes
        if minutes is None:
            minutes = config.UNKNOWN_QUEUE_ASSUMED_MINUTES
        throughput = vendor["throughput_people_per_10min"]
        projected = project_queue(minutes, people, throughput)
        offer = offers.get(vid)
        if not vendor["is_open"]:
            failure = solver.Rejection("closed", {})
        elif query.offers_only and not offer:
            failure = solver.Rejection("filtered_no_offer", {})
        elif query.short_queue_only and projected >= 10:
            failure = solver.Rejection("filtered_long_queue", {"queue_minutes_projected": projected})
        else:
            picks = solver.choose_items(items, diners, query.avoid_allergens,
                                        offer.discount_percent if offer else 0)
            if isinstance(picks, solver.Rejection):
                failure = picks
            else:
                card = _card(query, vendor, picks, offer, queue, people, projected)
                failures = solver.feasibility(card)
                if not failures:
                    candidates.append(solver.FoodCandidate(card, throughput))
                    continue
                failure = failures[0]
                if len(failures) == 1:
                    misses.append((card, failure))
        rejected.append(dict(vendor_id=vid, vendor_name=vendor["name"],
                             reason=failure.reason, detail=failure.detail))

    ranked = rank_food_options(candidates, query, persona_id, now, actor_key=actor)
    return dict(results=ranked.results, rejected=rejected,
                skipped_surging=ranked.skipped_surging,
                near_misses=[] if ranked.results else solver.near_misses(misses))
