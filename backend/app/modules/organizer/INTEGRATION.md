# Agent 3 modules — what they expect from Agent 2's core

Branch `feat/organizer` implements `queues`, `wallet`, `news`, `plans`, `organizer` against MAP.md §3.4, §5.7–§5.9 and §6.1.
Code written before the Wave 0 bootstrap commit. When the bootstrap stubs land, keep **our** version of these five folders.

| Seam | What our code uses | Notes |
|---|---|---|
| `app.core.contracts` | `EffectiveQueue`, `ActiveOffer`, `NewsItem`, `FestivalClock`, `ClockMode`, `RoutedLoad`, `SimulationSummary`; `services.clock.set_clock`, `services.live_cache.invalidate`, `services.routed_load.simulate_groups / get_routed_load`, `services.news`, `get_effective_queues()`, `get_active_offers()` | Exactly §3.4. |
| `main.py` wiring | `QueueService()`, `OfferService()`, `NewsService()` with no arguments; routers `app.modules.<name>.router.router` | Routers declare paths **without** `/api/v1` (e.g. `/queues/report`, `/organizer/surge`). Include them with `prefix="/api/v1"`. |
| `app.core.auth` | `require_persona`, `require_organizer` used as `Depends(...)` | `require_persona` may return a `UUID`, a `str`, a dict with `id`, or an object with `.id`; all are accepted. |
| `app.core.errors` | Exception class named `ApiError` (or `APIError` / `AppError`), constructed with keyword args `code, message, http_status, field, retry_after_seconds` | If the constructor differs, we raise `HTTPException(detail=<§5.8 envelope>)`; please make the global handler pass a dict `detail` through unchanged. |
| `app.core.db` | A supabase-py client from `get_db()` (also accepted: `get_client`, `get_supabase`, or a module attribute `client` / `db` / `supabase`) | |
| `app.core.config` | §6.1 constant names (`QUEUE_WINDOW_MINUTES`, `BUCKET_MINUTES`, `DEFAULT_SURGE_MINUTES`, `DEMO_PIN_FESTIVAL_TIME`, …) | Missing names fall back to the §6.1 values. `DEMO_PIN_FESTIVAL_TIME` may be a `datetime` or an ISO string. |
| `state_version` in responses | Read from `services.live_cache.state_version` (attribute, property or method) | Please expose it on `LiveCache`; otherwise responses carry `null`. |

Static data: `vendors` and `personas` are read once from Supabase and kept in memory (`common.static_tables`).
`/live-state` must list vendors in seed order; `get_effective_queues()` already returns them in that order.

Tests: `pytest backend/tests -q` runs `test_community_*.py` fully in memory (no Supabase, no network).
