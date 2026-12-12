"""Live state assembly for /live-state, /bootstrap and /health (MAP.md §5.2, §5.3, §5.9)."""

from __future__ import annotations

from datetime import datetime, timezone
from typing import Any

from app.core import config, contracts
from app.core.pack import pack


def iso(dt: datetime | None) -> str | None:
    if dt is None:
        return None
    return dt.astimezone(timezone.utc).isoformat().replace("+00:00", "Z")


def _dump(model: Any) -> dict[str, Any]:
    data = model.model_dump(mode="json")
    for key, value in data.items():
        if isinstance(value, str) and len(value) >= 20 and value[10] == "T" and value.endswith("+00:00"):
            data[key] = value[:-6] + "Z"
    return data


def clock_json(clock: contracts.FestivalClock) -> dict[str, Any]:
    return {"mode": clock.mode, "festival_now": iso(clock.festival_now), "server_now": iso(clock.server_now)}


def build_live_state(state_version: int) -> dict[str, Any]:
    svc = contracts.services
    clock = svc.clock.get_festival_now()
    queues = svc.queues.get_effective_queues()
    load = svc.routed_load.get_routed_load()
    vendors = []
    for vendor in pack.vendors:  # exactly one entry per vendor, seed order
        vid = vendor["id"]
        queue = queues[vid]
        routed = load.get(vid)
        vendors.append(
            {
                "vendor_id": vid,
                "estimated_minutes": queue.estimated_minutes,
                "level": queue.level,
                "source": queue.source,
                "sample_size": queue.sample_size,
                "confidence": queue.confidence,
                "updated_at": iso(queue.updated_at),
                "routed_people_10min": routed.routed_people_10min if routed else 0,
                "queue_minutes_projected": routed.queue_minutes_projected if routed else queue.estimated_minutes,
                "load_level": routed.load_level if routed else "low",
            }
        )
    return {
        "is_demo": True,
        "state_version": state_version,
        "clock": clock_json(clock),
        "vendors": vendors,
        "offers": [_dump(o) for o in svc.offers.get_active_offers()],
        "news": [_dump(n) for n in svc.news.get_latest_news(5)],
    }


def get_live_state() -> dict[str, Any]:
    cache = contracts.services.live_cache
    return cache.get(build_live_state)


def build_bootstrap(persona_id: Any) -> dict[str, Any]:
    live = get_live_state()
    body = {"is_demo": True, "pack_version": config.PACK_VERSION, "generated_at": iso(datetime.now(timezone.utc))}
    static = pack.to_bootstrap()
    body["festival"] = static.pop("festival")
    body["persona_id"] = str(persona_id)
    static.pop("pack_version")
    body.update(static)
    body["news"] = live["news"]
    body["live"] = live
    return body


def build_health() -> dict[str, Any]:
    svc = contracts.services
    db_status = "ok"
    try:
        clock = svc.clock.get_festival_now()
    except Exception:  # noqa: BLE001 - health must answer even when the DB is down
        db_status = "unavailable"
        now = datetime.now(timezone.utc)
        clock = contracts.FestivalClock(mode="live", festival_now=now, server_now=now)
    return {
        "is_demo": True,
        "status": "ok",
        "server_now": iso(clock.server_now),
        "clock_mode": clock.mode,
        "festival_now": iso(clock.festival_now),
        "pack_version": config.PACK_VERSION,
        "db": db_status if pack.source != "fixture" else "fixture_fallback",
        "llm_configured": bool(config.GEMINI_API_KEY),
        "voice_enabled": config.VOICE_ENABLED,
        "state_version": svc.live_cache.state_version,
    }
