"""Chat and multipart voice endpoints."""
from typing import Literal
from uuid import UUID

from fastapi import APIRouter, Depends, File, Form, UploadFile

from app.ai import audio as clips
from app.ai.orchestrator import answer
from app.ai.schemas import ChatRequest
from app.core import config
from app.core.auth import require_persona
from app.core.errors import ApiError

router = APIRouter(prefix="/ai", tags=["ai"])


@router.post("/chat")
async def ai_chat(request: ChatRequest, persona_id: UUID = Depends(require_persona)) -> dict:
    return await answer(request, persona_id)


@router.post("/voice")
async def ai_voice(
    zone_id: str = Form(..., pattern=r"\S"),
    audio: UploadFile | None = File(None),
    mode: Literal["copilot", "planner"] = Form("copilot"),
    wallet_access: bool = Form(False),
    language_hint: Literal["ro", "en", ""] | None = Form(None),
    persona_id: UUID = Depends(require_persona),
) -> dict:
    if audio is None:
        raise ApiError("audio_invalid", "Missing audio.", 400, field="audio")
    data = await audio.read(config.VOICE_MAX_BYTES + 1)
    clips.validate(data, (audio.content_type or "").split(";")[0].lower())
    req = ChatRequest(message="voice", zone_id=zone_id, mode=mode,
                      wallet_access=wallet_access, language_hint=language_hint or None)
    return await answer(req, persona_id, data)
