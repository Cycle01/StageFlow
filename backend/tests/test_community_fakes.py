"""In-memory stand-ins shared by the test_community_* tests (no network, no Supabase).

``FakeSupabase`` implements only the slice of the supabase-py query builder that the five
Agent 3 modules use. Seed rows are the frozen values of MAP.md §4.4.
"""

from __future__ import annotations

import copy
import uuid
from datetime import datetime, timedelta, timezone
from types import SimpleNamespace
from typing import Any

from app.core import contracts

T0 = datetime(2026, 12, 13, 10, 0, 0, tzinfo=timezone.utc)

VENDORS = [
    ("street_burger_west", "food_west", "Street Burger West", "food", 30, 4),
    ("wrap_roll_west", "food_west", "Wrap & Roll West", "food", 45, 3),
    ("covrig_co_west", "food_west", "Covrig & Co West", "food", 60, 2),
    ("bar_litoral_west", "food_west", "Bar Litoral West", "drinks", 80, 5),
    ("veggie_lab_east", "food_east", "Veggie Lab East", "food", 40, 2),
    ("langos_mare_east", "food_east", "Langoș de la Mare East", "food", 35, 9),
    ("mici_grill_east", "food_east", "Mici & Grill East", "food", 30, 11),
    ("pizza_felie_east", "food_east", "Pizza la Felie East", "food", 50, 6),
    ("bar_val_east", "food_east", "Bar Val East", "drinks", 80, 4),
    ("gelato_tent", "electronic_tent", "Gelato & Clătite Tent", "food", 40, 3),
    ("espresso_poarta", "main_entrance", "Espresso la Poartă", "drinks", 50, 2),
    ("bar_trap", "trap_stage", "Bar Trap", "drinks", 80, 7),
]

ANDREI = "a1111111-1111-4111-8111-111111111111"
IOANA = "b2222222-2222-4222-8222-222222222222"
SAM = "c3333333-3333-4333-8333-333333333333"

DEFAULTS: dict[str, dict[str, Any]] = {
    "queue_reports": {"persona_id": None, "is_demo": True},
    "organizer_overrides": {"reason": "surge_simulation", "is_demo": True, "cleared_at": None},
    "flash_offers": {"deactivated_at": None, "is_demo": True},
    "news_items": {"vendor_id": None, "is_seed": False, "is_demo": True},
    "ai_recommendation_events": {"is_demo": True},
    "wallet_expenses": {"vendor_id": None, "is_demo": True},
    "plans": {"is_demo": True},
}


def _key(value: Any) -> Any:
    if isinstance(value, str) and len(value) >= 19 and value[4] == "-" and value[10] == "T":
        text = value.replace("Z", "+00:00")
        parsed = datetime.fromisoformat(text)
        return parsed if parsed.tzinfo else parsed.replace(tzinfo=timezone.utc)
    return value


class _Query:
    def __init__(self, db: "FakeSupabase", table: str) -> None:
        self.db = db
        self.table = table
        self.op = "select"
        self.payload: Any = None
        self.filters: list[tuple[str, str, Any]] = []
        self.order_by: tuple[str, bool] | None = None
        self.limit_n: int | None = None

    # builder ---------------------------------------------------------------
    def select(self, _columns: str = "*", **_kwargs: Any) -> "_Query":
        self.op = "select"
        return self

    def insert(self, payload: Any, **_kwargs: Any) -> "_Query":
        self.op, self.payload = "insert", payload
        return self

    def update(self, payload: dict[str, Any], **_kwargs: Any) -> "_Query":
        self.op, self.payload = "update", payload
        return self

    def delete(self, **_kwargs: Any) -> "_Query":
        self.op = "delete"
        return self

    def eq(self, col: str, value: Any) -> "_Query":
        self.filters.append(("eq", col, value))
        return self

    def neq(self, col: str, value: Any) -> "_Query":
        self.filters.append(("neq", col, value))
        return self

    def is_(self, col: str, value: Any) -> "_Query":
        self.filters.append(("is", col, value))
        return self

    def gte(self, col: str, value: Any) -> "_Query":
        self.filters.append(("gte", col, value))
        return self

    def gt(self, col: str, value: Any) -> "_Query":
        self.filters.append(("gt", col, value))
        return self

    def lte(self, col: str, value: Any) -> "_Query":
        self.filters.append(("lte", col, value))
        return self

    def lt(self, col: str, value: Any) -> "_Query":
        self.filters.append(("lt", col, value))
        return self

    def order(self, col: str, desc: bool = False, **_kwargs: Any) -> "_Query":
        self.order_by = (col, desc)
        return self

    def limit(self, n: int) -> "_Query":
        self.limit_n = n
        return self

    # execution -------------------------------------------------------------
    def _match(self, row: dict[str, Any]) -> bool:
        for op, col, value in self.filters:
            cell = row.get(col)
            if op == "is":
                if value in ("null", None) and cell is not None:
                    return False
                continue
            if op == "eq":
                same = cell == value if isinstance(value, bool) else str(cell) == str(value)
                if not same:
                    return False
            if op == "neq" and str(cell) == str(value):
                return False
            if op in ("gte", "gt", "lte", "lt"):
                if cell is None:
                    return False
                a, b = _key(cell), _key(value)
                if op == "gte" and not a >= b:
                    return False
                if op == "gt" and not a > b:
                    return False
                if op == "lte" and not a <= b:
                    return False
                if op == "lt" and not a < b:
                    return False
        return True

    def execute(self) -> SimpleNamespace:
        table = self.db.tables.setdefault(self.table, [])
        if self.op == "insert":
            payload = self.payload if isinstance(self.payload, list) else [self.payload]
            out = []
            for item in payload:
                row = {**DEFAULTS.get(self.table, {}), **copy.deepcopy(item)}
                row.setdefault("id", str(uuid.uuid4()))
                row.setdefault("created_at", self.db.now().isoformat())
                if self.table == "plans":
                    if any(r["persona_id"] == row["persona_id"] for r in table):
                        raise RuntimeError("duplicate key value violates unique constraint plans_persona_id_key")
                    row.setdefault("updated_at", row["created_at"])
                if self.table == "organizer_overrides" and row.get("cleared_at") is None:
                    if any(r["vendor_id"] == row["vendor_id"] and r.get("cleared_at") is None for r in table):
                        raise RuntimeError("duplicate key value violates organizer_overrides_one_active_idx")
                table.append(row)
                out.append(copy.deepcopy(row))
            return SimpleNamespace(data=out)
        matched = [row for row in table if self._match(row)]
        if self.op == "update":
            for row in matched:
                row.update(copy.deepcopy(self.payload))
            return SimpleNamespace(data=copy.deepcopy(matched))
        if self.op == "delete":
            if not self.filters:
                raise RuntimeError("DELETE requires a WHERE clause")
            self.db.tables[self.table] = [row for row in table if row not in matched]
            return SimpleNamespace(data=copy.deepcopy(matched))
        if self.order_by:
            col, desc = self.order_by
            matched = sorted(matched, key=lambda r: _key(r.get(col)), reverse=desc)
        if self.limit_n is not None:
            matched = matched[: self.limit_n]
        return SimpleNamespace(data=copy.deepcopy(matched))


class FakeSupabase:
    def __init__(self, clock: "FakeNow") -> None:
        self.now = clock
        self.tables: dict[str, list[dict[str, Any]]] = {
            "vendors": [
                {
                    "id": vid,
                    "zone_id": zone,
                    "name": name,
                    "category": category,
                    "throughput_people_per_10min": throughput,
                    "baseline_queue_minutes": baseline,
                    "is_open": True,
                }
                for vid, zone, name, category, throughput, baseline in VENDORS
            ],
            "personas": [
                {"id": ANDREI, "display_name": "Andrei Popa", "initial_budget_bani": 15000},
                {"id": IOANA, "display_name": "Ioana Marin", "initial_budget_bani": 40000},
                {"id": SAM, "display_name": "Sam Carter", "initial_budget_bani": 60000},
            ],
            "news_items": [
                {
                    "id": "e0000000-0000-4000-8000-000000000001",
                    "kind": "announcement",
                    "title": "Welcome to LITORAL NIGHTS (demo)",
                    "body": "Synthetic demo festival. Lineup, prices and queues are simulated.",
                    "vendor_id": None,
                    "is_seed": True,
                    "is_demo": True,
                    "created_at": "2026-12-12T08:00:00Z",
                },
                {
                    "id": "e0000000-0000-4000-8000-000000000002",
                    "kind": "safety",
                    "title": "Free water at 3 points",
                    "body": "Refill at Hydration Central, Main Stage and Trap Stage.",
                    "vendor_id": None,
                    "is_seed": True,
                    "is_demo": True,
                    "created_at": "2026-12-12T08:00:01Z",
                },
            ],
        }

    def table(self, name: str) -> _Query:
        return _Query(self, name)


class FakeNow:
    """Controllable real-UTC clock."""

    def __init__(self, start: datetime = T0) -> None:
        self.value = start

    def __call__(self) -> datetime:
        return self.value

    def advance(self, **kwargs: float) -> None:
        self.value = self.value + timedelta(**kwargs)


class FakeLiveCache:
    def __init__(self) -> None:
        self.state_version = 1
        self.invalidations = 0

    def invalidate(self) -> None:
        self.invalidations += 1
        self.state_version += 1


class FakeClockService:
    def __init__(self, now: FakeNow) -> None:
        self.now = now
        self.calls: list[tuple[str, datetime | None]] = []
        self.mode = "pinned"
        self.pinned = datetime(2027, 7, 9, 22, 20, tzinfo=timezone.utc)

    def get_festival_now(self) -> contracts.FestivalClock:
        festival_now = self.now() if self.mode == "live" else self.pinned
        return contracts.FestivalClock(mode=self.mode, festival_now=festival_now, server_now=self.now())

    def set_clock(self, mode: str, pinned_festival_time: datetime | None) -> contracts.FestivalClock:
        self.calls.append((mode, pinned_festival_time))
        self.mode = mode
        if pinned_festival_time is not None:
            self.pinned = pinned_festival_time
        return self.get_festival_now()


class FakeRoutedLoad:
    def __init__(self) -> None:
        self.simulated: list[int] = []

    def get_routed_load(self, exclude_actor_key: str | None = None) -> dict[str, contracts.RoutedLoad]:
        return {
            "pizza_felie_east": contracts.RoutedLoad(
                vendor_id="pizza_felie_east", routed_people_10min=43, queue_minutes_projected=11, load_level="moderate"
            ),
            "wrap_roll_west": contracts.RoutedLoad(
                vendor_id="wrap_roll_west", routed_people_10min=43, queue_minutes_projected=8, load_level="moderate"
            ),
        }

    def record_recommendation(self, *args: Any, **kwargs: Any) -> None:
        return None

    def simulate_groups(self, groups: int = 40) -> contracts.SimulationSummary:
        self.simulated.append(groups)
        return contracts.SimulationSummary(
            groups=groups,
            people=86,
            distribution=[
                contracts.SimulationVendorCount(vendor_id="pizza_felie_east", groups=groups // 2, people=43),
                contracts.SimulationVendorCount(vendor_id="wrap_roll_west", groups=groups - groups // 2, people=43),
            ],
        )


def error_status(exc: BaseException) -> int | None:
    for attr in ("http_status", "status_code"):
        value = getattr(exc, attr, None)
        if isinstance(value, int):
            return value
    return None


def error_code(exc: BaseException) -> str | None:
    code = getattr(exc, "code", None)
    if isinstance(code, str):
        return code
    detail = getattr(exc, "detail", None)
    if isinstance(detail, dict):
        return detail.get("error", {}).get("code")
    return None


def error_retry_after(exc: BaseException) -> int | None:
    value = getattr(exc, "retry_after_seconds", None)
    if isinstance(value, int):
        return value
    detail = getattr(exc, "detail", None)
    if isinstance(detail, dict):
        return detail.get("error", {}).get("retry_after_seconds")
    return None
