"""Environment + every constant of MAP.md §6.1. Model IDs live only here, in .env and .env.example."""

from __future__ import annotations

import os
from datetime import datetime, timezone
from pathlib import Path

try:
    from dotenv import load_dotenv

    load_dotenv(Path(__file__).resolve().parents[2] / ".env")
except ImportError:  # python-dotenv is in requirements; the host may set env vars directly
    pass


def _env(name: str, default: str = "") -> str:
    return os.environ.get(name, default).strip()


# ---------------------------------------------------------------- environment (§2.10)

APP_ENV = _env("APP_ENV", "demo")
PORT = int(_env("PORT", "8000") or 8000)
CORS_ALLOW_ORIGINS = [o.strip() for o in _env("CORS_ALLOW_ORIGINS", "*").split(",") if o.strip()]
SUPABASE_URL = _env("SUPABASE_URL")
SUPABASE_SERVICE_ROLE_KEY = _env("SUPABASE_SERVICE_ROLE_KEY")
ORGANIZER_KEY = _env("ORGANIZER_KEY", "stageflow-organizer-demo")
GEMINI_API_KEY = _env("GEMINI_API_KEY")
GEMINI_MODEL = _env("GEMINI_MODEL", "gemini-3.5-flash-lite")
GEMINI_MODEL_FALLBACK = _env("GEMINI_MODEL_FALLBACK", "gemini-3.8-flash")
GEMINI_AUDIO_MIME = _env("GEMINI_AUDIO_MIME", "audio/mp4")
VOICE_ENABLED = _env("VOICE_ENABLED", "true").lower() == "true"

PACK_VERSION = "litoral-demo-1"

# ---------------------------------------------------------------- constants (§6.1)

QUEUE_WINDOW_MINUTES = 15
QUEUE_REPORT_COOLDOWN_MINUTES = 10
BUCKET_MINUTES = {"0-5": 3, "5-10": 8, "10-20": 15, "20+": 25}
QUEUE_SHORT_MAX = 5
QUEUE_MODERATE_MAX = 14
SURGE_THRESHOLD_MINUTES = 15
UNKNOWN_QUEUE_ASSUMED_MINUTES = 8
ROUTED_WINDOW_MINUTES = 10
ROUTED_CONVERSION_RATE = 0.5
NEAR_TIE_MINUTES = 2
EAT_SIT_MINUTES = 10
EAT_WALK_MINUTES = 0
MAX_AI_FOOD_CARDS = 2
DEADLINE_MATCH_WINDOW_MINUTES = 5
PLAN_ARRIVE_EARLY_MINUTES = 5
PLAN_MIN_PARTIAL_MINUTES = 30
LLM_TOTAL_BUDGET_SECONDS = float(_env("LLM_TOTAL_BUDGET_SECONDS", "6.0") or 6.0)
VOICE_BUDGET_SECONDS = float(_env("VOICE_BUDGET_SECONDS", "13.0") or 13.0)  # /ai/voice (audio is slower)
LLM_HEDGE_DELAY_SECONDS = 2.0
LIVE_CACHE_TTL_SECONDS = 1.0
DEFAULT_SURGE_MINUTES = 25
DEFAULT_OFFER_PERCENT = 20
DEFAULT_OFFER_DURATION_MINUTES = 30
SIMULATION_GROUPS = 40
DEMO_PIN_FESTIVAL_TIME = datetime(2027, 7, 9, 22, 20, 0, tzinfo=timezone.utc)
VOICE_MAX_BYTES = 2_000_000
VOICE_MAX_SECONDS = 15
LIVE_POLL_MS = 5000
EMERGENCY_NUMBER = "112"
CURRENCY = "RON"


def phone_constants() -> dict:
    """The constants the phone reads from ``bootstrap.constants`` (§5.2)."""
    return {
        "queue_short_max": QUEUE_SHORT_MAX,
        "queue_moderate_max": QUEUE_MODERATE_MAX,
        "surge_threshold_minutes": SURGE_THRESHOLD_MINUTES,
        "near_tie_minutes": NEAR_TIE_MINUTES,
        "eat_sit_minutes": EAT_SIT_MINUTES,
        "eat_walk_minutes": EAT_WALK_MINUTES,
        "unknown_queue_assumed_minutes": UNKNOWN_QUEUE_ASSUMED_MINUTES,
        "queue_report_cooldown_minutes": QUEUE_REPORT_COOLDOWN_MINUTES,
        "bucket_minutes": dict(BUCKET_MINUTES),
        "live_poll_ms": LIVE_POLL_MS,
        "emergency_number": EMERGENCY_NUMBER,
        "currency": CURRENCY,
        "voice_enabled": VOICE_ENABLED,
    }
