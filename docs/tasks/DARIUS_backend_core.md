# Darius — Backend 1 (Food Engine & AI Orchestrator)

> ## ⚠️ Rewritten 12 Dec 2026: you start from zero on a smaller scope
>
> You have had no internet, so **Bogdan built and tested the whole backend core** to unblock the team. Everything below the "Done by Bogdan" table already exists and runs against the real Supabase. **Throw away any local `main.py` / `core/` you wrote** (or send it to Bogdan if it contains something the canonical core lacks). Your job is now only the food engine and the AI copilot, which are pure Python and can be written and tested **fully offline**.

**MAP.md role:** Agent 2 (reduced) · **Branch:** `feat/ai-engine` (new name, created from `main` after the core commit)
**Read first:** `MAP.md` §3.4 (contracts), §4.3 (graph), §5.4–§5.6 (food search, chat, voice), §6 (constants, tools, solver, ranker, intent, cards, planner, phrasing), boot prompt §9.2. Overview: [ARCHITECTURE.md §3](../ARCHITECTURE.md#3-backend-architecture).

## Done by Bogdan (do not rewrite; ask him for changes)

| What | Where | Status |
|---|---|---|
| Wave 0: root `package.json` (§8.1 scripts), `.gitignore`, `scripts/py.mjs`, `scripts/setup.mjs`, `requirements.txt`, `Procfile`, `.env.example` | root, `backend/` | ✅ |
| `core/contracts.py` (exactly §3.4), `config.py` (every §6.1 constant), `auth.py`, `errors.py` (§5.8), `db.py` | `backend/app/core/` | ✅ |
| `core/pack.py` (festival pack, loaded once, falls back to `shared/fixtures/bootstrap.json`), `clock.py` (ClockService), `cache.py` (LiveCache + `state_version`) | `backend/app/core/` | ✅ |
| `main.py`: all routers under `/api/v1`, CORS, gzip, `contracts.services` wired once | `backend/app/main.py` | ✅ |
| `GET /health`, `/bootstrap`, `/live-state`: identical to `bootstrap.json` field for field (checked against the real DB) | `modules/live/` | ✅ |
| Dijkstra + `GET /locations/route`: all 100 pairs + the 4 reference paths pass | `modules/locations/service.py`, `tests/test_core_dijkstra.py` | ✅ |
| `RoutedLoadService`: routed load (latest event per actor, 10 real min), `record_recommendation`, `project_queue`, `load_level` | `ai/load.py`, `tests/test_core_clock.py` | ✅ (only `simulate_groups` waits for you, see Wave 3) |
| Queues, wallet, news, plans, organizer (Bogdan's own modules) | `modules/{queues,wallet,news,plans,organizer}/` | ✅ |
| Shared fixtures + walking matrix, `demo_prompts.json` with the 9 pre-parsed intents, `safety_guidance.json` | `shared/fixtures/`, `ai/prompts/` | ✅ |
| **Gate G3** (`backend/scripts/smoke_gemini.py`): both chips parse on both models | | ✅ primary `gemini-3.5-flash-lite` ~1 s · fallback `gemini-3.8-flash` **~31 s** with default thinking |
| Gate G4 (audio) | | ⏳ waiting for Pana's `.m4a` clip |
| Gate G6 (Railway deploy) | | Bogdan |
| Placeholders that answer `503 upstream_unavailable` until your code replaces them | `modules/food/router.py`, `ai/router.py` | yours to replace |

48 backend tests pass (`npm test`).

## Your fence (new)

- ✅ You may edit: `backend/app/ai/**` **except** `ai/load.py` and `ai/prompts/**` · `backend/app/modules/{food,lineup,transport}/**` · `backend/tests/test_core_{solver,ranker,ai,planner}.py`.
- ❌ Never edit: `backend/app/main.py`, `backend/app/core/**`, `backend/app/modules/{live,locations,queues,wallet,news,plans,organizer}/**`, `ai/load.py`, `ai/prompts/**`, `requirements.txt`, `mobile/**`, `organizer-web/**`, `shared/**`, `docs/**`. Need a change there (a new dependency, a config constant, a core helper)? Message Bogdan.
- Fence check before every handover (must print nothing):
  ```bash
  git diff --name-only origin/main...HEAD | grep -vE '^backend/(app/ai/|app/modules/(food|lineup|transport)/|tests/test_core_(solver|ranker|ai|planner)\.py)' | grep -vE '^backend/app/ai/(load\.py|prompts/)'
  git diff --name-only origin/main...HEAD | grep -E '^backend/app/ai/(load\.py|prompts/)'
  ```

## Working offline: how to start

1. **Get the repo from Bogdan without internet.** He runs `git bundle create stageflow.bundle main` and sends you the file (USB, Bluetooth, WhatsApp). You run:
   ```bash
   git clone stageflow.bundle stageflow && cd stageflow && git checkout -b feat/ai-engine
   ```
   (If you already have a clone: `git fetch ../stageflow.bundle main:refs/remotes/bundle/main && git rebase bundle/main`.)
2. **Python env (needs no DB):** `npm run setup`, or `py -3.12 -m venv backend/.venv` and `backend/.venv/Scripts/pip install -r backend/requirements.txt` (pip needs internet once; ask Bogdan for a wheel folder if you have none: `pip download -r requirements.txt -d wheels`).
3. **Everything you need is in the fixtures**, no Supabase required: `shared/fixtures/bootstrap.json` holds every static table (vendors, menu, zones, edges, lineup, transport), `live_state.json` / `live_state_surge.json` the two queue states, `food_search_demo.json`, `ai_chat_demo.json`, `ai_voice_demo.json` the exact outputs you must reproduce.
4. Write pure functions that take plain data (`pack`-shaped dicts, `EffectiveQueue`, `RoutedLoad`) and test them against the fixtures. Wiring them to the live services is one thin layer.
5. **Gemini needs internet.** Write `ai/llm.py` offline. Bogdan runs it against the real models when you hand it over. Until then the orchestrator must work end to end with `GEMINI_API_KEY` empty: chips use the pre-parsed intents, free text uses `intent_rules.py`.

## The APIs you build on (already exist)

```python
from app.core import config, contracts          # constants (§6.1 names), services + models
from app.core.pack import pack                  # pack.vendors, pack.menu_items_for(vid), pack.zones, pack.zone_edges,
                                                # pack.pois, pack.performances, pack.artist(id), pack.transport_routes,
                                                # pack.transport_departures, pack.persona(id), pack.demo_prompt(id),
                                                # pack.safety_guidance  (all plain dicts, API shape of §5.2)
from app.core.auth import require_persona       # FastAPI dependency -> UUID
from app.core.errors import ApiError            # ApiError(code, message, http_status, field=None, retry_after_seconds=None)
from app.modules.locations.service import route, walking_minutes   # route(a, b) -> (minutes, [zone ids])

contracts.get_festival_now()                    # FestivalClock (festival clock for lineup/transport)
contracts.get_effective_queues()                # {vendor_id: EffectiveQueue}
contracts.get_active_offers()                   # [ActiveOffer]
contracts.services.routed_load.get_routed_load(exclude_actor_key=actor)   # {vendor_id: RoutedLoad}
contracts.services.routed_load.record_recommendation(vendor_id, group_size, actor_key, persona_id, "ai_chat")
contracts.services.live_cache.invalidate()      # call after record_recommendation
from app.ai.load import project_queue, load_level   # §6.4 formula, already tested
```

## Wave 1 `[P0]`: food engine (pure, test-first)

- [ ] `tests/test_core_solver.py` and `tests/test_core_ranker.py` first: every worked case of §6.3 / §6.4, plus `food_search_demo.json` reproduced exactly.
- [ ] `ai/solver.py`: group budget + dietary + allergen + deadline feasibility (§6.3), offer prices `price * (100 - p) // 100`, `null` allergens never become `[]`.
- [ ] `ai/ranker.py`: `rank_food_options` (§6.4), near-tie hash, `skipped_surging`, max 2 food cards.
- [ ] `modules/food/router.py` (replace the placeholder) + `schemas.py` + `service.py`: `GET /food/search` reproduces `food_search_demo.json`.

## Wave 2 `[P0]`: AI copilot

- [ ] `ai/intent_rules.py`: deterministic RO/EN parser (§6.5 table), also the Emergency parser.
- [ ] `ai/llm.py`: the **only** importer of `google-genai`. One call, JSON only, temperature 0, **lowest thinking setting** (the fallback model takes ~31 s with default thinking, so without it the hedge never wins). Audio inline with `GEMINI_AUDIO_MIME`.
- [ ] `ai/orchestrator.py`: chip path (`pack.demo_prompt(id)["intent"]`, no LLM) → rules parser → LLM with 2 s hedge and 6 s wall (§6.5) → entity resolution → tools (§6.2) → cards (§6.6) → `phrasing.py` (§6.8, templates in `ai/prompts/phrasing_*.json` from David).
- [ ] `modules/lineup/service.py`, `modules/transport/service.py`: now playing / next favourite / next departures as tool functions (festival clock). Their routers stay empty.
- [ ] `ai/router.py` (replace the placeholder) + `ai/schemas.py`: `POST /ai/chat` reproduces `ai_chat_demo.json`. `POST /ai/voice` (multipart, `VOICE_MAX_BYTES`, `VOICE_MAX_SECONDS`) reproduces `ai_voice_demo.json`. Always `200` with deterministic content when the LLM fails.
- [ ] Every food answer calls `record_recommendation` then `live_cache.invalidate()`, so the organizer panel shows routed people.

## Wave 3

- [ ] `[P0]` Emergency mode path, latency log per stage, fallback hardening.
- [ ] `[P1]` `ai/planner.py` (`build_plan`, `plan` card, §6.7).
- [ ] `[P1]` `ai/simulation.py` with `run(groups: int, service) -> SimulationSummary`: fire synthetic groups through your ranker and `service.record_recommendation(..., source="simulation")`. `ai/load.py` already imports it, and the organizer's Simulate button starts working the moment the file exists.

## Handover (every checkpoint, even if only tests pass)

1. **Phone hotspot** → `git push origin feat/ai-engine`. Best.
2. **Git bundle:** `git bundle create darius.bundle main..feat/ai-engine`, send it to Bogdan, who runs `git fetch darius.bundle feat/ai-engine:feat/ai-engine` and pushes it.
3. **Zip** of `backend/app/ai/`, `backend/app/modules/{food,lineup,transport}/` and your test files, as a last resort.

Bogdan reviews, runs the live Gemini check, merges, deploys. Then he tells Pana to switch `aiChat` / `aiVoice` to live.

## Must-not-break rules

- The LLM produces only the intent object. Every id, price, sum, time, feasibility decision and vendor choice is Python.
- Responses expose `llm_model_role` (`primary` / `fallback` / `none`), never a model ID. Model IDs only come from `config`.
- Festival clock for lineup and transport. Real UTC for every rolling window.
- Handlers using supabase-py are plain `def`. The two AI handlers are `async def` with `run_in_threadpool`.
- `contracts.py` is frozen. Changes only through the contract change process, via Bogdan.
