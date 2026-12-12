from __future__ import annotations

from typing import Any

from fastapi import APIRouter, Depends

from app.core.auth import require_persona
from app.modules.organizer.common import current_state_version, invalidate_live_cache, parse_ts, persona_uuid
from app.modules.queues.schemas import QueueReportRequest, QueueReportResponse
from app.modules.queues.service import QueueService

router = APIRouter(tags=["queues"])

_service = QueueService()


def get_queue_service() -> QueueService:
    return _service


@router.post("/queues/report", status_code=201, response_model=QueueReportResponse)
def report_queue(
    body: QueueReportRequest,
    principal: Any = Depends(require_persona),
    service: QueueService = Depends(get_queue_service),
) -> QueueReportResponse:
    persona_id = persona_uuid(principal)
    row, next_allowed_at = service.submit_report(persona_id, body.vendor_id, body.bucket)
    invalidate_live_cache()
    return QueueReportResponse(
        report_id=row["id"],
        next_allowed_at=next_allowed_at,
        queue=service.get_effective_queue(body.vendor_id),
        state_version=current_state_version(),
    )
