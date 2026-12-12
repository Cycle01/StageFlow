"""Official festival bus program (shared/fixtures/bus_program.json) for the AI.

Answers "when is the next bus to Neptun?", "how do I get from Otopeni?", "last bus back?" with the real lines:
where each one leaves from, its next departures in festival local time, and a walking route on the festival map
to the bus station (every festival bus arrives at and leaves from it).
"""
import json
import re
from datetime import datetime, timedelta, timezone
from functools import lru_cache
from pathlib import Path

from app.ai.intent_rules import normalize
from app.modules.locations.service import walking_minutes

PROGRAM_PATH = Path(__file__).resolve().parents[3] / "shared" / "fixtures" / "bus_program.json"
GENERIC = r"bus|buses|autobuz|autobuze|autobuzul|shuttle|navet[ae]|transport|microbuz"
RETURN = r"back|return|home|hotel|leave|leaving|inapoi|intoarcere|acasa|cazare|plec|last|ultimul|ultima"


@lru_cache(maxsize=1)
def program() -> dict:
    return json.loads(PROGRAM_PATH.read_text(encoding="utf-8"))


def _last_sunday(year: int, month: int) -> datetime:
    day = datetime(year, month + 1, 1, tzinfo=timezone.utc) - timedelta(days=1) if month < 12 else datetime(year, 12, 31, tzinfo=timezone.utc)
    return day - timedelta(days=(day.weekday() + 1) % 7)


def romania_time(moment: datetime) -> datetime:
    """Europe/Bucharest without a tz database (slim containers and Windows have none): EET (UTC+2), and EEST
    (UTC+3) from the last Sunday of March to the last Sunday of October at 01:00 UTC, as the EU rules say."""
    utc = moment.astimezone(timezone.utc)
    start = _last_sunday(utc.year, 3).replace(hour=1)
    end = _last_sunday(utc.year, 10).replace(hour=1)
    return utc.astimezone(timezone(timedelta(hours=3 if start <= utc < end else 2)))


def _has(text: str, phrase: str) -> bool:
    return re.search(r"\b" + re.escape(phrase) + r"\b", text) is not None


def matched_stop(text: str) -> dict | None:
    """The coastal stop named in the question (longest keyword wins, so "eforie sud" beats "eforie")."""
    best = None
    for stop in program()["stops"]:
        for key in stop["keywords"]:
            if _has(text, key) and (best is None or len(key) > best[0]):
                best = (len(key), stop)
    return best[1] if best else None


def mentions_bus(message: str) -> bool:
    text = normalize(message)
    if re.search(r"\b(?:" + GENERIC + r")\b", text):
        return True
    return any(_has(text, k) for line in program()["lines"] for k in line["keywords"]
               if k not in {"home", "hotel", "back", "return", "acasa", "cazare", "inapoi"}) or matched_stop(text) is not None


def relevant_lines(message: str) -> list[dict]:
    text = normalize(message)
    lines = program()["lines"]
    by_id = {line["id"]: line for line in lines}
    picked: list[dict] = []
    wants_return = re.search(r"\b(?:" + RETURN + r")\b", text) is not None
    for line in lines:
        if line["direction"] == "to_festival" and any(_has(text, k) for k in line["keywords"]):
            picked.append(line)
    stop = matched_stop(text)
    # A coastal stop or "back/home/last bus" means the night return line from the festival.
    if wants_return or (stop and not picked):
        picked.insert(0, by_id["coast_return"])
    elif stop and by_id["coast_return"] not in picked:
        picked.append(by_id["coast_return"])
    if not picked:
        picked = [by_id["coast_return"], by_id["constanta_in"], by_id["mangalia_in"], by_id["otopeni_in"]]
    return picked


def next_times(times: list[str], now_local: datetime, limit: int = 3) -> list[tuple[datetime, str]]:
    """The next `limit` departures as (local datetime, "HH:MM"): the rest of today's, or tomorrow's when today's
    are over (never a mix, so the list never jumps from 03:00 back to 00:00)."""
    for day in (0, 1):
        base = now_local.replace(hour=0, minute=0, second=0, microsecond=0) + timedelta(days=day)
        out = []
        for value in times:
            h, m = map(int, value.split(":"))
            at = base + timedelta(hours=h, minutes=m)
            if at >= now_local:
                out.append((at, value))
        if out:
            return sorted(out)[:limit]
    return []


def running_on_demand(line: dict, now_local: datetime) -> bool:
    """The return line keeps running "as often as needed" between its last fixed time and 06:00."""
    if line["direction"] != "from_festival" or not line.get("after"):
        return False
    last_h, last_m = map(int, line["times"][-1].split(":"))
    minutes = now_local.hour * 60 + now_local.minute
    return last_h * 60 + last_m < minutes < 6 * 60


def cards(message: str, origin_zone_id: str, festival_now: datetime, language: str = "en") -> list[dict]:
    data = program()
    ro = language == "ro"
    now_local = romania_time(festival_now)
    station = data["station"]
    walk = walking_minutes(origin_zone_id, station["zone_id"])
    stop = matched_stop(normalize(message))
    result = []
    for line in relevant_lines(message):
        on_demand = running_on_demand(line, now_local)
        upcoming = [] if on_demand else next_times(line["times"], now_local)
        first = upcoming[0][0] if upcoming else None
        leaving = line["direction"] == "from_festival"
        result.append(dict(
            type="bus_line", line_id=line["id"], direction=line["direction"],
            name=line["name_ro" if ro else "name"], from_name=line["from_ro" if ro else "from"],
            summary=line["summary_ro" if ro else "summary"], after=line.get("after_ro" if ro else "after"),
            next_departures=[value for _, value in upcoming], on_demand_now=on_demand,
            next_is_tomorrow=bool(first and first.date() != now_local.date()),
            departs_in_minutes=int((first - now_local).total_seconds() // 60) if first else None,
            stop_name=stop["name"] if stop and leaving else None,
            station_zone_id=station["zone_id"], station_name=station["name_ro" if ro else "name"],
            walking_minutes=walk,
            catchable=on_demand or bool(first and leaving and (first - now_local).total_seconds() / 60 >= walk),
            source_url=data["source_url"],
            actions=[dict(type="show_path", to_zone_id=station["zone_id"], from_zone_id=origin_zone_id,
                          label="Drum până la stația de autobuz" if ro else "Directions to the bus station")],
        ))
    return result


def _stop_label(name: str) -> str:
    """"Neptun 1 · Mediteraneo station" → "Neptun 1 (Mediteraneo station)"."""
    town, _, where = name.partition(" · ")
    return f"{town} ({where})" if where else town


def reply(cards_: list[dict], language: str) -> str:
    ro = language == "ro"
    if not cards_:
        return ""
    card = cards_[0]
    deps = card["next_departures"]
    when = ""
    if deps:
        minutes = card["departs_in_minutes"]
        tonight = card["next_is_tomorrow"] and int(deps[0][:2]) < 6
        if card["next_is_tomorrow"] and not tonight:
            when = (f"Următorul pleacă mâine la {deps[0]}" if ro else f"The next one leaves tomorrow at {deps[0]}")
        elif tonight:
            when = (f"Primul pleacă la noapte, la {deps[0]}" if ro else f"The first one leaves tonight at {deps[0]}")
        elif minutes is not None and minutes < 2:
            when = (f"Unul pleacă chiar acum ({deps[0]})" if ro else f"One is leaving right now ({deps[0]})")
        elif minutes is not None and minutes < 90:
            when = (f"Următorul pleacă la {deps[0]} (în {minutes} min)" if ro else f"The next one leaves at {deps[0]} (in {minutes} min)")
        else:
            when = (f"Următorul pleacă la {deps[0]}" if ro else f"The next one leaves at {deps[0]}")
        if len(deps) > 1:
            when += (", apoi " if ro else ", then ") + ", ".join(deps[1:])
        if card.get("after") and card["direction"] == "from_festival":
            when += f", {card['after']}"
        when += "."
    elif card.get("on_demand_now"):
        when = ("Acum pleacă cât de des e nevoie, până la 06:00." if ro else "They are running as often as needed right now, until 06:00.")
    if card["direction"] == "from_festival":
        place = _stop_label(card["stop_name"]) if card["stop_name"] else ""
        stop = (f" spre {place}" if ro else f" to {place}") if place else ""
        head = (f"Autobuzele de întoarcere{stop} pleacă de la {card['station_name']}, la {card['walking_minutes']} min de mers de aici."
                if ro else f"Return buses{stop} leave from the {card['station_name'].lower()}, {card['walking_minutes']} min walk from you.")
        tail = (" Ți-am pregătit traseul pe hartă." if ro else " I can route you there on the map.")
        return f"{head} {when}{tail}".strip()
    head = (f"{card['name']}: {card['summary']}. Ajunge la {card['station_name']}."
            if ro else f"{card['name']}: {card['summary']}. It arrives at the {card['station_name'].lower()}.")
    extra = ""
    if len(cards_) > 1:
        others = ", ".join(c["name"] for c in cards_[1:3])
        extra = (f" Alte linii: {others}." if ro else f" Also: {others}.")
    return f"{head} {when}{extra}".strip()
