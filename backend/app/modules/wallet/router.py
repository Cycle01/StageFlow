from __future__ import annotations

from uuid import UUID

from fastapi import APIRouter, Depends

from app.core.auth import require_persona
from app.modules.wallet.schemas import ExpenseCreateRequest, ExpenseCreateResponse, WalletResponse
from app.modules.wallet.service import WalletService

router = APIRouter(tags=["wallet"])

_service = WalletService()


def get_wallet_service() -> WalletService:
    return _service


@router.get("/wallet", response_model=WalletResponse)
def get_wallet(
    persona_id: UUID = Depends(require_persona),
    service: WalletService = Depends(get_wallet_service),
) -> WalletResponse:
    return service.get_wallet(persona_id)


@router.post("/wallet/expenses", status_code=201, response_model=ExpenseCreateResponse)
def add_expense(
    body: ExpenseCreateRequest,
    persona_id: UUID = Depends(require_persona),
    service: WalletService = Depends(get_wallet_service),
) -> ExpenseCreateResponse:
    expense = service.add_expense(persona_id, body.amount_bani, body.category, body.label, body.vendor_id)
    initial, spent, remaining = service.totals(persona_id)
    return ExpenseCreateResponse(
        expense=expense,
        initial_budget_bani=initial,
        spent_bani=spent,
        remaining_bani=remaining,
    )
