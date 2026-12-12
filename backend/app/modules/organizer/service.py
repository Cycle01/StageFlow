"""OfferService (OfferReadService) plus the organizer actions: surge, flash offer, broadcast, reset.

MAP.md §5.7, §5.9, §6.1. Clock changes and simulations go through ``contracts.services``
(Agent 2); this module never writes ``demo_clock`` or ``ai_recommendation_events`` itself,
except deleting events during reset.
"""

from __future__ import annotations

from datetime import datetime, timedelta
from typing import Any, Callable

from app.core import contracts
from app.core.config import (
    DEFAULT_OFFER_DURATION_MINUTES,
    DEFAULT_OFFER_PERCENT,
    DEFAULT_SURGE_MINUTES,
    DEMO_PIN_FESTIVAL_TIME,
)
from app.core.contracts import ActiveOffer, NewsItem
from app.core.db import get_db
from app.core.pack import pack
from app.core.utils import iso, parse_ts, rows, utc_now
from app.modules.news.store import insert_news
from app.modules.organizer import safety

# A filter that matches every row: PostgREST refuses an unfiltered DELETE.
NIL_UUID = "00000000-0000-0000-0000-000000000000"

PERSONA_ANDREI = "a1111111-1111-4111-8111-111111111111"
PERSONA_IOANA = "b2222222-2222-4222-8222-222222222222"
PERSONA_SAM = "c3333333-3333-4333-8333-333333333333"

# The six wallet baseline rows of §5.9: (persona, label, category, amount_bani, vendor_id, minutes before reset).
WALLET_BASELINE: tuple[tuple[str, str, str, int, str | None, int], ...] = (
    (PERSONA_ANDREI, "Shuttle S1", "transport", 2500, None, 90),
    (PERSONA_ANDREI, "Bere Draft 400 ml", "drinks", 1500, "bar_trap", 40),
    (PERSONA_IOANA, "Buddha Bowl Quinoa", "food", 2200, "veggie_lab_east", 90),
    (PERSONA_IOANA, "Smoothie Mango", "drinks", 1500, "veggie_lab_east", 40),
    (PERSONA_SAM, "Shuttle S2", "transport", 3000, None, 90),
    (PERSONA_SAM, "Bowl Pui fără Gluten", "food", 2100, "wrap_roll_west", 40),
)

RESET_TABLES = (
    "queue_reports",
    "organizer_overrides",
    "flash_offers",
    "ai_recommendation_events",
    "wallet_expenses",
    "plans",
)


def to_active_offer(row: dict[str, Any]) -> ActiveOffer:
    return ActiveOffer(
        id=row["id"],
        vendor_id=row["vendor_id"],
        title=row["title"],
        discount_percent=int(row["discount_percent"]),
        starts_at=parse_ts(row["starts_at"]),
        ends_at=parse_ts(row["ends_at"]),
        is_demo=bool(row.get("is_demo", True)),
    )


class OfferService:
    """Implements ``contracts.OfferReadService`` and owns every organizer write."""

    def __init__(self, db_factory: Callable[[], Any] = get_db, now: Callable[[], datetime] = utc_now) -> None:
        self._db = db_factory
        self._now = now

    # ------------------------------------------------------------------ read side (protocol)

    def get_active_offers(self) -> list[ActiveOffer]:
        """Active = not deactivated and ``starts_at <= now < ends_at`` in real UTC (§4.1)."""
        now = iso(self._now())
        data = rows(
            self._db()
            .table("flash_offers")
            .select("id,vendor_id,title,discount_percent,starts_at,ends_at,is_demo")
            .is_("deactivated_at", "null")
            .lte("starts_at", now)
            .gt("ends_at", now)
            .order("starts_at", desc=True)
            .execute()
        )
        return [to_active_offer(row) for row in data]

    # ------------------------------------------------------------------ surge

    def set_surge(self, vendor_id: str, active: bool, queue_minutes: int | None) -> str | None:
        """Clear the vendor's active override and, if ``active``, insert a new one. Returns its id."""
        pack.require_vendor(vendor_id)
        now = iso(self._now())
        db = self._db()
        db.table("organizer_overrides").update({"cleared_at": now}).eq("vendor_id", vendor_id).is_(
            "cleared_at", "null"
        ).execute()
        if not active:
            return None
        minutes = DEFAULT_SURGE_MINUTES if queue_minutes is None else queue_minutes
        inserted = rows(
            db.table("organizer_overrides")
            .insert(
                {
                    "vendor_id": vendor_id,
                    "queue_minutes": minutes,
                    "reason": "surge_simulation",
                    "created_at": now,
                }
            )
            .execute()
        )
        return str(inserted[0]["id"])

    # ------------------------------------------------------------------ flash offer

    def set_flash_offer(
        self,
        vendor_id: str,
        active: bool,
        discount_percent: int | None,
        duration_minutes: int | None,
        title: str | None,
    ) -> tuple[ActiveOffer | None, NewsItem | None]:
        vendor = pack.require_vendor(vendor_id)
        now_dt = self._now()
        now = iso(now_dt)
        db = self._db()
        db.table("flash_offers").update({"deactivated_at": now}).eq("vendor_id", vendor_id).is_(
            "deactivated_at", "null"
        ).execute()
        if not active:
            return None, None

        percent = DEFAULT_OFFER_PERCENT if discount_percent is None else discount_percent
        duration = DEFAULT_OFFER_DURATION_MINUTES if duration_minutes is None else duration_minutes
        offer_title = title or f"-{percent}% at {vendor['name']}"
        inserted = rows(
            db.table("flash_offers")
            .insert(
                {
                    "vendor_id": vendor_id,
                    "title": offer_title,
                    "discount_percent": percent,
                    "starts_at": now,
                    "ends_at": iso(now_dt + timedelta(minutes=duration)),
                    "created_at": now,
                }
            )
            .execute()
        )
        news = insert_news(
            db,
            now_dt,
            "flash_offer",
            f"⚡ {offer_title}",
            f"Valid for the next {duration} minutes.",
            vendor_id,
        )
        return to_active_offer(inserted[0]), news

    # ------------------------------------------------------------------ broadcast

    def broadcast(self, kind: str, title: str, body: str) -> NewsItem:
        return insert_news(self._db(), self._now(), kind, title, body, None)

    # ------------------------------------------------------------------ reset

    def reset(self) -> tuple[datetime, dict[str, int], int]:
        """Steps 1–3 of the §5.9 reset. The caller then pins the clock and invalidates the cache."""
        reset_at = self._now()
        db = self._db()
        deleted: dict[str, int] = {}
        for table in RESET_TABLES:
            deleted[table] = len(rows(db.table(table).delete().neq("id", NIL_UUID).execute()))
        deleted["news_items"] = len(rows(db.table("news_items").delete().eq("is_seed", False).execute()))

        baseline = [
            {
                "persona_id": persona_id,
                "label": label,
                "category": category,
                "amount_bani": amount,
                "vendor_id": vendor_id,
                "created_at": iso(reset_at - timedelta(minutes=minutes_before)),
            }
            for persona_id, label, category, amount, vendor_id, minutes_before in WALLET_BASELINE
        ]
        inserted = rows(db.table("wallet_expenses").insert(baseline).execute())
        try:  # an emergency left on from a rehearsal ends with the reset (no-op before migration 0007)
            if safety.get_emergency(db).active:
                safety.set_emergency(db, False, "", "", reset_at)
        except Exception:  # noqa: BLE001
            pass
        return reset_at, deleted, len(inserted) or len(baseline)


def pin_demo_clock() -> contracts.FestivalClock:
    return contracts.services.clock.set_clock("pinned", DEMO_PIN_FESTIVAL_TIME)
