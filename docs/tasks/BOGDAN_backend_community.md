# Bogdan — Backend 2 (Community Backend & Organizer Web) + Lead

## 🌙 Night box, 12 Dec 2026

- [x] **Blocker:** Railway serves a build from before Darius's merge (`/ai/chat` → 503 "The AI copilot is not deployed yet.", text that is no longer in `main`). Redeploy and smoke-test.
- [x] Merge `feat/ai-frontend`; Pana's uncommitted copy already includes it plus the map/layout work.

- [x] Review Pana's map rework (`docs/MAP_UPDATE_2026-12-12.md`) before it is committed; it adds `expo-screen-orientation` and sets `app.json` orientation to `default`.
- [x] **Social feed** for the app and the AI: posts from the official @nibiru.universe (Instagram) and @nibiru (TikTok). Use organizer-curated posts in the panel or an official API; no scraping. Proposed shape: `GET /news?include=social` items with `source`, `url`, `image_url`, `published_at`.
- [x] **Emergency staff positions:** fire crews, stewards, help desks editable in the organizer panel (x, y on the 0..1000 grid) → in `/live-state` or `/bootstrap`. The app uses demo positions until then (`mobile/data/emergencyStaff.ts`).
- [x] **Emergency broadcast** button in the organizer panel → every phone opens the map in emergency mode.
- [x] MAP.md contract changes for Darius's transport/news/emergency cards (see his night box).


**MAP.md role:** Agent 3 — Community Backend & Organizer Web, plus Team Lead · **Branch:** `feat/organizer`
**Read first:** `MAP.md` §2.2–§2.5 (tokens, thresholds), §3 (fence + `contracts.py` seam rules), §4.1 (dynamic tables), §5.1, §5.7–§5.9 (your payloads), §6.1 (effective queue rule), §8, boot prompt §9.3. Overview: [ARCHITECTURE.md §2.2, §3.2](../ARCHITECTURE.md).

## ⚠️ Core takeover (12 Dec 2026): you now own the backend core

Darius was offline, so you built the core. He now works only on the food engine + AI copilot ([DARIUS_backend_core.md](DARIUS_backend_core.md), rewritten from zero).

- [x] Wave 0: root `package.json` (§8.1 scripts), `scripts/py.mjs`, `scripts/setup.mjs`, `.gitignore`, `backend/requirements.txt`, `Procfile`, `.env.example`.
- [x] `core/`: contracts (exactly §3.4), config (all §6.1 constants), auth, errors (§5.8), db, pack (fixture fallback), clock, cache.
- [x] `main.py` with all routers + `contracts.services` wiring.
- [x] `live` module: `/health`, `/bootstrap`, `/live-state`. `/bootstrap` checked against `bootstrap.json` on the real DB (static part identical).
- [x] Dijkstra + `/locations/route` (`tests/test_core_dijkstra.py`: 100 pairs + 4 reference paths).
- [x] `ai/load.py` RoutedLoadService (real reads/writes; `simulate_groups` waits for Darius's `ai/simulation.py`).
- [x] Placeholders `food/router.py`, `ai/router.py` (503) for Darius to replace. Empty `lineup` / `transport` routers.
- [x] Shared fixtures (`shared/fixtures/*.json` from MAP.md) + `ai/prompts/demo_prompts.json` (9 pre-parsed intents) and `safety_guidance.json`.
- [x] G3: `backend/scripts/smoke_gemini.py` passes on both models (fallback slow: ~31 s with default thinking).
- [x] 48 backend tests pass (`npm test`).
- [x] Commit the core to `main` (the one allowed direct commit) and push it (`ee8c902`).
- [x] G6: deployed on Railway: `https://stageflow-production-82afcae4.up.railway.app` (EU West, smoke test 11/11). Share it with Pana and David.
- [x] NIBIRU venue: `MAP.md` updated (3D map session + Gemini), fixtures regenerated (`npm run fixtures:regen`), David and Darius briefed.
- [ ] Restart Railway after David re-seeds (`0004_nibiru_layout.sql`); `npm run smoke:api` must show no WARN.
- [ ] G4: run `npm run smoke:gemini -- clip.m4a` once Pana sends the clip; set `GEMINI_AUDIO_MIME`, or `VOICE_ENABLED=false`.
- [ ] Review Darius's `feat/ai-engine` pushes, merge, deploy, then tell Pana to flip `aiChat` / `aiVoice` to live.

Extended fence (now permanent unless the team decides otherwise): `backend/app/main.py`, `backend/app/core/**`, `backend/app/modules/{live,locations}/**`, `backend/app/ai/load.py`, `backend/scripts/**`, `backend/tests/{conftest,test_core_dijkstra,test_core_clock}.py`, root `package.json` / `scripts/` / `.gitignore`, `backend/requirements.txt`, `backend/Procfile`, `backend/.env.example`. Contract changes and new dependencies now come to you.

## Your fence

- ✅ You may edit: `backend/app/modules/{queues,wallet,news,plans,organizer}/**`, `backend/tests/test_community_*.py`, `organizer-web/**`.
- ❌ Never edit: `backend/app/main.py`, `backend/app/core/**`, `backend/app/ai/**`, `backend/requirements.txt`, `mobile/**`, `supabase/**`, `shared/**`, `docs/**`.
- Dependencies and `contracts.py` changes are yours now (see the takeover section).
- Fence check before every merge (must print nothing):
  ```bash
  git diff --name-only origin/main...HEAD | grep -vE '^(backend/app/modules/(queues|wallet|news|plans|organizer)/|backend/tests/test_community_|organizer-web/)'
  ```
- Local smoke: `pytest backend/tests -q`, `python -c "import app.main"` in `backend/`, `npm run build` in `organizer-web/`.

## Depends on

| What | From | When |
|---|---|---|
| Wave 0 bootstrap commit | you (done locally, commit pending) | now |
| Supabase schema + seed (dynamic tables exist) | David | H0–H1 |
| Deployed backend URL (`VITE_API_URL`) | you (G6) | now |
| `ai/simulation.py` for the Simulate button | Darius | Wave 3 |

## Lead duties

- [x] H0: `MAP.md` committed (done with this commit), make sure everyone has repo access.
- [x] H0: confirm David has created Supabase + Gemini keys and env values reached Darius. Keep credentials in ignored local environment files and Railway variables; revoke any credentials previously committed to Git.
- [ ] Own contract changes: proposals in chat with exact diff → all four ack → you commit a `contract: <summary>` PR.
- [ ] Run the checkpoint merges (C0–C6) and check M1 (H6) and M2 (H12).
- [ ] **H14 cut decision** (5 min): cut P1 in the order listed in [README](README.md#timeline-hours-from-start-83) if behind.
- [ ] **C7 (H20) code freeze**: after this only you merge, only fixes for a failed rehearsal step.
- [ ] H20–H23 rehearsals with David; H23 phones charged, DND on, brightness max, hotspot tested, Reset pressed.

## Wave 0 — H0–H1 `[P0]`

- [x] Organizer scaffold: React + Vite + Tailwind + TypeScript in `organizer-web/`, `src/index.css` with every `--sf-*` variable of §2.2, Barlow Condensed + Inter.
- [x] `organizer-web/.env.example` exactly as §2.10.
- [x] Branch setup (superseded: the core and modules went straight to `main` during the takeover; use `feat/organizer` for further changes).

## Wave 1 — H1–H6 `[P0]`

- [x] `QueueService` (`modules/queues/service.py`) — effective queue per vendor, first match wins (§6.1): organizer override (high) → crowd median of each reporter's latest report in the last 15 real minutes (≥5 high, 3–4 medium, 1–2 low) → baseline (low) → unknown (`null`, none).
- [x] `POST /queues/report` with the 10-minute cooldown per persona per vendor (§5.7); ends with `live_cache.invalidate()`.
- [x] `OfferService` (`modules/organizer/service.py`) — active offers by real UTC.
- [x] `POST /organizer/surge`, `/organizer/flash-offer`, `/organizer/clock` (calls `contracts.services.clock.set_clock`), `/organizer/reset` (exact steps of §5.9, including the six wallet baseline rows). Each ends with `invalidate()`.
- [x] `test_community_queues.py`, `test_community_organizer.py`.
- [x] Organizer page v1: one row per vendor with queue pill, Surge toggle, Flash offer button; Reset button; polls `/live-state` every 2 s, refetches after each action, always sends `X-Organizer-Key`.

**M1 (H6):** a curl surge changes the deployed `/live-state`.

## Wave 2 — H6–H12

- [x] `[P0]` `GET /wallet`, `POST /wallet/expenses` (matches `wallet_demo.json`), `NewsService`, `POST /organizer/broadcast`.
- [x] `[P0]` Organizer: AI-routed load bar per vendor (thresholds §2.5), clock control, broadcast form.
- [x] `[P0]` Organizer Nibiru redesign (own palette, ticker, daylight theme), committed 12 Dec.
- [ ] `[P0]` **Deploy the panel** on Vercel (steps in `organizer-web/README.md`, `VITE_API_URL` = the Railway URL).
- [x] `[P1]` `POST /plans`, `GET /plans/current`, `GET /news`.

## Wave 3 — H12–H18

- [x] `[P0]` Wallet vouchers.
- [x] `[P0]` Organizer projector polish (large type, readable in 1 second from the back of the room).
- [x] `[P1]` "Simulate 40 groups asking" button + readout (works once Darius adds `ai/simulation.py`; until then it shows the 503 message).

## Wave 4 — H18–H24

- [ ] P0 fixes only; C7 code freeze at H20 (Lead).

## Must-not-break rules

- Keep the stub class names and import paths: `app.modules.queues.service.QueueService`, `app.modules.organizer.service.OfferService`, `app.modules.news.service.NewsService`, `app.modules.<name>.router.router`.
- Never import another module's `service.py`; cross-module access only through `contracts.services`.
- Auth from `app.core.auth`, errors from `app.core.errors` — import, never reimplement.
- Every mutation that changes `/live-state` (report, surge, offer, clock, broadcast, reset, simulate) ends with `contracts.services.live_cache.invalidate()`.
- Never write `demo_clock` or `ai_recommendation_events` yourself (except deleting events in reset).
- Rolling windows and cooldowns use real server UTC. Money is integer bani.
- Organizer web uses the `--sf-*` CSS variables, not Tailwind's default palette; tabular numerals for every number.
