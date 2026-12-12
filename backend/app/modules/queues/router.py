from __future__ import annotations

from uuid import UUID

from fastapi import APIRouter, Depends

from app.core import contracts
from app.core.auth import require_persona
from app.modules.queues.schemas import QueueReportRequest, QueueReportResponse
from app.modules.queues.service import QueueService

router = APIRouter(tags=["queues"])

_service = QueueService()


def get_queue_service() -> QueueService:
    return _service


@router.post("/queues/report", status_code=201, response_model=QueueReportResponse)
def report_queue(
    body: QueueReportRequest,
    persona_id: UUID = Depends(require_persona),
    service: QueueService = Depends(get_queue_service),
) -> QueueReportResponse:
    row, next_allowed_at = service.submit_report(persona_id, body.vendor_id, body.bucket)
    contracts.services.live_cache.invalidate()
    return QueueReportResponse(
        report_id=row["id"],
        next_allowed_at=next_allowed_at,
        queue=service.get_effective_queue(body.vendor_id),
        state_version=contracts.services.live_cache.state_version,
    )
