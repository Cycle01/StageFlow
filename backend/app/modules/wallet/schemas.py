from __future__ import annotations

from datetime import datetime
from typing import Literal
from uuid import UUID

from pydantic import BaseModel, Field

ExpenseCategory = Literal["food", "drinks", "transport", "other"]


class Expense(BaseModel):
    id: UUID
    amount_bani: int
    category: ExpenseCategory
    label: str
    vendor_id: str | None
    created_at: datetime


class ByCategory(BaseModel):
    food: int = 0
    drinks: int = 0
    transport: int = 0
    other: int = 0


class Voucher(BaseModel):
    offer_id: UUID
    vendor_id: str
    vendor_name: str
    title: str
    discount_percent: int
    ends_at: datetime
    is_simulated: bool = True


class WalletResponse(BaseModel):
    is_demo: bool = True
    persona_id: UUID
    initial_budget_bani: int
    spent_bani: int
    remaining_bani: int
    by_category: ByCategory
    expenses: list[Expense]
    vouchers: list[Voucher]


class ExpenseCreateRequest(BaseModel):
    amount_bani: int = Field(gt=0)
    category: ExpenseCategory
    label: str = Field(min_length=1, max_length=60)
    vendor_id: str | None = None


class ExpenseCreateResponse(BaseModel):
    is_demo: bool = True
    expense: Expense
    initial_budget_bani: int
    spent_bani: int
    remaining_bani: int
