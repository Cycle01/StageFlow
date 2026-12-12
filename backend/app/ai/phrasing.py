"""Bilingual replies rendered from verified cards and the supplied templates."""
import json
from datetime import timedelta, timezone
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

from app.core.pack import PROMPTS_DIR, pack
from app.core.utils import parse_ts

TEXT = {lang: json.loads((PROMPTS_DIR / f"phrasing_{lang}.json").read_text(encoding="utf-8"))
        for lang in ("ro", "en")}
try:
    LOCAL = ZoneInfo("Europe/Bucharest")
except ZoneInfoNotFoundError:
    # The demo festival takes place in July, during EEST. Windows may lack tzdata.
    LOCAL = timezone(timedelta(hours=3))


def local_time(value):
    return parse_ts(value).astimezone(LOCAL).strftime("%H:%M")


def money(bani, lang):
    amount = f"{abs(bani) // 100}"
    if bani % 100:
        amount += ("," if lang == "ro" else ".") + f"{abs(bani) % 100:02d}"
    return ("-" if bani < 0 else "") + amount + (" lei" if lang == "ro" else " RON")


def food(lang, data):
    t = TEXT[lang]
    query = data["query"]
    if not data["results"]:
        if not data["near_misses"]:
            return ("Nicio opțiune verificată nu se potrivește cerințelor tale." if lang == "ro"
                    else "No verified option matches your requirements.")
        near = data["near_misses"][0]
        if near["near_miss"]["relaxed"] == "budget":
            return t["food.none.budget"].format(budget=money(query["budget_bani"], lang),
                                                vendor=near["vendor_name"], total=money(near["total_bani"], lang))
        return t["food.none.deadline"].format(deadline=query["deadline_minutes"], vendor=near["vendor_name"],
                                              total=near["deadline"]["total_minutes"])
    best = data["results"][0]
    group = query["group_size"] > 1
    picks = (" și " if lang == "ro" else " and ").join(
        (f"{p['quantity']} × " if group else "") + p["name"] for p in best["picks"])
    offer = best["offer"]
    suffix = t["food.offer_suffix"].format(percent=offer["discount_percent"]) if offer else ""
    budget = best["budget_bani"]
    key = "group" if group else "solo_budget" if budget is not None else "solo"
    lines = [t["food.best." + key].format(picks=picks, total=money(best["total_bani"], lang),
                                         offer_suffix=suffix, budget=money(budget or 0, lang),
                                         vendor=best["vendor_name"])]
    deadline = best["deadline"]
    queue = best["queue_minutes_projected"]
    time = best["time_to_food_minutes"]
    if deadline:
        lines.append(t["food.time." + deadline["eat_mode"]].format(
            ttf=time, destination=pack.zone(deadline["destination_zone_id"])["name"], slack=deadline["slack_minutes"]))
    else:
        lines.append(t["food.time.no_deadline"].format(queue=queue, ttf=time))
    if "surging_only_option" in best["warnings"]:
        lines.append(t["food.note.surging_only"].format(queue=queue))
    elif data["skipped_surging"]:
        skipped = data["skipped_surging"][0]
        lines.append(t["food.note.skipped_surge"].format(vendor=skipped["vendor_name"],
                                                         queue=skipped["queue_minutes_projected"]))
    elif best["allergens_unverified"]:
        lines.append(t["food.note.allergens"].replace(". ", " — ", 1))
    return " ".join(lines)


def render(lang, kind, cards):
    t = TEXT[lang]
    ro = lang == "ro"
    if kind == "offers":
        lines = [t["offers.line"].format(percent=c["discount_percent"], vendor=c["vendor_name"],
                                         queue=c["queue_minutes_projected"], walk=c["walking_minutes"]) for c in cards]
        return t["offers.active"].format(lines=", ".join(lines)) if lines else t["offers.none"]
    if kind == "smalltalk":
        return t["smalltalk.hello"]
    if kind == "news":
        items = cards[0]["items"] if cards else []
        return t["news.latest"].format(headline=items[0]["title"].rstrip(". ")) if items else t["news.none"]
    if kind == "plan_night":
        if not cards:
            return "La ce artist te referi?" if ro else "Which artist do you mean?"
        plan = cards[0]
        stops = [item for item in plan["items"] if item["kind"] in {"meal", "performance"}]
        if not stops:
            return ("Nu mai sunt concerte preferate la care poți ajunge." if ro
                    else "No favorite performances are still reachable.")
        reply = t["plan.ready"].format(count=len(stops), first=stops[0]["title"])
        for conflict in plan["skipped"]:
            kept = next((s for s in stops if s["ref_id"] == conflict["conflicts_with_performance_id"]), None)
            if kept:
                reply += " " + t["plan.conflict"].format(skipped=conflict["artist_name"],
                                                         kept=kept["title"].split(" la " if ro else " at ")[0])
                break
        return reply
    if not cards:
        if kind in {"route", "queue_status", "lineup_artist", "transport", "food_search"}:
            return ("Poți preciza numele locului sau al artistului?" if ro
                    else "Which place or artist do you mean?")
        return t["fallback.unknown"]
    card = cards[0]
    if kind == "route":
        return t["route.walk"].format(destination=card["to_name"], minutes=card["walking_minutes"])
    if kind == "poi":
        return t["poi.nearest"].format(name=card["name"], minutes=card["walking_minutes"])
    if kind == "emergency":
        aid = card["nearest_first_aid"]
        return t["emergency.pinned"].format(name=aid["name"], minutes=aid["walking_minutes"])
    if kind == "wallet_status":
        return t["wallet.status"].format(initial=money(card["initial_budget_bani"], lang),
                                         remaining=money(card["remaining_bani"], lang))
    if kind == "queue_status":
        label = t["queue.source." + card["source"]].format(sample=card["sample_size"])
        if card["estimated_minutes"] is None:
            return card["vendor_name"] + " — " + label + "."
        return t["queue.status"].format(vendor=card["vendor_name"], queue=card["estimated_minutes"], source_label=label)
    if kind == "lineup_now":
        lines = [t["lineup.now_line"].format(artist=s["current"]["artist_name"], stage=s["stage_name"])
                 for s in card["stages"] if s["current"]]
        if not lines:
            return "Nu cântă nimeni acum." if ro else "No acts are on stage right now."
        return t["lineup.now"].format(lines=", ".join(lines))
    if kind == "lineup_artist":
        status = {"upcoming": "next", "live": "live", "finished": "done"}[card["status"]]
        return t["lineup.artist_" + status].format(
            artist=card["artist_name"], stage=card["stage_name"], minutes=card["starts_in_minutes"],
            time=local_time(card["ends_at" if status == "live" else "starts_at"]), walk=card["walking_minutes"])
    if kind == "transport":
        if card.get("type") == "bus_line":
            from app.ai import bus_program
            return bus_program.reply(cards, lang)
        if card["kind"] == "rideshare":
            return t["transport.rideshare"].format(walk=card["walking_minutes"])
        deps = card["departures"]
        if not deps:
            return "Nu mai sunt plecări programate." if ro else "No more scheduled departures."
        times = [local_time(d["departs_at"]) for d in deps]
        result = t["transport.next"].format(route=card["route_name"], times=", ".join(times),
                                            fare=money(card["fare_bani"], lang), walk=card["walking_minutes"])
        if deps[-1]["is_last_of_night"]:
            result += " " + t["transport.last_warning"].format(time=times[-1])
        return result
    return t["fallback.unknown"]
