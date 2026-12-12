"""Read-only lookups. Only the orchestrator records recommendations."""
import re
from math import ceil

from app.ai.intent_rules import normalize
from app.core import contracts
from app.core.db import get_db
from app.core.pack import pack
from app.core.utils import iso, rows
from app.modules.food.service import search_food
from app.modules.locations.service import route, walking_minutes

ALIASES = {
    "zone": {
        "main_stage": ["main stage", "scena principala"], "trap_stage": ["trap stage"],
        "electronic_tent": ["electronic tent", "the tent", "bus", "the bus music spot"],
        "hydration_central": ["hydration", "water", "plaza"],
        "food_west": ["food court west", "food court north", "food court"],
        "food_east": ["food court east"], "first_aid_north": ["first aid", "medical"],
        "main_entrance": ["entrance", "main gate", "main entrance"],
        "shuttle_hub": ["bus station", "shuttle"], "gate_b": ["gate b", "beach entrance", "rideshare"],
    },
    "route": {
        "s1_constanta": ["constanta", "s1"], "s2_mamaia": ["mamaia", "s2"],
        "local_costinesti": ["costinesti", "local bus"],
        "rideshare_gate_b": ["uber", "bolt", "rideshare", "taxi"],
    },
    "vendor": {"street_burger_west": ["burgeri", "street burger", "burger"]},
}


def _tokens(text):
    return re.findall(r"[a-z0-9]+", normalize(text))


def resolve_entity(kind, query):
    if not query:
        return None
    records = {"zone": pack.zones, "artist": pack.artists, "vendor": pack.vendors,
               "route": pack.transport_routes}[kind]
    words = _tokens(query)
    phrase = " " + " ".join(words) + " "
    scores = {}
    for row in records:
        key = row["id"]
        names = [row["name"], key, *ALIASES.get(kind, {}).get(key, [])]
        for name in names:
            tokens = _tokens(name)
            if not tokens:
                continue
            exact = " " + " ".join(tokens) + " " in phrase
            overlap = len(set(tokens) & set(words)) / max(len(set(words)), len(set(tokens)), 1)
            score = (int(exact), len(tokens) if exact else overlap)
            if exact or overlap >= 0.6:
                scores[key] = max(score, scores.get(key, (0, 0)))
    winners = [key for key, score in scores.items() if score == max(scores.values())]
    return winners[0] if len(winners) == 1 else None


def find_food(constraints, persona_id, actor_key, now, *, profile_dietary=None, clock=None):
    clock = clock or contracts.get_festival_now()
    return search_food(constraints.for_ai(), persona_id, profile_dietary=profile_dietary,
                       clock=clock.model_copy(update={"server_now": now}), actor_key=actor_key)


def get_route(from_zone_id, to_zone_id):
    minutes, path = route(from_zone_id, to_zone_id)
    fields = dict(from_zone_id=from_zone_id, to_zone_id=to_zone_id, path_zone_ids=path)
    return dict(fields, type="route", to_name=pack.zone(to_zone_id)["name"], walking_minutes=minutes,
                actions=[dict(fields, type="show_path", label="Show Walking Path")])


def get_nearest_poi(category, from_zone_id):
    poi = min((p for p in pack.pois if p["category"] == category),
              key=lambda p: walking_minutes(from_zone_id, p["zone_id"]), default=None)
    if not poi:
        return None
    path = get_route(from_zone_id, poi["zone_id"])
    return dict(type="poi", poi_id=poi["id"], name=poi["name"], category=category, zone_id=poi["zone_id"],
                walking_minutes=path["walking_minutes"], path_zone_ids=path["path_zone_ids"], actions=path["actions"])


def get_safety_guidance(topic, from_zone_id, language):
    guide = next(g for g in pack.safety_guidance if g["topic"] == (topic or "general"))
    aid = get_nearest_poi("first_aid", from_zone_id)
    disclaimer = ("Informații generale, nu sfaturi medicale. StageFlow nu contactează serviciile de urgență pentru tine."
                  if language == "ro" else
                  "General guidance, not medical advice. StageFlow does not contact emergency services for you.")
    return dict(type="safety", guidance_id=guide["id"], title=guide["title_" + language],
                body=guide["body_" + language], source=guide["source"], disclaimer=disclaimer,
                nearest_first_aid={k: aid[k] for k in ("poi_id", "name", "walking_minutes", "path_zone_ids")},
                actions=[dict(type="call_112", label="Call 112"),
                         dict(type="open_emergency", label="Emergency Guidance")])


def get_wallet_remaining(persona_id):
    initial = pack.require_persona(persona_id)["initial_budget_bani"]
    expenses = rows(get_db().table("wallet_expenses").select("amount_bani").eq("persona_id", str(persona_id)).execute())
    spent = sum(row["amount_bani"] for row in expenses)
    return dict(type="wallet_summary", initial_budget_bani=initial, spent_bani=spent,
                remaining_bani=initial - spent, actions=[dict(type="open_wallet", label="Open Wallet")])


def get_queue_status(vendor_id, from_zone_id):
    vendor = pack.require_vendor(vendor_id)
    queue = contracts.get_effective_queues()[vendor_id]
    load = contracts.services.routed_load.get_routed_load()[vendor_id]
    return dict(queue.model_dump(mode="json"), type="queue_status", vendor_name=vendor["name"],
                queue_minutes_projected=load.queue_minutes_projected, load_level=load.load_level,
                walking_minutes=walking_minutes(from_zone_id, vendor["zone_id"]),
                actions=[dict(type="report_queue", label="Report Queue", vendor_id=vendor_id),
                         dict(type="view_on_map", label="View on Map", vendor_id=vendor_id)])


def get_offers_near(from_zone_id, now):
    offers = contracts.get_active_offers()
    load = contracts.services.routed_load.get_routed_load() if offers else {}
    cards = []
    for offer in offers:
        vid = offer.vendor_id
        vendor = pack.require_vendor(vid)
        cards.append(dict(type="offer", offer_id=str(offer.id), vendor_id=vid, vendor_name=vendor["name"],
                          title=offer.title, discount_percent=offer.discount_percent, ends_at=iso(offer.ends_at),
                          ends_in_minutes=max(0, ceil((offer.ends_at - now).total_seconds() / 60)),
                          queue_minutes_projected=load[vid].queue_minutes_projected,
                          walking_minutes=walking_minutes(from_zone_id, vendor["zone_id"]), is_simulated=True,
                          actions=[dict(type="open_menu", label="Open Menu", vendor_id=vid),
                                   dict(type="view_on_map", label="View on Map", vendor_id=vid)]))
    return sorted(cards, key=lambda card: card["walking_minutes"])


def get_latest_news(limit=6):
    """`news` card: organizer news and the curated social feed, newest first (read-only)."""
    from app.modules.news.social import list_social

    items = [dict(id=str(n.id), source="organizer", kind=n.kind, title=n.title, text=n.body, url=None, image_url=None,
                  published_at=iso(n.created_at)) for n in contracts.services.news.get_latest_news(limit)]
    try:
        social = list_social(get_db(), limit)
    except Exception:  # noqa: BLE001 — no DB (tests) or table missing
        social = []
    for post in social:
        title = post.artist_name or (post.caption.split(". ")[0] if post.caption else post.account)
        items.append(dict(id=str(post.id), source=post.source, kind=post.kind, title=title[:120], text=post.caption,
                          url=post.url, image_url=post.image_url, published_at=iso(post.published_at)))
    items.sort(key=lambda item: item["published_at"] or "", reverse=True)
    return dict(type="news", items=items[:limit], actions=[dict(type="open_news", label="Open News")])
