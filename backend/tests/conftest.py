"""Puts backend/ (for ``app``) and backend/tests/ (for the shared fakes) on sys.path."""

import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
for path in (HERE.parent, HERE):
    if str(path) not in sys.path:
        sys.path.insert(0, str(path))


import pytest  # noqa: E402

from app.core.pack import pack  # noqa: E402


@pytest.fixture(autouse=True, scope="session")
def festival_pack():
    """Static tables come from shared/fixtures/bootstrap.json in tests (no Supabase)."""
    pack.load_fixture()
    return pack
