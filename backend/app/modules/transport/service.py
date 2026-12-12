"""Read-only static departure cards."""
from app.core.pack import pack
from app.core.utils import parse_ts
from app.modules.locations.service import walking_minutes


def get_next_departures(route_id, from_zone_id, festival_now, limit=3, *, last=False):
    cards = []
    for route in pack.transport_routes:
        if route_id and route["id"] != route_id:
            continue
        walk = walking_minutes(from_zone_id, route["pickup_zone_id"])
        departures = []
        for dep in sorted(pack.transport_departures, key=lambda d: d["departs_at"]):
            if dep["route_id"] != route["id"] or (last and not dep["is_last_of_night"]):
                continue
            seconds = (parse_ts(dep["departs_at"]) - festival_now).total_seconds()
            if seconds < 0:
                continue
            minutes = int(seconds // 60)
            departures.append(dict(departure_id=dep["id"], departs_at=dep["departs_at"],
                                   departs_in_minutes=minutes, catchable=minutes >= walk,
                                   is_last_of_night=dep["is_last_of_night"]))
        fields = {k: route[k] for k in ("kind", "destination", "fare_bani", "provenance",
                                        "pickup_zone_id", "pickup_poi_id")}
        cards.append(dict(fields, type="transport_departures", route_id=route["id"],
                          route_name=route["name"], walking_minutes=walk, departures=departures[:limit],
                          actions=[dict(type="open_transport", label="View Next Departures", route_id=route["id"])]))
    return cards
