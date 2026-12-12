"""Send only the user input and intent instructions to Gemini."""
import json
from pathlib import Path

from google import genai
from google.genai import types

from app.ai.schemas import Intent
from app.core import config

PROMPTS = Path(__file__).with_name("prompts")
SYSTEM = (PROMPTS / "intent_system.md").read_text(encoding="utf-8")
SCHEMA = json.loads((PROMPTS / "intent_schema.json").read_text(encoding="utf-8"))
SCHEMA.pop("$schema", None)


def decode(payload: str, voice: bool) -> Intent:
    intent = Intent.model_validate_json(payload, strict=True)
    if intent.model_fields_set != set(SCHEMA["required"]):
        raise ValueError("Incomplete intent")
    if voice and not (intent.transcript or "").strip():
        raise ValueError("Missing transcript")
    if not voice:
        intent.transcript = None
    return intent


async def generate(model: str, message: str, audio: bytes | None) -> Intent:
    contents = message
    if audio is not None:
        contents = [types.Part.from_bytes(data=audio, mime_type=config.GEMINI_AUDIO_MIME),
                    "Transcribe verbatim in transcript and extract the intent."]
    level = "LOW" if model == config.GEMINI_MODEL_FALLBACK else "MINIMAL"
    options = types.GenerateContentConfig(
        system_instruction=SYSTEM, temperature=0, response_mime_type="application/json",
        response_json_schema=SCHEMA, thinking_config=types.ThinkingConfig(thinking_level=level),
    )
    # Gemini requires a 10s HTTP deadline. The caller cancels at the shorter app budget.
    http = types.HttpOptions(timeout=14_000 if audio is not None else 10_000,
                             retry_options=types.HttpRetryOptions(attempts=1))
    async with genai.Client(api_key=config.GEMINI_API_KEY, http_options=http).aio as client:
        response = await client.models.generate_content(model=model, contents=contents, config=options)
    return decode(response.text or "", audio is not None)
