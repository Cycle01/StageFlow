"""Gemini smoke test: gates G3 (text intent) and G4 (audio) of MAP.md §8.

    npm run smoke:gemini                       # G3: both chip texts x both model IDs
    npm run smoke:gemini -- path/to/clip.m4a   # + G4: transcribe the phone clip with each MIME label

Prints one line per attempt with latency. Exit code 0 when at least one model passes G3.
Record the winners in backend/.env (GEMINI_MODEL / GEMINI_MODEL_FALLBACK / GEMINI_AUDIO_MIME).
"""

from __future__ import annotations

import json
import os
import sys
import time
from pathlib import Path

BACKEND = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(BACKEND))

from app.core import config  # noqa: E402  (loads backend/.env)

try:
    from google import genai
    from google.genai import types
except ImportError:
    sys.exit("google-genai is not installed: pip install -r backend/requirements.txt")

CHIPS = [
    "Am 12 lei, ce pot mânca?",
    "Suntem 4, un vegan, avem 60 lei și 25 minute până la concert, unde mâncăm?",
]
INTENT_KEYS = [
    "language", "intent", "transcript", "group_size", "budget_lei", "budget_scope", "dietary_all", "special_diners",
    "avoid_allergens", "meal_type", "deadline_minutes", "destination_hint", "artist_query", "zone_query",
    "vendor_query", "poi_category", "transport_query", "safety_topic",
]
FALLBACK_SYSTEM = (
    "You convert a festival-goer's message into ONE JSON intent object with exactly these keys: "
    + ", ".join(INTENT_KEYS)
    + ". intent is one of food_search, queue_status, route, poi, lineup_now, lineup_artist, transport, offers, "
    "plan_night, wallet_status, emergency, smalltalk, unknown. budget_lei is the number as said. "
    "special_diners is a list of {dietary: [...], count: n}. Unknown values are null, lists are []. JSON only."
)


def system_prompt() -> str:
    path = BACKEND / "app" / "ai" / "prompts" / "intent_system.md"
    return path.read_text(encoding="utf-8") if path.exists() else FALLBACK_SYSTEM


def check_intent(text: str) -> tuple[bool, str]:
    try:
        data = json.loads(text)
    except ValueError:
        return False, "invalid JSON"
    missing = [k for k in INTENT_KEYS if k not in data]
    if missing:
        return False, f"missing keys {missing}"
    return True, f"intent={data['intent']} budget_lei={data['budget_lei']} group={data['group_size']}"


def main() -> int:
    if not config.GEMINI_API_KEY:
        print("GEMINI_API_KEY is empty")
        return 1
    client = genai.Client(api_key=config.GEMINI_API_KEY)
    cfg = types.GenerateContentConfig(
        system_instruction=system_prompt(),
        temperature=0,
        response_mime_type="application/json",
    )
    models = [config.GEMINI_MODEL, config.GEMINI_MODEL_FALLBACK]
    text_ok: dict[str, bool] = {}
    print("G3 text intent")
    for model in models:
        text_ok[model] = True
        for chip in CHIPS:
            start = time.perf_counter()
            try:
                resp = client.models.generate_content(model=model, contents=chip, config=cfg)
                ok, info = check_intent(resp.text or "")
            except Exception as exc:  # noqa: BLE001 - print every failure, keep going
                ok, info = False, f"{type(exc).__name__}: {str(exc)[:160]}"
            ms = (time.perf_counter() - start) * 1000
            text_ok[model] &= ok
            print(f"  {'PASS' if ok else 'FAIL'}  {model:28s} {ms:7.0f} ms  {info}")

    clip = Path(sys.argv[1]) if len(sys.argv) > 1 else None
    if clip:
        print(f"G4 audio ({clip.name}, {clip.stat().st_size} bytes)")
        audio = clip.read_bytes()
        for model in models:
            for mime in ("audio/mp4", "audio/m4a", "audio/aac"):
                start = time.perf_counter()
                try:
                    part = types.Part.from_bytes(data=audio, mime_type=mime)
                    resp = client.models.generate_content(
                        model=model,
                        contents=[part, "Transcribe this clip, then fill the intent. Put the verbatim words in transcript."],
                        config=cfg,
                    )
                    data = json.loads(resp.text or "{}")
                    ok, info = bool(data.get("transcript")), f"transcript={data.get('transcript')!r}"
                except Exception as exc:  # noqa: BLE001
                    ok, info = False, f"{type(exc).__name__}: {str(exc)[:160]}"
                ms = (time.perf_counter() - start) * 1000
                print(f"  {'PASS' if ok else 'FAIL'}  {model:28s} {mime:10s} {ms:7.0f} ms  {info}")
    else:
        print("G4 skipped: pass the phone clip path to test audio")

    passing = [m for m, ok in text_ok.items() if ok]
    print("\nG3 result:", "PASS with " + ", ".join(passing) if passing else "FAIL (demo runs on chips + rules parser)")
    return 0 if passing else 1


if __name__ == "__main__":
    os.environ.setdefault("PYTHONIOENCODING", "utf-8")
    raise SystemExit(main())
