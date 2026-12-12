"""Run a reproducible mix of festival groups against one live queue snapshot."""
from collections import Counter
from concurrent.futures import ThreadPoolExecutor

from app.ai.solver import diner_requirements
from app.core import contracts
from app.core.errors import ApiError
from app.core.utils import utc_now
from app.modules.food.schemas import FoodConstraints
from app.modules.food.service import rank_snapshot

# Eight parties total 25 people. Use 20 lei per diner up to the demo's 60 lei group budget.
SIZES = (2, 4, 3, 5, 1, 4, 3, 3)
ORIGINS = ("hydration_central", "main_stage", "electronic_tent", "trap_stage", "food_east")


def run(groups: int, service: contracts.RoutedLoadService) -> contracts.SimulationSummary:
    queues = contracts.get_effective_queues()
    offers = {o.vendor_id: o for o in contracts.get_active_offers()}
    now = utc_now()
    load = service.get_routed_load()
    projected = Counter({vid: row.routed_people_10min for vid, row in load.items()})
    counts, people = Counter(), Counter()
    events = []
    for index in range(groups):
        actor = f"sim-{index:02d}"
        size = SIZES[index % len(SIZES)]
        query = FoodConstraints(zone_id=ORIGINS[index % len(ORIGINS)], group_size=size,
                                budget_bani=min(6000, size * 2000), limit=1)
        result = rank_snapshot(query, diner_requirements(query, []), queues, offers,
                               projected, now, None, actor)
        if not result["results"]:
            raise ApiError("upstream_unavailable", "No meals available for the simulation.", 503)
        vendor = result["results"][0]["vendor_id"]
        projected[vendor] += size
        counts[vendor] += 1
        people[vendor] += size
        events.append((vendor, size, actor))

    def record(event):
        vendor, size, actor = event
        service.record_recommendation(vendor, size, actor, None, source="simulation")

    # Decisions are sequential. The independent writes can overlap within the panel timeout.
    try:
        with ThreadPoolExecutor(max_workers=6) as pool:
            list(pool.map(record, events))
    except Exception as exc:
        # Some inserts may already have succeeded. Refresh the dashboard even on failure.
        contracts.services.live_cache.invalidate()
        raise ApiError("upstream_unavailable", "Could not record all simulated groups.", 503) from exc
    distribution = [contracts.SimulationVendorCount(vendor_id=v, groups=counts[v], people=n)
                    for v, n in people.most_common()]
    return contracts.SimulationSummary(groups=groups, people=sum(people.values()), distribution=distribution)
