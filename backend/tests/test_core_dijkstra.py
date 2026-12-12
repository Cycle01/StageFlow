"""Routing parity with shared/fixtures/walking_matrix.json (MAP.md §4.3)."""

import json
from pathlib import Path

import pytest

from app.modules.locations.service import shortest_path

ROOT = Path(__file__).resolve().parents[2]
PACK = json.loads((ROOT / "shared" / "fixtures" / "bootstrap.json").read_text(encoding="utf-8"))
MATRIX = json.loads((ROOT / "shared" / "fixtures" / "walking_matrix.json").read_text(encoding="utf-8"))
EDGES = PACK["zone_edges"]


@pytest.mark.parametrize("a", MATRIX["zone_ids"])
def test_all_pairs_match_matrix(a):
    for b in MATRIX["zone_ids"]:
        minutes, path = shortest_path(EDGES, a, b)
        assert minutes == MATRIX["minutes"][a][b], (a, b)
        assert path[0] == a and path[-1] == b


@pytest.mark.parametrize("ref", MATRIX["reference_paths"], ids=lambda r: f"{r['from']}->{r['to']}")
def test_reference_paths_and_tie_break(ref):
    minutes, path = shortest_path(EDGES, ref["from"], ref["to"])
    assert minutes == ref["walking_minutes"]
    assert path == ref["path_zone_ids"]
