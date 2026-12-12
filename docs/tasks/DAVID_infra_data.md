# David — Infra & Data (Supabase, Google AI Studio, Fixtures, Prompts, QA)

**MAP.md role:** Agent 4 — Data, Fixtures, Prompts, QA & Demo Ops, plus the Lead's infra setup · **Branch:** `feat/data`
**Read first:** `MAP.md` §2.10 (env), §4 (full DDL, coordinates, graph, seed), §5 (fixture shapes), §6.5 + §6.8 (intent + phrasing), §8.2 (G5), boot prompt §9.4. Overview: [ARCHITECTURE.md §3.3, §5](../ARCHITECTURE.md).

## Your fence

- ✅ You may edit: `supabase/**`, `shared/fixtures/**`, `backend/app/ai/prompts/**`, `docs/**` (not `ARCHITECTURE.md` / `tasks/` without the Lead), `README.md`.
- ❌ Never edit anything else.
- Fence check before every merge (must print nothing):
  ```bash
  git diff --name-only origin/main...HEAD | grep -vE '^(supabase/|shared/fixtures/|backend/app/ai/prompts/|docs/|README\.md)'
  ```
- Local smoke: `python -m json.tool` on every fixture; re-run both SQL files on a scratch schema.

## Right now — infra setup (in parallel, unblocks Darius) `[P0]`

### Supabase
- [ ] Create the Supabase project (region close to Romania, e.g. EU Central).
- [ ] Apply `supabase/migrations/0001_schema.sql` = the DDL of §4.1 **verbatim**. RLS enabled, no policies.
- [ ] Apply `supabase/seed/0002_seed_static.sql` = every row of §4.2–§4.4 (POIs, artists, performances, favourites, all 39 menu items, routes, all 36 departures, seed news). Departure times: local `Europe/Bucharest` minus 3 h, stored as UTC.
- [ ] **Gate G5** — row counts must match: zones 10 · edges 16 · POIs 14 · artists 11 · performances 11 · vendors 12 · menu items 39 · routes 4 · departures 36 · personas 3 · favorites 7 · seed news 2 · demo_clock 1 · festival_meta 1.
- [ ] Send `SUPABASE_URL` + `SUPABASE_SERVICE_ROLE_KEY` to Darius **privately** (DM, not the repo, not a public channel). The anon key is not needed.

### Google AI Studio (Gemini)
- [ ] Create an API key in Google AI Studio on a project with billing/quota that can take demo traffic.
- [ ] Check the key can call the two models in `backend/.env.example` (`GEMINI_MODEL`, `GEMINI_MODEL_FALLBACK`); if a model ID isn't available, tell Darius which ones are.
- [ ] Send `GEMINI_API_KEY` to Darius privately. Darius puts it in his local `.env` and the Railway env.

> Never commit any key. If a key leaks into git history, rotate it immediately.

## Wave 0 — H0–H1 `[P0]` (unblocks Pana)

- [ ] `shared/fixtures/bootstrap.json` — exactly the JSON of §5.2, every seed row.
- [ ] `shared/fixtures/live_state.json` — the live object embedded in bootstrap (§5.3 baseline).
- [ ] `docs/DECISIONS.md` — D-01 (Expo SDK 58), D-02 (template phrasing, single LLM intent call), D-03 (smoke gate results G1–G6 as people report them).

## Wave 1 — H1–H6 `[P0]`

- [ ] Remaining fixtures: `live_state_surge.json`, `food_search_demo.json` (§5.4), `ai_chat_demo.json` (§5.5), `ai_voice_demo.json` (§5.6), `wallet_demo.json` (§5.9), `walking_matrix.json` (§4.3), `error_envelope.json` (§5.8). Nothing abbreviated.
- [ ] `backend/app/ai/prompts/`: `intent_system.md` (output only the §6.5 intent JSON, never ids or computed numbers, copy budget numbers exactly, RO or EN input), `intent_schema.json`, `demo_prompts.json` (9 chips, each with a pre-parsed intent), `phrasing_ro.json` + `phrasing_en.json` (exact keys/texts of §6.8), `safety_guidance.json`. No model IDs anywhere.
- [ ] `supabase/seed/0003_reset_baseline.sql` — SQL equivalent of Demo Reset (§5.9).

## Wave 2 — H6–H12 `[P0]`

- [ ] `docs/QA_CHECKLIST.md` and QA pass 1 against the deployed backend (curl per endpoint).
- [ ] Run 20 RO/EN utterances through `/ai/chat`; fix prompts.
- [ ] Fixture drift check (backend responses vs fixtures, field for field).
- [ ] `docs/DEMO_RUNBOOK.md` draft (§8.5 + rehearsal notes).

## Wave 3 — H12–H18 `[P0]`

- [ ] Full QA matrix on two phones, offline checks.
- [ ] Rehearsal 1 at H16; publish the ranked bug list for the team.

## Wave 4 — H18–H24 `[P0]`

- [ ] Maintain the ranked P0 bug list during H18–H20.
- [ ] H20–H23: four timed rehearsals with Bogdan; record the backup screen-capture video after the first clean run.

## Must-not-break rules

- Coordinates, ids, prices, dietary tags, throughput values and persona UUIDs are frozen (§4).
- Unknown allergens are SQL `NULL` / JSON `null`, never `[]`. Every vegan item is also tagged vegetarian.
- `shared/fixtures` is the source of truth; when a contract change lands, update fixtures in the same hour.
