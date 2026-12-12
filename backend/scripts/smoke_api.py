"""API smoke test against any running backend (local or deployed). For David's QA and post-deploy checks.

    npm run smoke:api -- https://<railway-url>            # read-only checks (safe any time)
    npm run smoke:api -- https://<railway-url> --write    # + reset → report → surge → offer → check → reset

Exit code 0 when every check passes. ``--write`` changes the shared demo DB, then resets it:
never run it during someone else's rehearsal.
"""

from __future__ import annotations

import json
import sys
import time
import urllib.error
import urllib.request
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from app.core import config  # noqa: E402  (reads ORGANIZER_KEY from backend/.env)

ANDREI = "a1111111-1111-4111-8111-111111111111"
results: list[tuple[bool, str]] = []


def call(base: str, method: str, path: str, body: dict | None = None, persona: str | None = ANDREI, organizer: bool = False):
    headers = {"Content-Type": "application/json"}
    if persona:
        headers["X-Demo-Persona"] = persona
    if organizer:
        headers["X-Organizer-Key"] = config.ORGANIZER_KEY
    data = json.dumps(body).encode() if body is not None else None
    req = urllib.request.Request(base + "/api/v1" + path, data=data, method=method, headers=headers)
    start = time.perf_counter()
    try:
        with urllib.request.urlopen(req, timeout=20) as resp:
            status, payload = resp.status, json.loads(resp.read() or b"{}")
    except urllib.error.HTTPError as err:
        status, payload = err.code, json.loads(err.read() or b"{}")
    return status, payload, (time.perf_counter() - start) * 1000


def check(name: str, ok: bool, detail: str = "") -> None:
    results.append((ok, name))
    print(f"  {'PASS' if ok else 'FAIL'}  {name}{('  ' + detail) if detail else ''}")


def read_only(base: str) -> None:
    print("Read-only")
    s, p, ms = call(base, "GET", "/health", persona=None)
    check("GET /health", s == 200 and p.get("status") == "ok", f"{ms:.0f} ms · db={p.get('db')} clock={p.get('clock_mode')}")

    s, p, ms = call(base, "GET", "/bootstrap")
    counts = {k: len(p.get(k, [])) for k in ("zones", "vendors", "menu_items", "pois", "performances", "transport_departures", "personas")}
    expected = {"zones": 10, "vendors": 12, "menu_items": 39, "pois": 14, "performances": 11, "transport_departures": 36, "personas": 3}
    check("GET /bootstrap counts", s == 200 and counts == expected, f"{ms:.0f} ms · {counts}")

    s, p, ms = call(base, "GET", "/live-state")
    check("GET /live-state", s == 200 and len(p.get("vendors", [])) == 12 and "state_version" in p, f"{ms:.0f} ms · v{p.get('state_version')}")

    s, p, _ = call(base, "GET", "/live-state", persona=None, organizer=True)
    check("GET /live-state with organizer key", s == 200)

    s, p, _ = call(base, "GET", "/wallet")
    check("GET /wallet", s == 200 and p.get("initial_budget_bani") == 15000, f"remaining={p.get('remaining_bani')}")

    s, p, _ = call(base, "GET", "/news")
    check("GET /news", s == 200 and isinstance(p.get("items"), list), f"{len(p.get('items', []))} items")

    s, p, _ = call(base, "GET", "/plans/current")
    check("GET /plans/current", s == 200 and "plan" in p)

    s, p, _ = call(base, "GET", "/locations/route?from_zone_id=shuttle_hub&to_zone_id=main_stage")
    check("GET /locations/route", s == 200 and isinstance(p.get("walking_minutes"), int), str(p.get("path_zone_ids")))
    matrix = Path(__file__).resolve().parents[2] / "shared" / "fixtures" / "walking_matrix.json"
    if s == 200 and matrix.exists():
        expected = json.loads(matrix.read_text(encoding="utf-8"))["minutes"]["shuttle_hub"]["main_stage"]
        if p.get("walking_minutes") != expected:
            print(f"  WARN  DB layout differs from MAP.md: route is {p.get('walking_minutes')} min, MAP.md says {expected}."
                  " The database needs the re-seed with the current venue layout.")

    s, p, _ = call(base, "GET", "/wallet", persona="00000000-0000-0000-0000-000000000000")
    check("401 invalid_persona envelope", s == 401 and p.get("error", {}).get("code") == "invalid_persona")

    s, p, _ = call(base, "POST", "/organizer/reset", {}, persona=None)
    check("401 invalid_organizer_key envelope", s == 401 and p.get("error", {}).get("code") == "invalid_organizer_key")

    for path, body in (("/ai/chat", {"message": "Am 12 lei, ce pot mânca?", "mode": "copilot", "zone_id": "hydration_central",
                                      "demo_prompt_id": "copilot_budget_solo", "wallet_access": True}),):
        s, p, ms = call(base, "POST", path, body)
        state = "live" if s == 200 else ("not deployed yet (503)" if s == 503 else f"HTTP {s}")
        check(f"POST {path}", s in (200, 503), f"{ms:.0f} ms · {state}")


def write_flow(base: str) -> None:
    print("Write flow (changes the shared demo DB, resets at the end)")
    s, p, _ = call(base, "POST", "/organizer/reset", {}, persona=None, organizer=True)
    check("POST /organizer/reset", s == 200, f"clock={p.get('clock', {}).get('festival_now')}")

    s, p, _ = call(base, "POST", "/queues/report", {"vendor_id": "street_burger_west", "bucket": "20+"})
    check("POST /queues/report → 201", s == 201, f"queue={p.get('queue', {}).get('estimated_minutes')}m")
    s, p, _ = call(base, "POST", "/queues/report", {"vendor_id": "street_burger_west", "bucket": "20+"})
    check("second report → 429 cooldown", s == 429 and p.get("error", {}).get("retry_after_seconds", 0) > 0)

    s, p, _ = call(base, "POST", "/organizer/surge", {"vendor_id": "street_burger_west", "active": True, "queue_minutes": 25},
                   persona=None, organizer=True)
    check("POST /organizer/surge", s == 200)
    s, p, _ = call(base, "POST", "/organizer/flash-offer",
                   {"vendor_id": "veggie_lab_east", "active": True, "discount_percent": 20, "duration_minutes": 30},
                   persona=None, organizer=True)
    check("POST /organizer/flash-offer", s == 200)

    s, p, _ = call(base, "GET", "/live-state")
    burger = next((v for v in p.get("vendors", []) if v["vendor_id"] == "street_burger_west"), {})
    check("live-state shows surge 25m", burger.get("estimated_minutes") == 25 and burger.get("level") == "surge")
    check("live-state shows the offer", any(o["vendor_id"] == "veggie_lab_east" for o in p.get("offers", [])))

    s, p, _ = call(base, "GET", "/wallet")
    check("wallet voucher appears", any(v["vendor_id"] == "veggie_lab_east" for v in p.get("vouchers", [])))

    s, p, _ = call(base, "POST", "/organizer/reset", {}, persona=None, organizer=True)
    check("reset back to baseline", s == 200)


def main() -> int:
    args = [a for a in sys.argv[1:] if not a.startswith("--")]
    base = (args[0] if args else "http://127.0.0.1:8000").rstrip("/").replace("://localhost", "://127.0.0.1")
    print(f"Backend: {base}")
    read_only(base)
    if "--write" in sys.argv:
        write_flow(base)
    failed = [name for ok, name in results if not ok]
    print(f"\n{len(results) - len(failed)}/{len(results)} passed" + (f" · FAILED: {', '.join(failed)}" if failed else ""))
    return 1 if failed else 0


if __name__ == "__main__":
    raise SystemExit(main())
