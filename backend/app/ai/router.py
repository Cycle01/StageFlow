"""POST /ai/chat, POST /ai/voice: PLACEHOLDER until Darius's AI pipeline lands (MAP.md §5.5, §5.6).

Darius replaces this file. Until then both endpoints answer the contract's 503 envelope; the
mobile app stays on its mocks (ai_chat_demo.json / ai_voice_demo.json).
"""

from __future__ import annotations

from uuid import UUID

from fastapi import APIRouter, Depends

from app.core.auth import require_persona
from app.core.errors import ApiError

router = APIRouter(prefix="/ai", tags=["ai"])


@router.post("/chat")
def ai_chat(_: UUID = Depends(require_persona)) -> dict:
    raise ApiError("upstream_unavailable", "The AI copilot is not deployed yet.", 503)


@router.post("/voice")
def ai_voice(_: UUID = Depends(require_persona)) -> dict:
    raise ApiError("upstream_unavailable", "Voice is not deployed yet.", 503)
