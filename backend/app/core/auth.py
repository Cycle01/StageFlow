"""Auth dependencies (MAP.md §5 auth headers). Import these; never reimplement them."""

from __future__ import annotations

import secrets
from uuid import UUID

from fastapi import Header

from app.core import config
from app.core.errors import ApiError

# The three demo personas of §4.4. The pack replaces this set at startup with what the DB holds.
SEED_PERSONA_IDS = {
    "a1111111-1111-4111-8111-111111111111",
    "b2222222-2222-4222-8222-222222222222",
    "c3333333-3333-4333-8333-333333333333",
}


def _known_personas() -> set[str]:
    from app.core.pack import pack

    return pack.persona_ids() or SEED_PERSONA_IDS


def _persona(value: str | None) -> UUID:
    candidate = (value or "").strip().lower()
    if candidate not in _known_personas():
        raise ApiError("invalid_persona", "Unknown persona. Send a valid X-Demo-Persona header.", 401)
    return UUID(candidate)


def _is_organizer(value: str | None) -> bool:
    return bool(value) and secrets.compare_digest(value.strip(), config.ORGANIZER_KEY)


def require_persona(x_demo_persona: str | None = Header(default=None)) -> UUID:
    """Returns the persona UUID or raises ``401 invalid_persona``."""
    return _persona(x_demo_persona)


def require_organizer(x_organizer_key: str | None = Header(default=None)) -> bool:
    """Returns ``True`` or raises ``401 invalid_organizer_key``."""
    if not _is_organizer(x_organizer_key):
        raise ApiError("invalid_organizer_key", "Wrong or missing X-Organizer-Key.", 401)
    return True


def require_persona_or_organizer(
    x_demo_persona: str | None = Header(default=None),
    x_organizer_key: str | None = Header(default=None),
) -> UUID | None:
    """Organizer key wins (returns ``None``); otherwise a valid persona UUID."""
    if _is_organizer(x_organizer_key):
        return None
    if x_organizer_key and not x_demo_persona:
        raise ApiError("invalid_organizer_key", "Wrong or missing X-Organizer-Key.", 401)
    return _persona(x_demo_persona)
