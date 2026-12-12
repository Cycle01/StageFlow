# Darius — Backend 1 (Core, Graph & AI Orchestrator)

**MAP.md role:** Agent 2 — Backend Core, Graph & AI Orchestrator · **Branch:** `feat/backend-core`
**Read first:** `MAP.md` §2.8–§2.10, §3 (fence + `contracts.py`), §4 (schema, graph), §5 (API), §6 (constants, tools, solver, ranker, intent, cards), §8, boot prompt §9.2. Overview: [ARCHITECTURE.md §3](../ARCHITECTURE.md#3-backend-architecture).

## Your fence

- ✅ You may edit: `backend/app/main.py`, `backend/app/core/**`, `backend/app/modules/{live,lineup,locations,food,transport}/**`, `backend/app/ai/**` **except** `prompts/`, `backend/scripts/**`, `backend/tests/test_core_*.py`, `backend/requirements.txt`, `backend/Procfile`, `backend/.env.example`. Wave 0 only: root `package.json`, `.gitignore`, and stubs for Bogdan's five modules.
- ❌ Never edit (after Wave 0): `backend/app/modules/{queues,wallet,news,plans,organizer}/**`, `backend/app/ai/prompts/**`, `mobile/**`, `organizer-web/**`, `supabase/**`, `shared/**`, `docs/**`.
- Fence check before every merge (both must print nothing):
  ```bash
  git diff --name-only origin/main...HEAD | grep -vE '^(backend/app/main\.py|backend/app/core/|backend/app/modules/(live|lineup|locations|food|transport)/|backend/app/ai/|backend/scripts/|backend/tests/test_core_|backend/requirements\.txt|backend/Procfile|backend/\.env\.example)'
  git diff --name-only origin/main...HEAD | grep '^backend/app/ai/prompts/'
  ```
- Local smoke: `pytest backend/tests -q` and `python -c "import app.main"` in `backend/`.
- Bogdan asks you for any new Python dependency; you add it to `requirements.txt`.

## Depends on

| What | From | When |
|---|---|---|
| `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, schema + seed applied (G5) | David | H0–H1 |
| `GEMINI_API_KEY` (Google AI Studio) | David | H0 |
| `.m4a` clip from G2 | Pana | H0–H1 |
| Fixtures (`bootstrap.json`, `live_state.json`, `food_search_demo.json`, `ai_chat_demo.json`, `ai_voice_demo.json`) | David | H1–H6 |
| `ai/prompts/*` (intent system prompt, schema, phrasing RO/EN, demo prompts, safety guidance) | David | by H6 |

**Others wait on you:** your Wave 0 commit unblocks Bogdan (module stubs) and everyone's branches; your deployed URL (G6) unblocks Pana and Bogdan's panel.

## Wave 0 — H0–H1 `[P0]` — the only direct commit to `main`

- [ ] Root `package.json` with the exact script names of §8.1 (`setup`, `dev`, `dev:backend`, `dev:organizer`, `dev:mobile`, `dev:mobile:tunnel`, `test`, `smoke:gemini`), `.gitignore` (ignore every `.env`).
- [ ] Backend skeleton: `requirements.txt`, `Procfile`, `.env.example` exactly as §2.10.
- [ ] `core/contracts.py` exactly as §3.4.
- [ ] `core/config.py` with every constant of §6.1; model IDs only here + env.
- [ ] `core/auth.py` (`require_persona`, `require_organizer`, `require_persona_or_organizer`), `core/errors.py` (envelope §5.8), `core/db.py` (supabase-py singleton).
- [ ] `main.py`: app factory, CORS, gzip, all 10 module routers + `app.ai.router.router`, assigns `contracts.services` once.
- [ ] Stub `router.py` / `schemas.py` / `service.py` for `queues`, `wallet`, `news`, `plans`, `organizer` that satisfy the protocols with baseline data, using the fixed class names `QueueService`, `OfferService`, `NewsService`.
- [ ] Make sure `npm run dev` / `npm run dev:backend` serve on port 8000, so Pana's Android emulator reaches the local backend at `http://10.0.2.2:8000` (§8.1.1).
- [ ] Push to `main`, tell the team, then create `feat/backend-core`.
- [ ] **Gate G3:** `scripts/smoke_gemini.py` gets valid intent JSON for both chips' texts from both model IDs; print latency.
- [ ] **Gate G4:** Pana's G2 clip transcribed by at least one model with `audio/mp4`, `audio/m4a` or `audio/aac`; set `GEMINI_AUDIO_MIME`.
- [ ] **Gate G6:** create the Railway (or Render) project, set env vars, `/api/v1/health` answers on the public HTTPS URL **by H2**. Share the URL with Pana and Bogdan.

## Wave 1 — H1–H6

- [ ] `[P0]` `core/pack.py` festival pack loader (static tables once at startup), `core/clock.py` `ClockService`, `core/cache.py` `LiveCache` (1 s TTL + `invalidate`).
- [ ] `[P0]` Real `GET /bootstrap` and `GET /live-state` (+ `/health`), matching `bootstrap.json` / `live_state.json` field for field.
- [ ] `[P0]` Dijkstra (`locations`), solver (§6.3), `rank_food_options` (§6.4), `ai/load.py` `RoutedLoadService`. Make the worked test cases of §6.4 pass **first** (`test_core_ranker.py`, `test_core_solver.py`, `test_core_dijkstra.py`, `test_core_clock.py`).
- [ ] `[P0]` `GET /food/search` reproduces `food_search_demo.json`.
- [ ] `[P1]` `GET /locations/route`.

**M1 (H6):** deployed backend serves real `/bootstrap` and `/live-state`; a curl surge (Bogdan's endpoint) changes `/live-state`.

## Wave 2 — H6–H12 `[P0]`

- [ ] Orchestrator: chip path (pre-parsed intents, no LLM), `intent_rules.py` RO/EN rules parser, LLM intent call with hedge at 2 s and 6 s total wall (§6.5), entity resolution, tools (§6.2), `phrasing.py` from templates (§6.8).
- [ ] `POST /ai/chat` matching `ai_chat_demo.json`; returns 200 with deterministic content when the LLM fails.
- [ ] Recommendation events + routed load visible in `/live-state`.
- [ ] `POST /ai/voice` (multipart `audio`, limits `VOICE_MAX_BYTES` / `VOICE_MAX_SECONDS`) matching `ai_voice_demo.json`.

**M2 (H12):** ask → surge + offer → ask again works end to end on a phone.

## Wave 3 — H12–H18

- [ ] `[P0]` Emergency rules path, error-envelope audit, latency logging per stage, hardening of fallbacks.
- [ ] `[P1]` Planner (`build_plan`, `plan` card), `simulate_groups` (Bogdan's simulate button calls it).

## Wave 4 — H18–H24

- [ ] P0 fixes only. **H21: final deploy**, verify `/health`, no deploys afterwards.

## Must-not-break rules

- Uvicorn runs with **exactly one worker**.
- `ai/llm.py` is the only importer of `google-genai`. Responses expose `llm_model_role` (`primary`/`fallback`/`none`), never a model ID.
- The LLM produces only the intent object. Every id, price, sum, time, feasibility decision and vendor choice is Python.
- Festival clock for lineup/transport; real UTC for all rolling windows.
- Handlers using supabase-py are plain `def`; the two AI handlers are `async def` with `run_in_threadpool`.
- `contracts.py` is frozen after Wave 0; changes only through the contract PR process.
