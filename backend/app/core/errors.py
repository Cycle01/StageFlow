"""Normalized error envelope (MAP.md §5.8). Every non-2xx response has this shape."""

from __future__ import annotations

import logging
import uuid
from typing import Any

import httpx
from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from starlette.exceptions import HTTPException as StarletteHTTPException

log = logging.getLogger("stageflow.errors")

STATUS_CODES = {
    400: "audio_invalid",
    401: "invalid_persona",
    404: "not_found",
    422: "validation_error",
    429: "rate_limited",
    503: "upstream_unavailable",
}


class ApiError(Exception):
    """Raise anywhere: ``raise ApiError("not_found", "Unknown vendor.", 404, field="vendor_id")``."""

    def __init__(
        self,
        code: str,
        message: str,
        http_status: int,
        field: str | None = None,
        retry_after_seconds: int | None = None,
    ) -> None:
        super().__init__(message)
        self.code = code
        self.message = message
        self.http_status = http_status
        self.field = field
        self.retry_after_seconds = retry_after_seconds


def envelope(
    code: str,
    message: str,
    http_status: int,
    field: str | None = None,
    retry_after_seconds: int | None = None,
) -> JSONResponse:
    headers = {"Retry-After": str(retry_after_seconds)} if retry_after_seconds else None
    return JSONResponse(
        status_code=http_status,
        headers=headers,
        content={
            "is_demo": True,
            "error": {
                "code": code,
                "message": message,
                "http_status": http_status,
                "field": field,
                "retry_after_seconds": retry_after_seconds,
                "request_id": str(uuid.uuid4()),
            },
        },
    )


def _first_field(exc: RequestValidationError) -> str | None:
    for err in exc.errors():
        loc = [str(part) for part in err.get("loc", ()) if part not in ("body", "query", "header", "path")]
        if loc:
            return loc[-1] if not loc[-1].isdigit() else ".".join(loc)
    return None


def install_error_handlers(app: FastAPI) -> None:
    @app.exception_handler(ApiError)
    async def _api_error(_: Request, exc: ApiError) -> JSONResponse:
        return envelope(exc.code, exc.message, exc.http_status, exc.field, exc.retry_after_seconds)

    @app.exception_handler(RequestValidationError)
    async def _validation(_: Request, exc: RequestValidationError) -> JSONResponse:
        field = _first_field(exc)
        message = f"Invalid value for {field}." if field else "Invalid request."
        return envelope("validation_error", message, 422, field)

    @app.exception_handler(StarletteHTTPException)
    async def _http(_: Request, exc: StarletteHTTPException) -> JSONResponse:
        detail: Any = exc.detail
        if isinstance(detail, dict) and isinstance(detail.get("error"), dict):
            err = detail["error"]
            return envelope(
                err.get("code", STATUS_CODES.get(exc.status_code, "internal_error")),
                err.get("message", "Request failed."),
                exc.status_code,
                err.get("field"),
                err.get("retry_after_seconds"),
            )
        code = STATUS_CODES.get(exc.status_code, "not_found" if exc.status_code == 404 else "internal_error")
        message = detail if isinstance(detail, str) else "Request failed."
        if exc.status_code == 404 and message == "Not Found":
            message = "Not found."
        return envelope(code, message, exc.status_code)

    @app.exception_handler(httpx.HTTPError)
    async def _upstream(_: Request, exc: httpx.HTTPError) -> JSONResponse:
        log.warning("upstream error: %s", exc)
        return envelope("upstream_unavailable", "The database is unreachable. Try again in a moment.", 503)

    @app.exception_handler(Exception)
    async def _internal(_: Request, exc: Exception) -> JSONResponse:
        log.exception("unhandled error", exc_info=exc)
        return envelope("internal_error", "Something went wrong.", 500)
