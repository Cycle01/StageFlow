"""Wallet: budget summary, expenses and simulated vouchers (MAP.md §5.9). Money is integer bani."""

from __future__ import annotations

from datetime import datetime
from typing import Any, Callable
from uuid import UUID

from app.core import contracts
from app.modules.organizer.common import get_db, iso, parse_ts, rows, static_tables, utc_now
from app.modules.wallet.schemas import ByCategory, Expense, Voucher, WalletResponse

EXPENSE_COLUMNS = "id,amount_bani,category,label,vendor_id,created_at"


def to_expense(row: dict[str, Any]) -> Expense:
    return Expense(
        id=row["id"],
        amount_bani=int(row["amount_bani"]),
        category=row["category"],
        label=row["label"],
        vendor_id=row.get("vendor_id"),
        created_at=parse_ts(row["created_at"]),
    )


class WalletService:
    def __init__(self, db_factory: Callable[[], Any] = get_db, now: Callable[[], datetime] = utc_now) -> None:
        self._db = db_factory
        self._now = now

    def _expenses(self, persona_id: UUID) -> list[Expense]:
        data = rows(
            self._db()
            .table("wallet_expenses")
            .select(EXPENSE_COLUMNS)
            .eq("persona_id", str(persona_id))
            .order("created_at", desc=True)
            .execute()
        )
        return [to_expense(row) for row in data]

    def totals(self, persona_id: UUID) -> tuple[int, int, int]:
        """``(initial_budget_bani, spent_bani, remaining_bani)``; remaining may go negative."""
        initial = int(static_tables.require_persona(persona_id)["initial_budget_bani"])
        spent = sum(e.amount_bani for e in self._expenses(persona_id))
        return initial, spent, initial - spent

    def get_wallet(self, persona_id: UUID) -> WalletResponse:
        initial = int(static_tables.require_persona(persona_id)["initial_budget_bani"])
        expenses = self._expenses(persona_id)
        by_category = ByCategory()
        for expense in expenses:
            setattr(by_category, expense.category, getattr(by_category, expense.category) + expense.amount_bani)
        spent = sum(e.amount_bani for e in expenses)

        vouchers = []
        for offer in contracts.get_active_offers():
            vendor = static_tables.vendor(offer.vendor_id)
            vouchers.append(
                Voucher(
                    offer_id=offer.id,
                    vendor_id=offer.vendor_id,
                    vendor_name=vendor["name"] if vendor else offer.vendor_id,
                    title=offer.title,
                    discount_percent=offer.discount_percent,
                    ends_at=offer.ends_at,
                )
            )

        return WalletResponse(
            persona_id=persona_id,
            initial_budget_bani=initial,
            spent_bani=spent,
            remaining_bani=initial - spent,
            by_category=by_category,
            expenses=expenses,
            vouchers=vouchers,
        )

    def add_expense(
        self, persona_id: UUID, amount_bani: int, category: str, label: str, vendor_id: str | None
    ) -> Expense:
        static_tables.require_persona(persona_id)
        if vendor_id is not None:
            static_tables.require_vendor(vendor_id)
        inserted = rows(
            self._db()
            .table("wallet_expenses")
            .insert(
                {
                    "persona_id": str(persona_id),
                    "amount_bani": amount_bani,
                    "category": category,
                    "label": label,
                    "vendor_id": vendor_id,
                    "created_at": iso(self._now()),
                }
            )
            .execute()
        )
        return to_expense(inserted[0])
