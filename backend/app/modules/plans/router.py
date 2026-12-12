from __future__ import annotations

from uuid import UUID

from fastapi import APIRouter, Depends

from app.core.auth import require_persona
from app.modules.plans.schemas import PlanResponse, PlanSaveRequest
from app.modules.plans.service import PlanService

router = APIRouter(tags=["plans"])

_service = PlanService()


def get_plan_service() -> PlanService:
    return _service


@router.post("/plans", response_model=PlanResponse)
def save_plan(
    body: PlanSaveRequest,
    persona_id: UUID = Depends(require_persona),
    service: PlanService = Depends(get_plan_service),
) -> PlanResponse:
    return PlanResponse(plan=service.save(persona_id, body.title, body.items))


@router.get("/plans/current", response_model=PlanResponse)
def current_plan(
    persona_id: UUID = Depends(require_persona),
    service: PlanService = Depends(get_plan_service),
) -> PlanResponse:
    return PlanResponse(plan=service.get_current(persona_id))
