# NEED.md — what each person needs to know and do (12 Dec 2026, evening)

## 🆕🆕 Late update, 12 Dec 2026 (still NOT committed, Pana's working copy)

Darius's `feat/ai-frontend` is applied locally on top of `main`, 3D map works offline, emergency routes are red, labels declutter, and the whole app uses the "Night Poster" layout in our colours (new Line-up page, wallet graphs + My Plan, departure board). Details: `docs/MAP_UPDATE_2026-12-12.md` → "Round 2".

- **Bogdan (blocker):** Railway is serving a pre-merge build: `/api/v1/ai/chat` answers 503 "not deployed yet". Redeploy from `main`, then `npm run smoke:api`. Merge `feat/ai-frontend` (Pana's working copy already contains it, so expect overlap in `ai.tsx`, `Result.tsx`, `Emergency.tsx`, `app.json`, `package.json`).
- **Darius:** when the AI detects an emergency, send the `open_emergency` action: the app now opens the emergency map (exits, medics, police, fire, stewards).
- **Pana:** test on Expo Go (Anton font, animations, offline 3D, landscape); create `mobile/.env` with the Railway URL and `EXPO_PUBLIC_USE_MOCKS=false` once Railway is redeployed.

## 🆕 Night update, 12 Dec 2026: map rework + new asks (NOT committed yet, in Pana's working copy)

Read `docs/MAP_UPDATE_2026-12-12.md` (what changed, files, how to regenerate) and `docs/AUDIT_2026-12-12.md` (MAP.md vs code, what is left). Design directions for later: `docs/design/mockups/index.html` (4 mockups, nothing applied to the app UI).

**Map:** routes now follow the real walkways of the official NIBIRU map (2D and 3D), the 2D map is the official 2026 image (offline), full-screen landscape map, emergency mode (exits + medics/police/fire/stewards), official NIBIRU places layer. Walking minutes are unchanged (zone graph, same as backend/AI).

**New asks**
- **Darius:** AI intents for (1) transport: next departures from `pack.transport` + live, "how do I get home after <set>"; (2) news: summarise the latest `/news` items, later the social feed; (3) emergency: reply with `emergency` card + `action: "open_emergency_map"` so the app opens the map in emergency mode (`services/navigation.ts › openEmergencyMap`). Proposed card fields are in `docs/tasks/DARIUS_backend_core.md` (night box). Contract change → MAP.md via Bogdan.
- **Bogdan:** (1) decide/implement a **social feed** endpoint (official @nibiru.universe Instagram + @nibiru TikTok, via organizer-curated posts or an official API; no scraping); (2) **emergency staff positions** (fire, stewards, help desks) editable in the organizer panel, plus an organizer "emergency broadcast" that switches every phone to emergency mode; (3) review the map update before it is committed.
- **David:** review, then apply `supabase/migrations/0005_official_stores.sql` and `supabase/seed/0006_nibiru_official_stores.sql` (tell the team first); place the 48 unplaced places; verify menu prices with stands (all rows `verified=false`); clear rights for any artist photos.
- **Pana:** wallet by-category zeros + vendor names, My Plan, `VoiceRecorder` + G4 clip, run the new map on a real phone (landscape, WebView 3D labels), bundle three.js into the WebView so 3D works offline.


**Start here after `git pull` on `main`.** Most urgent first. Tick an item in your next push and say it in team chat.

## What changed today (everyone)

1. **Backend is live:** `https://stageflow-production-82afcae4.up.railway.app` (Railway, EU West). Every push to `main` redeploys it. Health: `/api/v1/health`.
2. **Real venue:** `MAP.md` §4 now uses the **NIBIRU festival park in Costinești**: new zone/POI names, coordinates, edges, walking minutes and demo numbers. **Ids are unchanged**, so code keyed by id keeps working. The old names live on only as aliases for people's speech:

   | id | New name |
   |---|---|
   | `main_stage` | Nibiru Arena |
   | `trap_stage` | Nibiru Central Stage |
   | `electronic_tent` | The Bus Music Spot |
   | `hydration_central` | Central Plaza |
   | `food_west` | Food Corner North |
   | `food_east` | Food Corner East |
   | `first_aid_north` | Medical Tent North-West |
   | `main_entrance` | Main Entrance (Acces Rapid North-West) |
   | `shuttle_hub` | Bus Station (Statie Autobuz) |
   | `gate_b` | Gate B · Beach Entrance (Acces Rapid South-East) |
3. **Fixtures regenerated** from the new `MAP.md` (`shared/fixtures/`). Never hand-edit them: `npm run fixtures:regen` rebuilds them.
4. **The live DB still has the OLD layout** until David's re-seed. Until then the live `/bootstrap` has old names/coordinates while the fixtures have the new ones. `npm run smoke:api` prints a `WARN` line about it.
5. **Organizer panel redesigned** (Nibiru palette, on-every-phone ticker, daylight theme). Same API.
6. **3D map** is live on `main`: `map3d/beach_map.glb` / `map3d/beach_map_lite.glb` wired into the Map tab (`mobile/components/map3d/`) behind a `2D | 3D` segmented switch (default 2D, top-down Three.js view with holographic shop UI cards, glowing pink routes, and 4 s fallback to 2D; see `docs/frontend/MAP_TAB.md` §11 and `mobile/components/map3d/README.md`).
7. **Commands** (repo root, after `npm run setup` once):

   | Command | Use |
   |---|---|
   | `npm test` | backend tests |
   | `npm run dev:backend` | local backend on :8000 |
   | `npm run smoke:api -- <url>` | check any backend |
   | `npm run fixtures:regen` | rebuild the fixtures from `MAP.md` |
   | `npm run smoke:gemini` | Gemini check |
8. **Branches:**
   - Bogdan → `feat/organizer`
   - Darius → `feat/ai-engine`
   - Pana → `feat/mobile`
   - David → `feat/data`
   
   Branch from `main`, run `git fetch && git rebase origin/main` before each push, and Bogdan merges.

## David — database, prompts, QA → full steps in the top box of `docs/tasks/DAVID_infra_data.md`

- [x] **Re-seed with the NIBIRU layout:** update `supabase/seed/0002_seed_static.sql` and add `supabase/seed/0004_nibiru_layout.sql` (updates for the live DB). Run `0004` and check zones/edges against `MAP.md`. Then tell Bogdan **"re-seeded, restart Railway"**.
- [x] After the restart: `npm run smoke:api -- https://stageflow-production-82afcae4.up.railway.app` shows 11/11 and **no WARN**.
- [x] **Tell the team before you run anything that writes to the shared DB.**
- [x] Prompts (old names, Gate B, alias line), `QA_CHECKLIST.md` + `DEMO_RUNBOOK.md` numbers, `DECISIONS.md` G6 + D-04: done by Bogdan. Review them, then do QA pass 1 when the AI is live.

## Pana — mobile → `docs/tasks/PANA_frontend.md` + `docs/frontend/*.md` (updated for NIBIRU)

- [ ] **Switch to live now:** `EXPO_PUBLIC_API_URL=https://stageflow-production-82afcae4.up.railway.app`, with `ENDPOINT_SOURCE` set to live for `bootstrap`, `liveState`, `queuesReport`, `wallet`, `walletExpenses`, `plans`, `news`. Keep `aiChat` / `aiVoice` on mocks.
- [x] Re-copy `shared/fixtures/*.json` into `mobile/mocks/` (they changed today). Your Dijkstra parity test must pass against the new `walking_matrix.json` (new reference paths, e.g. `shuttle_hub > main_entrance > food_west > hydration_central > main_stage` = 11 min).
- [x] Map: draw the new decorative layers from `MAP.md` §4.2 (sea, beach, camping, venue outline, 21 real walkways, railway), arrays as they are (re-clipped to the grid on 12 Dec evening; if you copied them earlier, copy again). The old rectangle fence is gone.
- [x] Optional 3D map view (`mobile/components/map3d/`): `2D | 3D` switch on Map tab (default 2D), top-down Three.js view with holographic shop cards, surge rings, offer badges, beacon, glowing pink route tube, and 4 s fallback to 2D.
- [ ] **Send Bogdan a 3–5 s `.m4a` clip recorded on the phone** (gate G4). Without it, voice gets cut.
- [ ] Report any field where live differs from the mock (endpoint, field, expected vs got). Exception: names/coordinates until David's re-seed.

## Darius — food engine + AI → `docs/tasks/DARIUS_backend_core.md` (two boxes at the top)

- [ ] `git clone https://github.com/Cycle01/StageFlow.git` (or `git fetch && git checkout main && git pull`), then `git checkout -b feat/ai-engine`, `npm run setup`, `npm test` (48 pass).
- [ ] First deliverable: `test_core_solver.py` + `test_core_ranker.py` against the **current** `shared/fixtures/food_search_demo.json` (numbers changed today).
- [ ] Zone **alias table** in `ai/tools.py` (old/generic names → ids, see your file).
- [ ] `ai/llm.py` with the lowest thinking setting (the fallback model takes about 31 s otherwise).
- [ ] Push `feat/ai-engine` at every checkpoint and tell Bogdan.

## Bogdan — Lead

- [ ] Restart Railway after David's re-seed (Railway → StageFlow → Deployments → ⋮ → Restart), then run `npm run smoke:api`.
- [ ] Deploy the organizer panel on Vercel (`organizer-web/README.md`).
- [ ] G4 audio once Pana's clip arrives: `npm run smoke:gemini -- clip.m4a`.
- [ ] Review and merge `feat/ai-engine`, `feat/mobile` and `feat/data` at checkpoints. Tell Pana when AI is live.

## What's on `main` now

| Area | Status |
|---|---|
| Backend core + live/locations/queues/wallet/news/plans/organizer | ✅ deployed, 48 tests |
| `/food/search`, `/ai/chat`, `/ai/voice` | ⏳ `503` until Darius |
| `MAP.md` NIBIRU venue + regenerated fixtures (map edge geometry re-clipped) | ✅ |
| Live DB layout | ✅ NIBIRU re-seed applied (`0004_nibiru_layout.sql`) |
| Mobile app (`mobile/`) | ✅ Expo SDK 58 app merged (NIBIRU pink redesign, 2D + 3D map, 7 tests passing) |
| Organizer panel (Nibiru redesign) | ✅ local, Vercel pending |
| 3D map (`map3d/` + `mobile/components/map3d/`) | ✅ GLB models + optional top-down 3D Map tab view (verified on web) |
| Mobile page specs (`docs/frontend/`) | ✅ updated for NIBIRU |
