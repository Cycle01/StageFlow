# NEED.md — what each person needs to know and do (12 Dec 2026, evening)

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
6. **3D map** exists: `map3d/beach_map.glb` / `map3d/beach_map_lite.glb` (optional skin, see `docs/frontend/MAP_TAB.md` §11).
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

- [ ] **Re-seed with the NIBIRU layout:** update `supabase/seed/0002_seed_static.sql` and add `supabase/seed/0004_nibiru_layout.sql` (updates for the live DB). Run `0004` and check zones/edges against `MAP.md`. Then tell Bogdan **"re-seeded, restart Railway"**.
- [ ] After the restart: `npm run smoke:api -- https://stageflow-production-82afcae4.up.railway.app` shows 11/11 and **no WARN**.
- [ ] Prompts: `transport.rideshare` "Gate B" → `Gate B · Beach Entrance`. Replace any old zone names. Add the alias line to `intent_system.md`.
- [ ] `QA_CHECKLIST.md` §3 + `DEMO_RUNBOOK.md`: new numbers from `MAP.md` §8.5 (Central Plaza; 2 min walk / 11 min total; 10 min total; near-tie Veggie Lab or Wrap & Roll).
- [ ] `DECISIONS.md`: G6 PASSED (URL above, smoke 11/11), D-04 venue switch. G4 stays pending.
- [ ] **Tell the team before you run anything that writes to the shared DB.**

## Pana — mobile → `docs/tasks/PANA_frontend.md` + `docs/frontend/*.md` (updated for NIBIRU)

- [ ] **Switch to live now:** `EXPO_PUBLIC_API_URL=https://stageflow-production-82afcae4.up.railway.app`, with `ENDPOINT_SOURCE` set to live for `bootstrap`, `liveState`, `queuesReport`, `wallet`, `walletExpenses`, `plans`, `news`. Keep `aiChat` / `aiVoice` on mocks.
- [ ] Re-copy `shared/fixtures/*.json` into `mobile/mocks/` (they changed today). Your Dijkstra parity test must pass against the new `walking_matrix.json` (new reference paths, e.g. `shuttle_hub > main_entrance > food_west > hydration_central > main_stage` = 11 min).
- [ ] Map: draw the new decorative layers from `MAP.md` §4.2 (sea, beach, camping, venue outline, 21 real walkways, railway), arrays as they are (re-clipped to the grid on 12 Dec evening; if you copied them earlier, copy again). The old rectangle fence is gone.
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
| Live DB layout | ⏳ old until David's re-seed |
| Organizer panel (Nibiru redesign) | ✅ local, Vercel pending |
| 3D map (`map3d/`) | ✅ GLB models + data |
| Mobile page specs (`docs/frontend/`) | ✅ updated for NIBIRU |
