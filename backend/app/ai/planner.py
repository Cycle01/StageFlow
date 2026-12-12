"""Schedule favorite shows in priority order, then fit one feasible meal (MAP §6.7)."""
from dataclasses import dataclass
from datetime import datetime, timedelta
from uuid import UUID

from app.ai import phrasing, tools
from app.core import config, contracts
from app.core.pack import pack
from app.core.utils import iso, parse_ts
from app.modules.food.schemas import FoodConstraints
from app.modules.locations.service import walking_minutes

EARLY = timedelta(minutes=config.PLAN_ARRIVE_EARLY_MINUTES)
PARTIAL = timedelta(minutes=config.PLAN_MIN_PARTIAL_MINUTES)


@dataclass(frozen=True)
class Stop:
    show: dict
    start: datetime
    end: datetime

    @property
    def zone(self):
        return self.show["stage_zone_id"]


def _walk(origin, destination):
    return timedelta(minutes=walking_minutes(origin, destination))


def _schedule(favorites, origin, now):
    priority = {artist: i for i, artist in enumerate(dict.fromkeys(favorites))}
    candidates = [p for p in pack.performances if p["artist_id"] in priority and parse_ts(p["ends_at"]) > now]
    chosen, skipped = [], []
    for show in sorted(candidates, key=lambda p: (priority[p["artist_id"]], p["starts_at"])):
        start, end = parse_ts(show["starts_at"]), parse_ts(show["ends_at"])
        zone = show["stage_zone_id"]
        # A late join can move the start, never the end. Preserve every higher-priority stop.
        previous = next((s for s in reversed(chosen) if s.end <= end), None)
        following = next((s for s in chosen if s.end > end), None)
        arrival = (previous.end if previous else now) + _walk(previous.zone if previous else origin, zone)
        conflict = None
        if following and end + _walk(zone, following.zone) + EARLY > following.start:
            conflict = following
        elif arrival + EARLY > start and end - max(start, arrival) < PARTIAL:
            conflict = previous
            if not previous:
                skipped.append(dict(performance_id=show["id"], artist_name=pack.artist(show["artist_id"])["name"],
                                    reason="insufficient_time", conflicts_with_performance_id=None))
                continue
        if conflict:
            skipped.append(dict(performance_id=show["id"], artist_name=pack.artist(show["artist_id"])["name"],
                                reason="overlaps_higher_priority", conflicts_with_performance_id=conflict.show["id"]))
            continue
        chosen.append(Stop(show, max(start, arrival), end))
        chosen.sort(key=lambda s: s.start)
    return chosen, skipped


def _item(kind, start, end, title, zone, ref=None, note=None):
    return dict(kind=kind, starts_at=iso(start), ends_at=iso(end), title=title,
                zone_id=zone, ref_id=ref, note=note)


def _last_departures(ro):
    last = sorted((d for d in pack.transport_departures if d["is_last_of_night"]),
                  key=lambda d: d["departs_at"])
    if not last:
        return None, None
    lines = []
    for dep in last:
        route = pack.transport_route(dep["route_id"])
        name = route["name"].split("→")[0].strip().removeprefix("Shuttle ")
        lines.append(name + " " + phrasing.local_time(dep["departs_at"]))
    end = parse_ts(last[-1]["departs_at"])
    title = ("Ultimele plecări: " if ro else "Last departures: ") + " · ".join(lines)
    return _item("note", parse_ts(last[0]["departs_at"]), end, title, "shuttle_hub",
                 note="Orar fix" if ro else "Static schedule"), end


def _meal(stops, origin, now, persona_id, clock, query, profile_dietary):
    gaps = []
    for i, stop in enumerate(stops):
        available = int((stop.start - now - EARLY).total_seconds() // 60)
        if available > 0:
            gaps.append((i, origin, available))
        now, origin = stop.end, stop.zone
    for i, zone, minutes in sorted(gaps, key=lambda gap: (gap[0] != 0, -gap[2])):
        constraints = query.model_copy(update=dict(zone_id=zone, deadline_minutes=minutes,
                                                   destination_zone_id=stops[i].zone))
        data = tools.find_food(constraints, persona_id, str(persona_id), clock.server_now,
                               clock=clock, profile_dietary=profile_dietary)
        if data["results"]:
            return i, data["results"][0]
    return None, None


def build_plan(persona_id: UUID, favorite_artist_ids: list[str], from_zone_id: str, festival_now: datetime,
               budget_bani: int | None, group_size: int, dietary: list[str], *,
               special_diners=(), avoid_allergens=(), profile_dietary=None, clock=None, language="en") -> dict:
    persona = pack.require_persona(persona_id)
    ro = language == "ro"
    at = " la " if ro else " at "
    stops, skipped = _schedule(favorite_artist_ids, from_zone_id, festival_now)
    query = FoodConstraints(zone_id=from_zone_id, group_size=group_size, budget_bani=budget_bani,
                            dietary_all=dietary, special_diners=special_diners, avoid_allergens=avoid_allergens)
    meal_index, meal = _meal(stops, from_zone_id, festival_now, persona_id, clock or contracts.get_festival_now(),
                             query, profile_dietary)
    note, last = _last_departures(ro)
    items, warnings = [], []
    zone, now = from_zone_id, festival_now
    for i, stop in enumerate(stops):
        if i == meal_index:
            zone = meal["zone_id"]
            end = now + timedelta(minutes=meal["time_to_food_minutes"] + meal["deadline"]["eat_minutes"])
            picks = " + ".join((f"{p['quantity']} × " if p["quantity"] > 1 else "") + p["name"]
                               for p in meal["picks"])
            details = [phrasing.money(meal["total_bani"], language)]
            if meal["deadline"]["eat_mode"] == "walk":
                details.append("mănâncă pe drum" if ro else "eat on the way")
            if meal["allergens_unverified"]:
                details.append("Alergeni neverificați — confirmă la stand" if ro else
                               "Allergens unverified — confirm at stand")
            items.append(_item("meal", now, end, picks + at + meal["vendor_name"], zone,
                               meal["vendor_id"], " · ".join(details)))
            now = end
        stage = pack.zone(stop.zone)["name"]
        if zone != stop.zone:
            title = ("Mergi la " if ro else "Walk to ") + stage
            items.append(_item("walk", now, now + _walk(zone, stop.zone), title, stop.zone))
        notes = []
        if stop.start > parse_ts(stop.show["starts_at"]):
            notes.append("Ajungi după începere" if ro else "Joining late")
        if last and stop.end > last:
            warning = "Se termină după ultimul shuttle" if ro else "Ends after the last shuttle"
            notes.append(warning + " (" + phrasing.local_time(last) + ")")
            if "ends_after_last_shuttle" not in warnings:
                warnings.append("ends_after_last_shuttle")
        artist = pack.artist(stop.show["artist_id"])["name"]
        items.append(_item("performance", stop.start, stop.end, artist + at + stage, stop.zone,
                           stop.show["id"], " · ".join(notes) or None))
        now, zone = stop.end, stop.zone
    if note:
        items.append(note)
    items.sort(key=lambda item: parse_ts(item["starts_at"]))
    name = persona["display_name"].split()[0]
    return dict(type="plan", title=("Programul tău · " + name if ro else name + "'s night"),
                estimated_spend_bani=meal["total_bani"] if meal else 0, items=items,
                skipped=skipped, warnings=warnings, actions=[dict(type="save_plan", label="Save to My Plan")])
