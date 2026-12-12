"""The festival pack: every static table, loaded once at startup (MAP.md §5.2).

Static tables never change during the demo, so they are read once from Supabase and kept in
memory. If the database is unreachable at startup, the pack falls back to
``shared/fixtures/bootstrap.json`` (same shapes) so the server still boots.

Usage::

    from app.core.pack import pack
    pack.vendor("street_burger_west")        # dict or None
    pack.zones, pack.zone_edges, pack.menu_items_for(vendor_id)
"""

from __future__ import annotations

import json
import logging
from pathlib import Path
from threading import Lock
from typing import Any, Callable

from app.core import config
from app.core.errors import ApiError
from app.core.utils import z_suffix as _z

log = logging.getLogger("stageflow.pack")

BACKEND_DIR = Path(__file__).resolve().parents[2]
PROMPTS_DIR = BACKEND_DIR / "app" / "ai" / "prompts"
FIXTURE_BOOTSTRAP = BACKEND_DIR.parent / "shared" / "fixtures" / "bootstrap.json"

# Seed order of §4.4. Tables without a sort column are returned in this order.
SEED_ORDER: dict[str, list[str]] = {
    "vendors": [
        "street_burger_west", "wrap_roll_west", "covrig_co_west", "bar_litoral_west", "veggie_lab_east",
        "langos_mare_east", "mici_grill_east", "pizza_felie_east", "bar_val_east", "gelato_tent",
        "espresso_poarta", "bar_trap",
    ],
    "pois": [
        "water_central", "water_main", "water_trap", "toilets_west", "toilets_east", "toilets_north",
        "toilets_gate", "fa_north_tent", "fa_south_post", "sec_main_gate", "sec_main_stage", "stop_shuttles",
        "stop_local_bus", "rideshare_gate_b",
    ],
    "artists": [
        "tomis_wave", "ruxi_b", "vlad_ardeal", "kronos_808", "nord2sud", "farul_nou", "mara_lux",
        "sapte_valuri", "briza_soundsystem", "dj_sirena", "ecou_modular",
    ],
    "performances": [
        "p_main_1", "p_main_2", "p_main_3", "p_main_4", "p_trap_1", "p_trap_2", "p_trap_3", "p_trap_4",
        "p_elec_1", "p_elec_2", "p_elec_3",
    ],
    "transport_routes": ["s1_constanta", "s2_mamaia", "local_costinesti", "rideshare_gate_b"],
    "personas": [
        "a1111111-1111-4111-8111-111111111111",
        "b2222222-2222-4222-8222-222222222222",
        "c3333333-3333-4333-8333-333333333333",
    ],
}

# API objects omit row-level is_demo (§5 intro); these are the public columns per table.
COLUMNS: dict[str, list[str]] = {
    "zones": ["id", "name", "kind", "x", "y", "sort_order"],
    "zone_edges": ["id", "from_zone_id", "to_zone_id", "walking_minutes", "note"],
    "pois": ["id", "zone_id", "name", "category", "x", "y"],
    "artists": ["id", "name", "genre"],
    "performances": ["id", "artist_id", "stage_zone_id", "starts_at", "ends_at"],
    "vendors": [
        "id", "zone_id", "name", "category", "kind", "description", "x", "y", "throughput_people_per_10min",
        "baseline_queue_minutes", "prep_minutes", "is_open",
    ],
    "menu_items": [
        "id", "vendor_id", "name", "category", "price_bani", "dietary_tags", "allergens", "is_available", "sort_order",
    ],
    "transport_routes": [
        "id", "name", "kind", "destination", "pickup_zone_id", "pickup_poi_id", "fare_bani", "provenance", "note",
    ],
    "transport_departures": ["id", "route_id", "departs_at", "is_last_of_night"],
    "personas": [
        "id", "display_name", "tagline", "language", "home_zone_id", "dietary", "default_group_size",
        "initial_budget_bani", "wallet_access_default",
    ],
}


def _clean(row: dict[str, Any], table: str) -> dict[str, Any]:
    return {col: _z(row.get(col)) for col in COLUMNS[table]}


def _ordered(rows: list[dict[str, Any]], table: str) -> list[dict[str, Any]]:
    order = {rid: i for i, rid in enumerate(SEED_ORDER.get(table, []))}
    return sorted(rows, key=lambda r: (order.get(str(r["id"]), 10_000), str(r["id"])))


def _load_json(path: Path, default: Any) -> Any:
    try:
        return json.loads(path.read_text(encoding="utf-8"))
    except (OSError, ValueError):
        log.warning("could not read %s", path)
        return default


class FestivalPack:
    def __init__(self) -> None:
        self._lock = Lock()
        self.loaded = False
        self.source = "none"
        self.festival: dict[str, Any] = {}
        self.zones: list[dict[str, Any]] = []
        self.zone_edges: list[dict[str, Any]] = []
        self.pois: list[dict[str, Any]] = []
        self.artists: list[dict[str, Any]] = []
        self.performances: list[dict[str, Any]] = []
        self.vendors: list[dict[str, Any]] = []
        self.menu_items: list[dict[str, Any]] = []
        self.transport_routes: list[dict[str, Any]] = []
        self.transport_departures: list[dict[str, Any]] = []
        self.personas: list[dict[str, Any]] = []
        self.safety_guidance: list[dict[str, Any]] = []
        self.demo_prompts: list[dict[str, Any]] = []  # includes the pre-parsed "intent" per chip
        self._index: dict[str, dict[str, dict[str, Any]]] = {}

    # ------------------------------------------------------------ loading

    def load(self, db_factory: Callable[[], Any]) -> None:
        with self._lock:
            try:
                self._load_from_db(db_factory())
                self.source = "db"
            except Exception as exc:  # noqa: BLE001 - any DB failure falls back to the fixture
                log.error("pack: database load failed (%s); falling back to %s", exc, FIXTURE_BOOTSTRAP)
                self._load_from_fixture()
                self.source = "fixture"
            self.safety_guidance = _load_json(PROMPTS_DIR / "safety_guidance.json", self.safety_guidance)
            self.demo_prompts = _load_json(PROMPTS_DIR / "demo_prompts.json", self.demo_prompts)
            self._reindex()
            self.loaded = True
            log.info("pack loaded from %s: %d vendors, %d zones", self.source, len(self.vendors), len(self.zones))

    def load_fixture(self) -> None:
        """Load straight from ``shared/fixtures/bootstrap.json`` (tests, offline development)."""
        with self._lock:
            self._load_from_fixture()
            self.source = "fixture"
            self.safety_guidance = _load_json(PROMPTS_DIR / "safety_guidance.json", self.safety_guidance)
            self.demo_prompts = _load_json(PROMPTS_DIR / "demo_prompts.json", self.demo_prompts)
            self._reindex()
            self.loaded = True

    def _load_from_db(self, db: Any) -> None:
        def table(name: str) -> list[dict[str, Any]]:
            return list(db.table(name).select("*").execute().data or [])

        festival_rows = table("festival_meta")
        self.festival = {k: _z(v) for k, v in festival_rows[0].items() if k != "is_demo"} if festival_rows else {}
        self.zones = sorted((_clean(r, "zones") for r in table("zones")), key=lambda r: r["sort_order"])
        self.zone_edges = sorted((_clean(r, "zone_edges") for r in table("zone_edges")), key=lambda r: r["id"])
        self.pois = _ordered([_clean(r, "pois") for r in table("pois")], "pois")
        self.artists = _ordered([_clean(r, "artists") for r in table("artists")], "artists")
        self.performances = _ordered([_clean(r, "performances") for r in table("performances")], "performances")
        self.vendors = _ordered([_clean(r, "vendors") for r in table("vendors")], "vendors")
        vendor_rank = {v["id"]: i for i, v in enumerate(self.vendors)}
        self.menu_items = sorted(
            (_clean(r, "menu_items") for r in table("menu_items")),
            key=lambda r: (vendor_rank.get(r["vendor_id"], 999), r["sort_order"]),
        )
        self.transport_routes = _ordered([_clean(r, "transport_routes") for r in table("transport_routes")], "transport_routes")
        route_rank = {r["id"]: i for i, r in enumerate(self.transport_routes)}
        self.transport_departures = sorted(
            (_clean(r, "transport_departures") for r in table("transport_departures")),
            key=lambda r: (route_rank.get(r["route_id"], 999), r["departs_at"]),
        )
        favourites: dict[str, list[tuple[int, str]]] = {}
        for fav in table("persona_favorite_artists"):
            favourites.setdefault(str(fav["persona_id"]), []).append((fav["priority"], fav["artist_id"]))
        personas = []
        for row in table("personas"):
            persona = _clean(row, "personas")
            persona["id"] = str(persona["id"])
            persona["favorite_artist_ids"] = [a for _, a in sorted(favourites.get(persona["id"], []))]
            personas.append(persona)
        self.personas = _ordered(personas, "personas")
        if not self.vendors or not self.zones or not self.personas:
            raise RuntimeError("static tables are empty; run the seed")
        if not self.festival:
            self.festival = _load_json(FIXTURE_BOOTSTRAP, {}).get("festival", {})

    def _load_from_fixture(self) -> None:
        data = _load_json(FIXTURE_BOOTSTRAP, {})
        for key in (
            "festival", "zones", "zone_edges", "pois", "artists", "performances", "vendors", "menu_items",
            "transport_routes", "transport_departures", "personas", "safety_guidance", "demo_prompts",
        ):
            setattr(self, key, data.get(key, getattr(self, key)))

    def _reindex(self) -> None:
        self._index = {
            name: {str(row["id"]): row for row in getattr(self, name)}
            for name in ("zones", "pois", "artists", "performances", "vendors", "menu_items", "transport_routes", "personas")
        }

    # ------------------------------------------------------------ lookups

    def persona_ids(self) -> set[str]:
        return set(self._index.get("personas", {}))

    def persona(self, persona_id: Any) -> dict[str, Any] | None:
        return self._index.get("personas", {}).get(str(persona_id))

    def vendor(self, vendor_id: str) -> dict[str, Any] | None:
        return self._index.get("vendors", {}).get(vendor_id)

    def require_vendor(self, vendor_id: str) -> dict[str, Any]:
        vendor = self.vendor(vendor_id)
        if vendor is None:
            raise ApiError("not_found", f"Unknown vendor: {vendor_id}.", 404, field="vendor_id")
        return vendor

    def require_persona(self, persona_id: Any) -> dict[str, Any]:
        persona = self.persona(persona_id)
        if persona is None:
            raise ApiError("invalid_persona", "Unknown persona.", 401)
        return persona

    def zone(self, zone_id: str) -> dict[str, Any] | None:
        return self._index.get("zones", {}).get(zone_id)

    def poi(self, poi_id: str) -> dict[str, Any] | None:
        return self._index.get("pois", {}).get(poi_id)

    def artist(self, artist_id: str) -> dict[str, Any] | None:
        return self._index.get("artists", {}).get(artist_id)

    def transport_route(self, route_id: str) -> dict[str, Any] | None:
        return self._index.get("transport_routes", {}).get(route_id)

    def menu_items_for(self, vendor_id: str) -> list[dict[str, Any]]:
        return [m for m in self.menu_items if m["vendor_id"] == vendor_id]

    def demo_prompt(self, prompt_id: str) -> dict[str, Any] | None:
        return next((p for p in self.demo_prompts if p["id"] == prompt_id), None)

    # ------------------------------------------------------------ API shape

    def to_bootstrap(self) -> dict[str, Any]:
        """Static part of GET /bootstrap. The router adds is_demo, generated_at, persona_id, news, live."""
        return {
            "pack_version": config.PACK_VERSION,
            "festival": self.festival,
            "personas": self.personas,
            "zones": self.zones,
            "zone_edges": self.zone_edges,
            "pois": self.pois,
            "artists": self.artists,
            "performances": self.performances,
            "vendors": self.vendors,
            "menu_items": self.menu_items,
            "transport_routes": self.transport_routes,
            "transport_departures": self.transport_departures,
            "safety_guidance": self.safety_guidance,
            "demo_prompts": [{k: v for k, v in p.items() if k != "intent"} for p in self.demo_prompts],
            "constants": config.phone_constants(),
        }


pack = FestivalPack()
