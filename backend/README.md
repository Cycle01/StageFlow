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

## Deploy to Railway (G6)

`backend/railway.json` holds the start command, the health check and **1 replica**. `backend/.python-version` pins Python 3.12.

1. Railway → **New Project** → **Deploy from GitHub repo** → `Cycle01/StageFlow`. (Allow the Railway GitHub app access to the repo when asked.)
2. Service → **Settings**:
   - **Root Directory:** `backend`
   - **Branch:** `main`
   - **Networking → Generate Domain** (gives `https://<name>.up.railway.app`)
3. Service → **Variables** → **Raw Editor**: paste these lines with the values from `backend/.env`. Do **not** add `PORT`: Railway sets it.
   ```
   APP_ENV=demo
   CORS_ALLOW_ORIGINS=*
   SUPABASE_URL=
   SUPABASE_SERVICE_ROLE_KEY=
   ORGANIZER_KEY=
   GEMINI_API_KEY=
   GEMINI_MODEL=
   GEMINI_MODEL_FALLBACK=
   GEMINI_AUDIO_MIME=audio/mp4
   LLM_TOTAL_BUDGET_SECONDS=6.0
   ```
4. **Deploy**. When it's green, check `https://<name>.up.railway.app/api/v1/health` shows `"status":"ok"` and `"db":"ok"`.
5. Run `npm run smoke:api -- https://<name>.up.railway.app` from your laptop: everything must say PASS.
6. Share the URL: Pana sets `EXPO_PUBLIC_API_URL`, the organizer panel uses it as `VITE_API_URL`, and David uses it for QA. Record it in `docs/DECISIONS.md` (G6).

Every push to `main` redeploys. If `"db":"fixture_fallback"` shows in `/health`, the Supabase variables are wrong (the server booted from the bundled fixture instead).
