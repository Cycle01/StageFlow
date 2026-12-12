# NEED.md — what Bogdan needs from each person (12 Dec 2026)

Bogdan (Lead) has pushed the whole backend core to `main`. See "What's on `main` now" at the bottom. To finish the demo, these are the open asks, most urgent first. Reply in team chat when one is done and tick it here in your next push.

## David — database, prompts, QA

- [x] **Push your Supabase work** (`supabase/migrations/0001_schema.sql`, `supabase/seed/0002_seed_static.sql`, `supabase/seed/0003_reset_baseline.sql`). **Pull first** (`git pull --rebase origin main`): `main` now has `shared/`, `backend/` and root files, and you touch none of them, so there are no conflicts.
- [x] **Don't rename anything in the schema.** The backend now reads these exact names, verbatim from MAP §4.1:
  - every static table, including `festival_meta` and `persona_favorite_artists.priority`
  - `demo_clock` row `id = 1`
  - `queue_reports.reporter_key`
  - `organizer_overrides.cleared_at`
  - `flash_offers.deactivated_at`
  - `news_items.is_seed`
  - `ai_recommendation_events.actor_key`
  - `plans.persona_id` (unique)
  
  Any change goes through the contract process, as a new migration `0004_…`.
- [x] **Keep the seed ids** of MAP §4.4: vendor, zone and POI ids, and the 3 persona UUIDs. Auth accepts only the persona ids found in the DB.
- [ ] **Tell the team before you re-run the schema or seed** on the shared project. The live DB is already seeded (12 vendors, 3 personas, 2 news, 1 clock row, 6 wallet rows) and the backend is reading it.
- [ ] **Fixtures are already done.** Bogdan generated all 9 from MAP.md into `shared/fixtures/` (Track 2). Don't recreate them: review them, and if one disagrees with your seed, fix it in place and say so in chat.
- [x] **Prompts, still yours** (`backend/app/ai/prompts/`): `intent_system.md`, `intent_schema.json`, `phrasing_ro.json`, `phrasing_en.json`. Darius needs them for the AI. `demo_prompts.json` (9 chips + pre-parsed intents) and `safety_guidance.json` already exist: review them, and edit if needed.
- [ ] **QA with one command (new):** `npm run smoke:api -- <backend URL>` runs your curl checklist (§2 of `QA_CHECKLIST.md`): health, bootstrap counts, live-state, wallet, news, plans, route and the error envelopes. Add `--write` for reset → report → cooldown → surge → offer → voucher → reset. Only use `--write` when nobody is rehearsing, because it changes the shared DB. Use it for QA pass 1 as soon as Bogdan shares the Railway URL. Until then, run it against `http://127.0.0.1:8000` with `npm run dev:backend`.
- [ ] **Record G6** in `docs/DECISIONS.md` (URL + date) once Bogdan posts the Railway URL. Add `npm run smoke:api` to `QA_CHECKLIST.md` §2 as the quick version of the curl list.
- [x] **G5 numbers** in `docs/DECISIONS.md` (D-03). Also add the Gemini result: G3 passed (G3 row added by Bogdan). Primary `gemini-3.5-flash-lite` takes about 1 s; fallback `gemini-3.8-flash` takes about 31 s with default thinking.

## Pana — mobile

- [ ] **A 3–5 s `.m4a` voice clip recorded on the phone** (G2), sent to Bogdan. That unlocks the Gemini audio test (G4). Without it, voice gets cut.
- [ ] **Read the new specs**: `docs/tasks/PANA_frontend.md` (top section) and `docs/frontend/{LIVE,MAP,AI,WALLET}_TAB.md`.
- [ ] Copy `shared/fixtures/*.json` into `mobile/mocks/` with `mobile/scripts/sync-fixtures.mjs` (§3), and build on mocks.
- [ ] **Tell Bogdan when you're ready for the real URL.** These endpoints are ready on the real DB, so you can switch them to `live` straight away:
  - `bootstrap`, `liveState`, `queuesReport`
  - `wallet`, `walletExpenses`, `plans`, `news`
  
  Keep `aiChat` and `aiVoice` on mocks.
- [ ] Report any field that differs from the mock (endpoint, field, expected vs. got). The API must match the fixtures exactly, so any difference is a backend bug.

## Darius — food engine + AI

- [ ] **Read your rewritten file**: `docs/tasks/DARIUS_backend_core.md`. You start from zero on a smaller scope: solver, ranker, `/food/search`, the AI pipeline, planner, simulation.
- [ ] **Get the repo from GitHub**: `git clone https://github.com/Cycle01/StageFlow.git` (or `git fetch origin && git reset --hard origin/main` in an old clone). Then `git checkout -b feat/ai-engine`, `npm run setup`, `npm test`.
- [ ] **Don't send any `main.py` or `core/`**, unless it has something the pushed core lacks. Say what it is in chat.
- [ ] **Push `feat/ai-engine` at every checkpoint** (rebase on `origin/main` first) and tell Bogdan in chat.
- [ ] **First deliverable**: `test_core_solver.py` + `test_core_ranker.py` passing against `shared/fixtures/food_search_demo.json`.

## Whole team

- [ ] **Hosting (G6)**: whoever has the Railway (or Render) account, invite Bogdan, or deploy `backend/` with the `Procfile` and the env vars from `backend/.env`. Bogdan then shares `https://…/api/v1/health`.
- [ ] Pull `main` before you start working: `git pull --rebase origin main`.

## What's on `main` now (by Bogdan)

| Area | Status |
|---|---|
| Root: `package.json` (`npm run setup`, `dev`, `dev:backend`, `dev:organizer`, `test`, `smoke:gemini`), `scripts/`, `.gitignore` | ✅ |
| Backend core: contracts, config, auth, errors, db, pack, clock, cache, `main.py` | ✅ runs on the real Supabase |
| `GET /health`, `/bootstrap`, `/live-state`, `/locations/route` | ✅ `/bootstrap` matches `bootstrap.json` field for field |
| Queues, wallet, news, plans, organizer endpoints (all of Bogdan's module) | ✅ tested live: report, cooldown, surge, offer, broadcast, voucher, expense, plan, clock, reset |
| Routed load (AI-routed people in `/live-state`) | ✅ (simulation waits for Darius) |
| `/food/search`, `/ai/chat`, `/ai/voice` | ⏳ answer `503` until Darius's code lands |
| Organizer panel (`organizer-web/`, `npm run dev:organizer`) | ✅ |
| `shared/fixtures/` (9 files) + `walking_matrix.json` | ✅ |
| Page specs for mobile (`docs/frontend/`) | ✅ |
| Tests | ✅ 48 passing (`npm test`) |

Run it locally: `npm run setup`, then `npm run dev`. The backend serves on `:8000` and the organizer panel on `:5173`. The Android emulator reaches the backend at `http://10.0.2.2:8000`.
