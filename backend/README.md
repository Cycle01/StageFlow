# STAGEFLOW backend

FastAPI + Supabase. One folder per feature, as fixed by `MAP.md` §3: every folder has a single owner, so two people never edit the same file.

```
backend/
├── app/
│   ├── main.py            wires everything: routers under /api/v1, CORS, gzip, contracts.services   (Bogdan)
│   ├── core/              shared by every module                                                    (Bogdan)
│   │   ├── contracts.py   the frozen interfaces between modules (MAP §3.4)
│   │   ├── config.py      env vars + every constant (MAP §6.1)
│   │   ├── auth.py        require_persona / require_organizer dependencies
│   │   ├── errors.py      ApiError + the error envelope (MAP §5.8)
│   │   ├── db.py          get_db(): the supabase client
│   │   ├── pack.py        static tables (vendors, menu, zones, lineup…) loaded once at startup
│   │   ├── clock.py       festival clock (live / pinned)
│   │   ├── cache.py       1-second /live-state cache + state_version
│   │   └── utils.py       utc_now, parse_ts, iso, rows, queue_level
│   ├── modules/           one folder per feature: router.py (HTTP), service.py (logic), schemas.py (models)
│   │   ├── live/          GET /health, /bootstrap, /live-state                                      (Bogdan)
│   │   ├── locations/     Dijkstra + GET /locations/route                                           (Bogdan)
│   │   ├── queues/        POST /queues/report, effective queue rule                                 (Bogdan)
│   │   ├── wallet/        GET /wallet, POST /wallet/expenses                                        (Bogdan)
│   │   ├── news/          GET /news; store.py = news row helpers                                    (Bogdan)
│   │   ├── plans/         POST /plans, GET /plans/current                                           (Bogdan)
│   │   ├── organizer/     every /organizer endpoint, flash offers                                   (Bogdan)
│   │   ├── food/          GET /food/search (placeholder 503)                                        (Darius)
│   │   ├── lineup/        now playing / next favourite: AI tools only, no HTTP routes               (Darius)
│   │   └── transport/     next departures: AI tools only, no HTTP routes                            (Darius)
│   └── ai/
│       ├── router.py      POST /ai/chat, /ai/voice (placeholder 503)                                (Darius)
│       ├── load.py        routed load (AI-routed people per stand)                                  (Bogdan)
│       └── prompts/       intent prompt, phrasing templates, demo chips, safety guidance            (David)
├── scripts/smoke_gemini.py   Gemini check: npm run smoke:gemini
└── tests/                    npm test (no database needed: static data comes from shared/fixtures)
```

`lineup/` and `transport/` exist even though they have no endpoints yet: the contract keeps all ten module folders so `main.py` wires them the same way.

## Rules

- A module never imports another module's `service.py`. Cross-module data goes through `app.core.contracts` (`get_effective_queues()`, `get_active_offers()`, `services.news`, …).
- Static data comes from `app.core.pack.pack`, never a per-request query. Changing data comes from Supabase via `get_db()`.
- Every change that affects `/live-state` ends with `contracts.services.live_cache.invalidate()`.
- Errors: `raise ApiError(code, message, http_status, field=None, retry_after_seconds=None)`.
- Run with exactly **one** uvicorn worker. The clock and caches live in memory.

## Run

```bash
npm run setup          # once: backend/.venv + requirements
npm run dev:backend    # http://localhost:8000/api/v1/health  (Android emulator: http://10.0.2.2:8000)
npm test
```

## Deploy to Railway (G6) — live

**Live URL:** `https://stageflow-production-82afcae4.up.railway.app` (health: `/api/v1/health`). Project `authentic-delight`, service `StageFlow`, region **EU West (Amsterdam)**, close to the Supabase project in eu-north-1. Every push to `main` redeploys automatically.

Settings used. Railway no longer applies `railway.json` to new services (config-as-code is deprecated), so these are set by hand in the service's **Settings**:

| Setting | Value |
|---|---|
| Source → Root Directory | `/backend` |
| Source → Branch | `main` |
| Deploy → Custom Start Command | `uvicorn app.main:app --host 0.0.0.0 --port $PORT --workers 1` |
| Deploy → Healthcheck Path | `/api/v1/health` |
| Deploy → Serverless | **off** (the clock and caches live in memory) |
| Scale → Region / Replicas | EU West (Amsterdam), **1** replica |
| Networking → Public domain | generated, target port `8080` |

Set `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `GEMINI_API_KEY`, and `ORGANIZER_KEY` in Railway's **Variables** tab. For local development, copy `backend/.env.example` to `backend/.env` and fill in the values privately. Real environment files are ignored and must never be committed. Supabase secret keys belong only on the backend, never in `EXPO_PUBLIC_*` or `VITE_*` variables. If a key has been exposed, revoke it at its provider; deleting the file from Git does not remove older commits or copies.

Check after any deploy: `npm run smoke:api -- https://stageflow-production-82afcae4.up.railway.app` (everything PASS). If `/health` shows `"db":"fixture_fallback"`, the server couldn't reach Supabase and booted from the bundled fixture.
