# Bogdan — Backend 2 (Community Backend & Organizer Web) + Lead

**MAP.md role:** Agent 3 — Community Backend & Organizer Web, plus Team Lead · **Branch:** `feat/organizer`
**Read first:** `MAP.md` §2.2–§2.5 (tokens, thresholds), §3 (fence + `contracts.py` seam rules), §4.1 (dynamic tables), §5.1, §5.7–§5.9 (your payloads), §6.1 (effective queue rule), §8, boot prompt §9.3. Overview: [ARCHITECTURE.md §2.2, §3.2](../ARCHITECTURE.md).

## Your fence

- ✅ You may edit: `backend/app/modules/{queues,wallet,news,plans,organizer}/**`, `backend/tests/test_community_*.py`, `organizer-web/**`.
- ❌ Never edit: `backend/app/main.py`, `backend/app/core/**`, `backend/app/ai/**`, `backend/requirements.txt`, `mobile/**`, `supabase/**`, `shared/**`, `docs/**`.
- Need a dependency or a `contracts.py` change? Ask Darius in team chat.
- Fence check before every merge (must print nothing):
  ```bash
  git diff --name-only origin/main...HEAD | grep -vE '^(backend/app/modules/(queues|wallet|news|plans|organizer)/|backend/tests/test_community_|organizer-web/)'
  ```
- Local smoke: `pytest backend/tests -q`, `python -c "import app.main"` in `backend/`, `npm run build` in `organizer-web/`.

## Depends on

| What | From | When |
|---|---|---|
| Wave 0 bootstrap commit (contracts, auth, errors, your module stubs) | Darius | ~H1 |
| Supabase schema + seed (dynamic tables exist) | David | H0–H1 |
| Deployed backend URL (`VITE_API_URL`) | Darius | H2 |
| `ClockService.set_clock`, `LiveCache.invalidate`, `RoutedLoadService.simulate_groups` | Darius | Wave 1 / Wave 3 |

## Lead duties

- [ ] H0: `MAP.md` committed (done with this commit), make sure everyone has repo access.
- [ ] H0: confirm David has created Supabase + Gemini key and env values reached Darius privately.
- [ ] Own contract changes: proposals in chat with exact diff → all four ack → you commit a `contract: <summary>` PR.
- [ ] Run the checkpoint merges (C0–C6) and check M1 (H6) and M2 (H12).
- [ ] **H14 cut decision** (5 min): cut P1 in the order listed in [README](README.md#timeline-hours-from-start-83) if behind.
- [ ] **C7 (H20) code freeze**: after this only you merge, only fixes for a failed rehearsal step.
- [ ] H20–H23 rehearsals with David; H23 phones charged, DND on, brightness max, hotspot tested, Reset pressed.

## Wave 0 — H0–H1 `[P0]`

- [ ] Organizer scaffold: React + Vite + Tailwind + TypeScript in `organizer-web/`, `src/index.css` with every `--sf-*` variable of §2.2, Barlow Condensed + Inter.
- [ ] `organizer-web/.env.example` exactly as §2.10.
- [ ] After Darius's bootstrap commit: create `feat/organizer` from `main`.

## Wave 1 — H1–H6 `[P0]`

- [ ] `QueueService` (`modules/queues/service.py`) — effective queue per vendor, first match wins (§6.1): organizer override (high) → crowd median of each reporter's latest report in the last 15 real minutes (≥5 high, 3–4 medium, 1–2 low) → baseline (low) → unknown (`null`, none).
- [ ] `POST /queues/report` with the 10-minute cooldown per persona per vendor (§5.7); ends with `live_cache.invalidate()`.
- [ ] `OfferService` (`modules/organizer/service.py`) — active offers by real UTC.
- [ ] `POST /organizer/surge`, `/organizer/flash-offer`, `/organizer/clock` (calls `contracts.services.clock.set_clock`), `/organizer/reset` (exact steps of §5.9, including the six wallet baseline rows). Each ends with `invalidate()`.
- [ ] `test_community_queues.py`, `test_community_organizer.py`.
- [ ] Organizer page v1: one row per vendor with queue pill, Surge toggle, Flash offer button; Reset button; polls `/live-state` every 2 s, refetches after each action, always sends `X-Organizer-Key`.

**M1 (H6):** a curl surge changes the deployed `/live-state`.

## Wave 2 — H6–H12

- [ ] `[P0]` `GET /wallet`, `POST /wallet/expenses` (matches `wallet_demo.json`), `NewsService`, `POST /organizer/broadcast`.
- [ ] `[P0]` Organizer: AI-routed load bar per vendor (thresholds §2.5), clock control, broadcast form; **deploy the panel** (Vercel/Netlify).
- [ ] `[P1]` `POST /plans`, `GET /plans/current`, `GET /news`.

## Wave 3 — H12–H18

- [ ] `[P0]` Wallet vouchers; organizer projector polish (large type, readable in 1 second from the back of the room).
- [ ] `[P1]` "Simulate 40 groups asking" button (calls `contracts.services.routed_load.simulate_groups`) with distribution readout.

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
