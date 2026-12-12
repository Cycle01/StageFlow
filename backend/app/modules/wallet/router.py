from __future__ import annotations

from typing import Any

from fastapi import APIRouter, Depends

from app.core.auth import require_persona
from app.modules.organizer.common import persona_uuid
from app.modules.wallet.schemas import ExpenseCreateRequest, ExpenseCreateResponse, WalletResponse
from app.modules.wallet.service import WalletService

router = APIRouter(tags=["wallet"])

_service = WalletService()


def get_wallet_service() -> WalletService:
    return _service


@router.get("/wallet", response_model=WalletResponse)
def get_wallet(
    principal: Any = Depends(require_persona),
    service: WalletService = Depends(get_wallet_service),
) -> WalletResponse:
    return service.get_wallet(persona_uuid(principal))


@router.post("/wallet/expenses", status_code=201, response_model=ExpenseCreateResponse)
def add_expense(
    body: ExpenseCreateRequest,
    principal: Any = Depends(require_persona),
    service: WalletService = Depends(get_wallet_service),
) -> ExpenseCreateResponse:
    persona_id = persona_uuid(principal)
    expense = service.add_expense(persona_id, body.amount_bani, body.category, body.label, body.vendor_id)
    initial, spent, remaining = service.totals(persona_id)
    return ExpenseCreateResponse(
        expense=expense,
        initial_budget_bani=initial,
        spent_bani=spent,
        remaining_bani=remaining,
    )
