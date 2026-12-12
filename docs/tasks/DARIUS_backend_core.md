# Darius — Backend 1 (Food Engine & AI Orchestrator)

## 🌙 Night box, 12 Dec 2026: AI connected to transport, news, emergency (proposal, needs a MAP.md change via Bogdan)

- [x] Your `feat/ai-frontend` is integrated in Pana's working copy. `open_emergency` now opens the **emergency map**; safety cards also show "Exits & help on the map".

- [x] *(12 dec, Bogdan: already covered by the `transport_departures` card)* **Transport intent:** "how do I get to Constanța after Kronos" → use `transport` routes/departures + the set end time; reply with a `transport` card `{ route_id, departure_local, from_zone_id: "shuttle_hub", walking_minutes, alternatives[] }`.
- [x] *(12 dec, Bogdan: intent `news` + `news` card + `open_news`, MAP.md §6.6)* **News intent:** "anything new?" → latest `/news` items (and later the social feed) → `news` card `{ items: [{ id, source: "organizer"|"instagram"|"tiktok", text, url?, published_at }] }`.
- [x] *(12 dec, Bogdan: the safety card's `open_emergency` opens the emergency map; staff positions are live from `/live-state.staff`)* **Emergency intent:** any medical/safety message → `emergency` card with nearest first aid (already in the contract) **plus** `action: "open_emergency_map"`. The app then calls `openEmergencyMap()` (exits, medics, police, fire crews, stewards on the map). Never let the LLM invent locations: positions come from the pack.
- [ ] Keep walking minutes from the zone graph (the app's drawn walkway route only adds metres).


> ## ⚠️ Rewritten 12 Dec 2026: you start from zero on a smaller scope
>
> While you were offline, **Bogdan built and tested the whole backend core** to unblock the team. Everything below the "Done by Bogdan" table already exists and runs against the real Supabase. **Throw away any local `main.py` / `core/` you wrote** (or send it to Bogdan if it contains something the canonical core lacks). Your job is now only the food engine and the AI copilot, which are pure Python and testable against the fixtures.

> ## 🆕 Also new before you start (12 Dec 2026, afternoon)
>
> - **Real venue:** `MAP.md` now uses the real **NIBIRU festival park, Costinești**.
>   - Zone and POI names, coordinates, the 16 edges, walking minutes, the matrix, the reference paths and every §5 example number changed.
>   - **Ids did not.**
>   - `shared/fixtures/*.json` were regenerated from the new `MAP.md`, so your targets are the **current** `food_search_demo.json`, `ai_chat_demo.json` and `ai_voice_demo.json`. Old numbers you may remember (e.g. "9 min total") are wrong now: always read the fixture.
> - **Zone aliases (needed for the AI):**
>   - Display names are now e.g. `Nibiru Arena` (main_stage), `Central Plaza` (hydration_central), `Nibiru Central Stage` (trap_stage), `The Bus Music Spot` (electronic_tent).
>   - People will still say "main stage", "trap stage", "the tent", "food court", "first aid", "bus station" or "gate b".
>   - Your entity resolver must match the `zone_query` / `vendor_query` / `artist_query` text, after lowercasing and stripping diacritics, against: the new name, the zone id with `_` → space, and a small alias list (`main stage → main_stage`, `trap stage → trap_stage`, `electronic tent / the tent / bus → electronic_tent`, `hydration / water / plaza → hydration_central`, `food court west/north → food_west`, `food court east → food_east`, `first aid / medical → first_aid_north`, `entrance / main gate → main_entrance`, `bus station / shuttle → shuttle_hub`, `gate b / beach entrance / rideshare → gate_b`).
>   - Put the alias table in `ai/tools.py` (yours), not in `core/`.
> - **Demo step 3 is a near-tie** (`MAP.md` §8.5): the group request can rank **Veggie Lab East or Wrap & Roll West** first. The fixture shows one of them. Your ranker's tie-break rule (§6.4) decides, and both are accepted on stage.
> - **Simulation reference runs** in `MAP.md` §5.9 are marked pre-NIBIRU. Re-measure them once `ai/simulation.py` works and tell Bogdan the new numbers.
> - **The backend is deployed:** `https://stageflow-production-82afcae4.up.railway.app`. Your `/food/search`, `/ai/chat` and `/ai/voice` answer `503` there until Bogdan merges `feat/ai-engine`. Check any running backend with `npm run smoke:api -- <url>`.
> - The live DB still has the old layout until David re-seeds. Your tests don't use the DB (fixtures only), so this doesn't block you.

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

## How to start (at home, online)

1. **Get the code from GitHub:**
   ```bash
   git clone https://github.com/Cycle01/StageFlow.git && cd StageFlow    # or, in an existing clone: git fetch origin && git checkout main && git reset --hard origin/main
   git checkout -b feat/ai-engine
   ```
   If you have a local `main.py` / `core/` from before, don't merge it. Keep it in a separate folder, and tell Bogdan if it has something the pushed core lacks.
2. **Install and run:** `npm run setup` (creates `backend/.venv`, installs requirements, organizer-web deps), then `npm test`, then `npm run dev:backend` (port 8000). Copy `backend/.env.example` to the ignored `backend/.env` and configure local credentials privately; production uses Railway service variables.
3. **Check it works:** `curl -H "X-Demo-Persona: a1111111-1111-4111-8111-111111111111" localhost:8000/api/v1/bootstrap`. `/ai/chat` answers `503` until you replace `ai/router.py`.
4. **Gemini check:** `npm run smoke:gemini`. Both models pass G3. The fallback takes about 31 s with default thinking, so set the lowest thinking setting in `llm.py`.
5. **Test against the fixtures first**, no DB needed: `shared/fixtures/bootstrap.json` (every static table), `live_state.json` / `live_state_surge.json`, and `food_search_demo.json`, `ai_chat_demo.json`, `ai_voice_demo.json` (the exact outputs you must reproduce). Write pure functions over plain data, then wire them to the live services in one thin layer.
6. **Keep the AI working without Gemini:** with `GEMINI_API_KEY` empty, chips use the pre-parsed intents and free text uses `intent_rules.py`.

## The APIs you build on (already exist)

```python
from app.core import config, contracts          # constants (§6.1 names), services + models
from app.core.pack import pack                  # pack.vendors, pack.menu_items_for(vid), pack.zones, pack.zone_edges,
                                                # pack.pois, pack.performances, pack.artist(id), pack.transport_routes,
                                                # pack.transport_departures, pack.persona(id), pack.demo_prompt(id),
                                                # pack.safety_guidance  (all plain dicts, API shape of §5.2)
from app.core.auth import require_persona       # FastAPI dependency -> UUID
from app.core.errors import ApiError            # ApiError(code, message, http_status, field=None, retry_after_seconds=None)
from app.core.utils import utc_now, parse_ts, iso, rows   # shared time + supabase helpers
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

## Pushing your work

- Commit often on `feat/ai-engine` and `git push -u origin feat/ai-engine` at every checkpoint, even if only tests pass.
- Before each push: `git fetch origin && git rebase origin/main`, `npm test`, and the fence check above must print nothing.
- Tell Bogdan in chat. He reviews, merges to `main`, deploys, then tells Pana to switch `aiChat` / `aiVoice` to live.

## Must-not-break rules

- The LLM produces only the intent object. Every id, price, sum, time, feasibility decision and vendor choice is Python.
- Responses expose `llm_model_role` (`primary` / `fallback` / `none`), never a model ID. Model IDs only come from `config`.
- Festival clock for lineup and transport. Real UTC for every rolling window.
- Handlers using supabase-py are plain `def`. The two AI handlers are `async def` with `run_in_threadpool`.
- `contracts.py` is frozen. Changes only through the contract change process, via Bogdan.
