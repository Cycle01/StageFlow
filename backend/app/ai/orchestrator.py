"""Intent routing and response assembly. Synchronous services run off the event loop."""
import asyncio
import logging
import re
from decimal import Decimal, ROUND_HALF_UP
from time import perf_counter
from uuid import UUID, uuid4

from starlette.concurrency import run_in_threadpool

from app.ai import intent_rules, llm, phrasing, tools
from app.ai.schemas import ChatRequest, Intent
from app.core import config, contracts
from app.core.errors import ApiError
from app.core.pack import pack
from app.core.utils import iso
from app.modules.food.schemas import FoodConstraints
from app.modules.lineup.service import get_artist_status, get_now_playing, resolve_deadline
from app.modules.transport.service import get_next_departures

log = logging.getLogger(__name__)


async def race_models(message, audio):
    """Hedge after two seconds, or immediately when the primary fails."""
    if not config.GEMINI_API_KEY:
        return None, "none", "llm_error"
    start = asyncio.get_running_loop().time()
    deadline = start + config.LLM_TOTAL_BUDGET_SECONDS
    pending = {}
    fallback = config.GEMINI_MODEL_FALLBACK
    reason = "llm_error"

    def launch(role, model):
        pending[asyncio.create_task(llm.generate(model, message, audio))] = role

    if config.GEMINI_MODEL:
        launch("primary", config.GEMINI_MODEL)
    try:
        while pending or fallback:
            now = asyncio.get_running_loop().time()
            if now >= deadline:
                return None, "none", "llm_timeout"
            hedge = start + config.LLM_HEDGE_DELAY_SECONDS
            if fallback and (not pending or now >= hedge):
                launch("fallback", fallback)
                fallback = None
            until = min(deadline, hedge) if fallback else deadline
            done, _ = await asyncio.wait(pending, timeout=until - now, return_when=asyncio.FIRST_COMPLETED)
            for task in done:
                role = pending.pop(task)
                try:
                    return task.result(), role, None
                except ValueError:
                    reason = "llm_invalid_json"
                except TimeoutError:
                    reason = "llm_timeout"
                except Exception as exc:
                    log.warning("Intent %s failed (%s)", role, type(exc).__name__)
                    reason = "llm_error"
        return None, "none", reason
    finally:
        for task in pending:
            task.cancel()
        await asyncio.gather(*pending, return_exceptions=True)


async def understand(req, audio):
    hint = req.language_hint or "en"
    rules = intent_rules.parse(req.message, req.language_hint)
    if req.demo_prompt_id:
        chip = pack.demo_prompt(req.demo_prompt_id)
        if not chip:
            raise ApiError("not_found", "Unknown demo prompt.", 404, field="demo_prompt_id")
        if (req.mode != "emergency" and rules.intent != "emergency") or chip["mode"] == "emergency":
            return Intent.model_validate(chip["intent"]), "chip", "none", None
    if req.mode == "emergency" or rules.intent == "emergency":
        rules.intent = "emergency"
        return rules, "rules", "none", "emergency_mode"
    parsed, role, reason = await race_models(req.message, audio)
    if parsed:
        # Keep explicit allergen exclusions even if the model missed one.
        local = intent_rules.parse(parsed.transcript) if audio else rules
        if local.intent == "emergency":
            local.transcript = parsed.transcript
            return local, "rules", "none", "emergency_mode"
        parsed.avoid_allergens = list(dict.fromkeys(parsed.avoid_allergens + local.avoid_allergens))
        return parsed, "llm", role, None
    if audio:
        return Intent(language=hint, intent="unknown"), "rules", "none", "stt_failed"
    return rules, "rules", "none", reason


def food_answer(req, intent, persona_id, profile, clock):
    group = intent.group_size or 1
    artist = tools.resolve_entity("artist", intent.artist_query)
    zone = tools.resolve_entity("zone", intent.zone_query)
    if (intent.artist_query and not artist) or (intent.zone_query and not zone):
        return None
    text = intent.transcript or req.message
    if not artist and not zone:
        artist = tools.resolve_entity("artist", text)
        if intent.deadline_minutes and not artist:
            zone = tools.resolve_entity("zone", text)
    target = resolve_deadline(intent.deadline_minutes, artist, profile["favorite_artist_ids"],
                              req.zone_id, clock.festival_now, zone)
    if target is None:
        return None
    deadline, destination, why = target
    budget = source = None
    if intent.budget_lei is not None:
        budget = int((Decimal(str(intent.budget_lei)) * 100).to_integral_value(rounding=ROUND_HALF_UP))
        if intent.budget_scope == "per_person":
            budget *= group
        source = "message"
    elif req.wallet_access:
        budget = max(0, tools.get_wallet_remaining(persona_id)["remaining_bani"])
        source = "wallet"
    query = FoodConstraints(
        zone_id=req.zone_id, group_size=group, dietary_all=intent.dietary_all,
        special_diners=intent.special_diners, avoid_allergens=intent.avoid_allergens,
        budget_bani=budget, meal_type=intent.meal_type or "meal", deadline_minutes=deadline,
        destination_zone_id=destination,
    )
    data = tools.find_food(query, persona_id, str(persona_id), clock.server_now,
                           profile_dietary=profile["dietary"], clock=clock)
    constraints = query.model_dump(exclude={"record", "limit", "sort", "short_queue_only", "offers_only"})
    constraints.update(budget_source=source, destination_reason=why)
    return dict(results=data["results"], skipped_surging=data["skipped_surging"],
                constraints=constraints, reply=phrasing.food(intent.language, data))


def lookup(req, intent, persona_id, profile, clock):
    kind, origin = intent.intent, req.zone_id
    text = intent_rules.normalize(intent.transcript or req.message)
    if kind == "emergency":
        return [tools.get_safety_guidance(intent.safety_topic, origin, intent.language)]
    if kind == "lineup_now":
        return [dict(type="now_playing", stages=get_now_playing(clock.festival_now), actions=[])]
    if kind == "transport":
        query = intent.transport_query or text
        rid = tools.resolve_entity("route", query)
        if not rid and intent.transport_query and intent_rules.normalize(query) not in {"shuttle", "bus", "autobuz"}:
            return []
        last = bool(re.search(r"\b(last|ultimul|ultima)\b", text))
        cards = get_next_departures(rid, origin, clock.festival_now, last=last)
        if not rid:
            cards = [c for c in cards if c["kind"] != "rideshare" and c["departures"]]
        return cards
    if kind == "offers":
        return tools.get_offers_near(origin, clock.server_now)
    if kind == "wallet_status":
        return [tools.get_wallet_remaining(persona_id)]
    if kind == "poi":
        poi = tools.get_nearest_poi(intent.poi_category, origin)
        return [poi] if poi else []
    if kind == "lineup_artist":
        artist = tools.resolve_entity("artist", intent.artist_query or text)
        card = get_artist_status(artist, origin, clock.festival_now, profile["favorite_artist_ids"])
        return [card] if card else []
    if kind in {"route", "queue_status"}:
        vid = tools.resolve_entity("vendor", intent.vendor_query or text)
        if kind == "queue_status":
            return [tools.get_queue_status(vid, origin)] if vid else []
        zone = tools.resolve_entity("zone", intent.zone_query or text)
        if not zone and vid:
            zone = pack.vendor(vid)["zone_id"]
        return [tools.get_route(origin, zone)] if zone else []
    return []


def assemble(req, intent, persona_id, meta, voice):
    profile = pack.require_persona(persona_id)
    if req.profile:
        profile = {**profile, **req.profile.model_dump(exclude_none=True)}
    clock = contracts.get_festival_now()
    result = dict(is_demo=True, request_id=str(uuid4()), mode=req.mode, language=intent.language,
                  intent=intent.intent, transcript=intent.transcript, actions=[], meta=meta,
                  festival_now=iso(clock.festival_now), generated_at=iso(clock.server_now),
                  constraints=None, skipped_surging=[], results=[])
    if meta["fallback_reason"] == "stt_failed":
        result["reply"] = phrasing.TEXT[intent.language]["fallback.stt_failed"]
        return result
    if intent.intent == "food_search":
        answer = food_answer(req, intent, persona_id, profile, clock)
        if answer:
            result.update(answer)
            if result["results"]:
                contracts.services.routed_load.record_recommendation(
                    result["results"][0]["vendor_id"], intent.group_size or 1, str(persona_id),
                    persona_id, "ai_voice" if voice else "ai_chat")
                contracts.services.live_cache.invalidate()
                meta["recommendation_recorded"] = True
            return result
    cards = lookup(req, intent, persona_id, profile, clock)
    result.update(results=cards, reply=phrasing.render(intent.language, intent.intent, cards))
    return result


async def answer(req: ChatRequest, persona_id: UUID, audio: bytes | None = None):
    start = perf_counter()
    if not pack.zone(req.zone_id):
        raise ApiError("not_found", "Unknown zone.", 404, field="zone_id")
    intent, source, role, reason = await understand(req, audio)
    meta = dict(llm_used=source == "llm", llm_model_role=role, intent_source=source,
                fallback_reason=reason, recommendation_recorded=False)
    response = await run_in_threadpool(assemble, req, intent, persona_id, meta, audio is not None)
    meta["latency_ms"] = round((perf_counter() - start) * 1000)
    return response
