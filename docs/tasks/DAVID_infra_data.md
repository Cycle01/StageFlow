# David — Database owner (Supabase), then Fixtures, Prompts & QA

**MAP.md role:** Agent 4 — Data, Fixtures, Prompts, QA & Demo Ops · **Branch:** `feat/data`
**Read first:** `MAP.md` §4 (full DDL, coordinates, graph, seed), §5.9 (reset steps), §2.10 (env), §8.2 (G5), boot prompt §9.4. Overview: [ARCHITECTURE.md §3.3](../ARCHITECTURE.md#33-data-access).

You own the **database**: schema, seed data, the reset script, and proving it's correct. The backend's festival pack and the queue/offer/wallet endpoints (all Bogdan's now) read what you put in Supabase, so the database is the first thing that has to be right.

> ## ⚠️ What's new since your last push (12 Dec 2026) — read this first, then do the list below in order
>
> 1. **The venue is now the real NIBIRU festival park in Costinești.** `MAP.md` §4.2–§4.4 and every §5 example changed:
>    - Changed: zone and POI **names**, all **x/y coordinates**, the **16 zone_edges** (new pairs and walking minutes), the all-pairs matrix, the reference paths, `festival_meta.venue_label` and disclaimer, and the seed-news text.
>    - **Unchanged:** every id (zones, vendors, POIs, items, personas), prices, menus, lineup, transport times, the schema.
>    - Source of the numbers: `map3d/data/mapmd_spec.json`.
>    - **Your seed SQL and the live DB still have the OLD layout.** That's your task 1 below.
> 2. **The backend is deployed:** `https://stageflow-production-82afcae4.up.railway.app` (Railway, EU West). Every push to `main` redeploys it. It loads the static tables **once at startup**, so after any seed change Bogdan must restart the Railway service.
> 3. **Fixtures:** Bogdan regenerated all of `shared/fixtures/` from the new `MAP.md` (they're byte copies of its examples again). Don't hand-edit them. If `MAP.md` examples change again, run `npm run fixtures:regen`, then `npm test`.
> 4. **New commands** (run them from the repo root, after `npm run setup` once):
>
>    | Command | What it does |
>    |---|---|
>    | `npm run smoke:api -- https://stageflow-production-82afcae4.up.railway.app` | Your curl checklist in one go: health, bootstrap counts, live-state, wallet, news, plans, route and the error envelopes. Prints `WARN  DB layout differs from MAP.md` while the DB has the old venue. |
>    | `npm run smoke:api -- <url> --write` | Adds reset → report → cooldown → surge → offer → voucher → reset. **Changes the shared DB:** only when nobody is rehearsing. |
>    | `npm run fixtures:regen` | Rebuilds `shared/fixtures/*.json` from `MAP.md`. |
>    | `npm test` | 48 backend tests, no DB needed. `test_core_dijkstra` checks the edges against `walking_matrix.json`. |
>    | `npm run dev:backend` | Local backend on `http://127.0.0.1:8000`, against the shared Supabase. |
> 5. **Branch:** `git checkout main && git pull`, then `git checkout -b feat/data` again (or `git checkout feat/data && git merge main`). Push to `feat/data` and tell Bogdan, who merges.
>
> ### Do now, in this order
>
> - [ ] **1. Re-seed the static tables with the NIBIRU layout.** Two files, so a fresh setup and the live DB end up identical:
>   - Edit `supabase/seed/0002_seed_static.sql` so it matches the new `MAP.md` exactly. This file is for fresh installs.
>     - **zones:** new `name`, `x`, `y` (§4.2).
>     - **zone_edges:** the 16 new rows of §4.3. **e16** is now a different pair with different minutes, and every note changed.
>     - **pois:** new `name`, `x`, `y`, `zone_id` (§4.4).
>     - **vendors:** new `x`, `y`, `zone_id` (§4.4 SQL).
>     - **festival_meta:** `venue_label` = `NIBIRU festival park, Costinești (real venue layout)`. Use the disclaimer exactly as in `MAP.md`, which ends with the OpenStreetMap credit.
>     - **seed news #2 body:** `Refill at Central Plaza, Nibiru Arena and Nibiru Central Stage.`
>   - Create `supabase/seed/0004_nibiru_layout.sql` for the **live** DB, in `begin; … commit;`:
>     - `update zones set name=…, x=…, y=… where id=…` for all 10 zones.
>     - `delete from zone_edges;` then insert the 16 new edges.
>     - `update pois …` for all 14 POIs.
>     - `update vendors set x=…, y=…, zone_id=… where id=…` for all 12 vendors.
>     - `update festival_meta …`.
>     - `update news_items set body=… where id='e0000000-0000-4000-8000-000000000002';`
>     - **Don't touch** the dynamic tables, ids, menus, prices or lineup.
>   - Run `0004` in the Supabase SQL Editor, then check:
>     - `select id,name,x,y from zones order by sort_order;` equals the §4.2 table.
>     - `select * from zone_edges order by id;` equals the §4.3 table (16 rows).
>     - The G5 counts still hold (zones 10, edges 16, POIs 14, vendors 12, …).
>   - Tell Bogdan **"re-seeded, restart Railway"**. After his restart, `npm run smoke:api -- https://stageflow-production-82afcae4.up.railway.app` must show **no WARN line** and **11/11 PASS**.
> - [x] **2. Prompts** — *done by Bogdan 12 Dec evening, just review* (`backend/app/ai/prompts/`):
>   - `phrasing_en.json` / `phrasing_ro.json` → `transport.rideshare` still says "Gate B". Change it to the new display name, `Gate B · Beach Entrance`.
>   - Search all prompt files for old zone names (Hydration Central, Main Stage, Trap Stage, Electronic Tent, Food Court West/East, First Aid North, Shuttle Hub) and replace them with the new names from §4.2.
>   - In `intent_system.md`, add one line: users may still say the old or generic names ("main stage", "trap stage", "the tent", "food court"). The model writes them as heard in `zone_query`; Python maps them (Darius adds the aliases).
> - [x] **3. QA docs** — *done by Bogdan 12 Dec evening, just review*:
>   - `docs/QA_CHECKLIST.md` §3 and `docs/DEMO_RUNBOOK.md`: copy the expected values from the **new** `MAP.md` §8.5, for example:
>     - Andrei's zone is **Central Plaza**
>     - step 1: Street Burger West, `2 min walk`, `11 min total`
>     - step 2: Veggie Lab East, `10 min total`
>     - step 3: `46.40 RON`, `10 min total`, at Nibiru Arena with 1 min to spare. It's a **near-tie**: Veggie Lab East or Wrap & Roll West are both accepted.
>   - In the 20-utterance list, change `Cum ajung la Main Stage?` to `Cum ajung la Nibiru Arena?` and add `How do I get to the main stage?`, which tests the old-name alias.
> - [x] **4. `docs/DECISIONS.md`** — *done by Bogdan 12 Dec evening, just review*:
>   - **G6 PASSED** 12 Dec 2026: `https://stageflow-production-82afcae4.up.railway.app` (Railway EU West), `smoke:api` 11/11.
>   - Add **D-04**: venue switched to the real NIBIRU layout. The source is OpenStreetMap (ODbL) plus the official 2D map, and ids are unchanged.
>   - Leave G4 (audio) pending: it's waiting for Pana's `.m4a` clip.
> - [ ] **5. QA pass 1** (from Track 3, now unblocked):
>   - Run `npm run smoke:api` against the Railway URL.
>   - `/ai/chat` and `/ai/voice` answer `503` until Darius's AI is merged. That's expected, so run the 20 utterances once Bogdan says the AI is live.
>
> Don't publish the images in `map3d/reference/` (official festival map): the repo is private, keep it that way.

## Your fence

- ✅ You may edit: `supabase/**`, `shared/fixtures/**`, `backend/app/ai/prompts/**`, `docs/**` (not `ARCHITECTURE.md` / `tasks/` without the Lead), `README.md`.
- ❌ Never edit anything else.
- Fence check before every merge (must print nothing):
  ```bash
  git diff --name-only origin/main...HEAD | grep -vE '^(supabase/|shared/fixtures/|backend/app/ai/prompts/|docs/|README\.md)'
  ```
- Local smoke: re-run the SQL files on a fresh schema; `npm run fixtures:regen` gives no diff; `npm test` passes; `npm run smoke:api -- <url>` passes.

## Already done

- **Verified 12 Dec 2026 (Bogdan):** schema identical to MAP §4.1; live DB row counts, integrity checks, demo spot-checks and the reset baseline all match. Track 1 is done except the junk-row reset test and the team-chat post, which can't be checked from the repo.

- Supabase project created: `https://iklyjzqfnopygiasrril.supabase.co`.
- Secret (service-role) key and Gemini key are in `backend/.env` on `main`.

---

## Track 1 — Database `[P0]` (do this first, target: done by H1)

Work in the Supabase dashboard → **SQL Editor** (simplest), or with the Supabase CLI (`npx supabase login`, `npx supabase link --project-ref iklyjzqfnopygiasrril`, `npx supabase db push`). Commit every SQL file you run to `feat/data`.

### 1.1 Schema — `supabase/migrations/0001_schema.sql`
- [x] Copy the SQL block of MAP §4.1 **verbatim** (from `create extension if not exists pgcrypto;` to the last `enable row level security;`). Don't "improve" it: column names, checks and indexes are what the backend code is written against.
- [x] Run it. Expect 20 tables: 12 static (`festival_meta`, `zones`, `zone_edges`, `pois`, `artists`, `performances`, `vendors`, `menu_items`, `transport_routes`, `transport_departures`, `personas`, `persona_favorite_artists`) and 8 dynamic (`queue_reports`, `organizer_overrides`, `flash_offers`, `news_items`, `demo_clock`, `ai_recommendation_events`, `wallet_expenses`, `plans`).
- [x] Check RLS is on for all 20 (Table Editor shows "RLS enabled"), with **no policies**.

### 1.2 Seed — `supabase/seed/0002_seed_static.sql`
Turn every table of §4.2–§4.4 into `insert` statements. Wrap the file in `begin; … commit;` so a mistake rolls back everything.

- [x] Start from the SQL already printed in §4.4 (festival_meta, zones, …), then add inserts for every table that §4.4 shows only as a markdown table: POIs, artists, performances, vendors, all **39** menu items, persona favourites, transport routes, all **36** departures, seed news, the `demo_clock` row.
- [x] Watch these traps:

| Trap | Rule |
|---|---|
| Allergens | Markdown `NULL` → SQL `NULL` (unverified). `{}` → `'{}'` (verified none). Never swap them. |
| Vegan | Every `vegan` item also has `vegetarian`. |
| Money | Integer bani (`1400`, not `14.00`). Rideshare `fare_bani` is `NULL`. |
| Departures | Times in §4.4 are local `Europe/Bucharest` for the night of **Fri 9 → Sat 10 July 2027**. Store UTC = local − 3 h. Times after midnight are **10 July** local (e.g. local `00:30` on 10 July = `2027-07-09T21:30:00Z`). `id` = `dep_<route_id>_<HHMM local>`. Only the last time of each route has `is_last_of_night = true`. |
| Seed news | `is_seed = true`, so Demo Reset keeps them. |
| `demo_clock` | One row, `id = 1`, `mode = 'pinned'`, `pinned_festival_time = '2027-07-09T22:20:00Z'` (Sat 01:20 local), `pinned_at = now()`. |
| IDs | Text slugs exactly as in §4 (`veggie_lab_east`, `p_main_4`, …) and the 3 persona UUIDs exactly as printed. Never invent ids. |

### 1.3 Gate G5 — prove the seed is right
- [x] Run this and paste the result into `docs/DECISIONS.md` (D-03):
  ```sql
  select 'zones' t, count(*) from zones union all
  select 'zone_edges', count(*) from zone_edges union all
  select 'pois', count(*) from pois union all
  select 'artists', count(*) from artists union all
  select 'performances', count(*) from performances union all
  select 'vendors', count(*) from vendors union all
  select 'menu_items', count(*) from menu_items union all
  select 'transport_routes', count(*) from transport_routes union all
  select 'transport_departures', count(*) from transport_departures union all
  select 'personas', count(*) from personas union all
  select 'persona_favorite_artists', count(*) from persona_favorite_artists union all
  select 'news_items (seed)', count(*) from news_items where is_seed union all
  select 'demo_clock', count(*) from demo_clock union all
  select 'festival_meta', count(*) from festival_meta;
  ```
  Must equal: zones 10 · edges 16 · POIs 14 · artists 11 · performances 11 · vendors 12 · menu items 39 · routes 4 · departures 36 · personas 3 · favorites 7 · seed news 2 · demo_clock 1 · festival_meta 1.
- [x] Integrity checks, each must return **0 rows**:
  ```sql
  -- vegan without vegetarian
  select id from menu_items where 'vegan' = any(dietary_tags) and not 'vegetarian' = any(dietary_tags);
  -- departures per route must be 16 / 12 / 8
  select route_id, count(*) from transport_departures group by route_id
    having count(*) <> case route_id when 's1_constanta' then 16 when 's2_mamaia' then 12 when 'local_costinesti' then 8 end;
  -- exactly one last-of-night per timetabled route
  select route_id from transport_departures group by route_id having count(*) filter (where is_last_of_night) <> 1;
  ```
- [x] Spot-check the demo numbers from §8.5: `vle_halloumi_toast` `price_bani` = 1400, `vle_falafel_bowl` = 1600, `lme_langos_simplu` allergens `NULL`; at the 01:20 pin the next S1 departures are 01:30, 02:00, 02:30 local.

### 1.4 Prove the keys behave
- [x] **Secret key reads** (this is what the backend uses), expect 10 zones:
  ```powershell
  curl.exe "https://iklyjzqfnopygiasrril.supabase.co/rest/v1/zones?select=id" -H "apikey: <SUPABASE_SERVICE_ROLE_KEY from backend/.env>" -H "Authorization: Bearer <same key>"
  ```
- [x] **Publishable key reads nothing** (RLS works), expect `[]`: same command with the `sb_publishable_…` key.
- [ ] Post in team chat: "DB ready, G5 passed" with the counts. That unblocks the backend (festival pack, `/bootstrap`, queues, offers, wallet).

### 1.5 Demo Reset script — `supabase/seed/0003_reset_baseline.sql`
The manual "panic button" if the Reset endpoint ever fails on stage. Same steps as `POST /organizer/reset` (§5.9), in one transaction:
- [x] Delete all rows of `queue_reports`, `organizer_overrides`, `flash_offers`, `ai_recommendation_events`, `wallet_expenses`, `plans`.
- [x] Delete `news_items` where `is_seed = false`.
- [x] Insert the **six wallet baseline rows** of §5.9 (Andrei, Ioana, Sam), `created_at` = `now() - interval '90 minutes'` or `'40 minutes'` as listed.
- [x] Update `demo_clock` to `mode = 'pinned'`, `pinned_festival_time = '2027-07-09T22:20:00Z'`, `pinned_at = now()`, `updated_at = now()`.
- [ ] Test it: insert a few junk rows into the dynamic tables, run the script, confirm they're gone, wallet has 6 rows, seed news still 2, static counts unchanged.

### 1.6 Support the backend while they build (H1–H12)
- [x] `docs/DB_CHEATSHEET.md`: the SQL queries the team runs to see live state during development and the demo:
  - active overrides (`cleared_at is null`),
  - active offers (`deactivated_at is null and starts_at <= now() and now() < ends_at`),
  - crowd reports of the last 15 minutes per vendor,
  - recommendation events of the last 10 minutes per vendor (routed load),
  - current `demo_clock` row and computed festival time,
  - wallet totals per persona.
- [ ] When Bogdan or Darius say "the endpoint returns X but should be Y", check the rows first: you're the person who knows the data.
- [ ] Any schema change someone asks for goes through the contract process (MAP §3.3 rule 6): diff in chat → all ack → Lead's `contract:` PR → you add a new migration `0004_….sql` the same hour. Never edit `0001` after it has run.

---

## Track 2 — Fixtures `[P0]` (same data as JSON, unblocks Pana)

`shared/fixtures/` is the same festival data the seed has, in the API shapes. Pana's app runs on these until the backend is live.

- [x] **By ~H1:** `bootstrap.json` (exactly §5.2, every seed row, consistent with your seed SQL) and `live_state.json` (§5.3 baseline).
- [x] **H1–H6:** `live_state_surge.json`, `food_search_demo.json` (§5.4), `ai_chat_demo.json` (§5.5), `ai_voice_demo.json` (§5.6), `wallet_demo.json` (§5.9), `walking_matrix.json` (§4.3 table), `error_envelope.json` (§5.8). Nothing abbreviated.
- [x] Every fixture passes `python -m json.tool`. When a contract change lands, run `npm run fixtures:regen` in the same hour (done by Bogdan for the NIBIRU change).

## Track 3 — Prompts, docs & QA (after Tracks 1–2)

- [x] `backend/app/ai/prompts/`: `intent_system.md`, `intent_schema.json`, `demo_prompts.json` (9 chips with pre-parsed intents), `phrasing_ro.json`, `phrasing_en.json` (§6.8), `safety_guidance.json`. No model IDs anywhere. Darius needs these by H6.
- [x] `docs/DECISIONS.md` (D-01 SDK 58, D-02 template phrasing, D-03 smoke results), `docs/QA_CHECKLIST.md`, `docs/DEMO_RUNBOOK.md` (§8.5).
- [ ] H6–H12: QA pass 1 against the deployed backend, 20 RO/EN utterances through `/ai/chat`.
- [ ] H12–H18: QA on two phones, rehearsal 1 at H16, ranked bug list.
- [ ] H20–H23: rehearsals with Bogdan; before each one run Reset (endpoint, or `0003` if it fails); record the backup video.

## Must-not-break rules

- §4.1 DDL verbatim; ids, prices, dietary tags, throughput values and persona UUIDs are frozen. Coordinates and names follow the current `MAP.md` §4 (NIBIRU layout).
- Unknown allergens are SQL `NULL` / JSON `null`, never `[]`.
- RLS stays on with no policies; only the backend's secret key reads data. Never put the secret key in the mobile app or the organizer web.
- Never edit a migration that has already run: add a new one.
