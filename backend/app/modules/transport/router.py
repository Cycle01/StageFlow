"""The transport module has no HTTP routes (MAP.md §5.1): the phone computes it from the pack.
The same logic exists on the backend only as AI tools (§6.2, Darius). Empty router keeps main.py uniform."""

from fastapi import APIRouter

router = APIRouter(tags=["transport"])
