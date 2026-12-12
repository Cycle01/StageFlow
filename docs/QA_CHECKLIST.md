# QA Checklist — STAGEFLOW

## 1. Per-Wave Acceptance Checks

### C0 (H1) — Bootstrap & Data Freeze
- [ ] Supabase project `iklyjzqfnopygiasrril` has all 20 tables with RLS enabled and zero policies.
- [ ] `0002_seed_static.sql` applied; Gate G5 counts verified (`docs/DECISIONS.md` D-03).
- [ ] `0003_reset_baseline.sql` tested on dynamic junk rows and verified.
- [ ] `shared/fixtures/bootstrap.json` and `live_state.json` validate with `python -m json.tool`.

### C1–C2 (H3–H6) — Vertical Skeleton (Milestone M1)
- [ ] `GET /api/v1/health` returns `200`, `db: "ok"`, `clock_mode: "pinned"`, `pack_version: "litoral-demo-1"`.
- [ ] `GET /api/v1/bootstrap` with `X-Demo-Persona: a1111111-1111-4111-8111-111111111111` matches `shared/fixtures/bootstrap.json` keys.
- [ ] `GET /api/v1/live-state` returns 12 vendors in seed order.
- [ ] `GET /api/v1/food/search?zone_id=hydration_central&group_size=4&special_diners=vegan:1&budget_bani=6000&deadline_minutes=25&destination_zone_id=main_stage&limit=3` matches `food_search_demo.json` (in demo surge+offer state) or ranks `veggie_lab_east` / `wrap_roll_west` accurately.
- [ ] `POST /api/v1/organizer/surge` updates `estimated_minutes` on `/live-state` within 1 s.
- [ ] Mobile app runs on mocks on both demo phones (iOS + Android Expo Go SDK 58).

### C3–C4 (H9–H12) — Live Loop & AI (Milestone M2)
- [ ] All 9 `shared/fixtures/*.json` pass `python -m json.tool`.
- [ ] `POST /api/v1/organizer/reset` clears dynamic tables, restores 6 baseline `wallet_expenses`, pins clock to `2027-07-09T22:20:00Z`.
- [ ] `POST /api/v1/queues/report` enforces 10-min cooldown (`429 rate_limited` with `retry_after_seconds` on second tap).
- [ ] `POST /api/v1/organizer/flash-offer` inserts a `flash_offer` news item and applies discount in `/food/search` & `/ai/chat`.
- [ ] `POST /api/v1/ai/chat` returns `200` within 6.0 s even on simulated LLM failure (rules fallback).
- [ ] `routed_people_10min` updates in `/live-state` and organizer load bars after `/ai/chat` food requests.

### C5–C7 (H16–H20) — Voice, Offline, Freeze
- [ ] `POST /api/v1/ai/voice` transcribes `.m4a` clip and returns `transcript` + cards (`200`).
- [ ] Offline toggle shows amber banner `Offline Festival Mode — data from HH:MM`; Map Dijkstra path still draws; Offline Smart Finder shows `Queue data from HH:MM — load balancing paused offline.`
- [ ] Allergen `NULL` (`langos_mare_east`) never becomes `[]`; always shows amber `Allergens unverified — confirm at stand.`
- [ ] `Call 112` always prompts confirm sheet before opening `tel:112`.

---

## 2. Curl Smoke Checklist (Against Deployed Backend)

Set `$BASE` and `$PERSONA="a1111111-1111-4111-8111-111111111111"`, `$ORG="stageflow-organizer-demo"`:

```powershell
curl.exe -s "$BASE/api/v1/health"
curl.exe -s "$BASE/api/v1/bootstrap" -H "X-Demo-Persona: $PERSONA"
curl.exe -s "$BASE/api/v1/live-state" -H "X-Demo-Persona: $PERSONA"
curl.exe -s -X POST "$BASE/api/v1/organizer/reset" -H "X-Organizer-Key: $ORG" -H "Content-Type: application/json" -d "{}"
curl.exe -s -X POST "$BASE/api/v1/organizer/surge" -H "X-Organizer-Key: $ORG" -H "Content-Type: application/json" -d "{\"vendor_id\":\"street_burger_west\",\"active\":true,\"queue_minutes\":25}"
curl.exe -s -X POST "$BASE/api/v1/organizer/flash-offer" -H "X-Organizer-Key: $ORG" -H "Content-Type: application/json" -d "{\"vendor_id\":\"veggie_lab_east\",\"active\":true,\"discount_percent\":20,\"duration_minutes\":30}"
curl.exe -s "$BASE/api/v1/food/search?zone_id=hydration_central&group_size=4&special_diners=vegan:1&budget_bani=6000&deadline_minutes=25&destination_zone_id=main_stage&limit=3" -H "X-Demo-Persona: $PERSONA"
curl.exe -s -X POST "$BASE/api/v1/ai/chat" -H "X-Demo-Persona: $PERSONA" -H "Content-Type: application/json" -d "{\"message\":\"Am 12 lei, ce pot mânca?\",\"mode\":\"copilot\",\"zone_id\":\"hydration_central\",\"demo_prompt_id\":\"copilot_budget_solo\",\"wallet_access\":true}"
curl.exe -s "$BASE/api/v1/wallet" -H "X-Demo-Persona: $PERSONA"
```

---

## 3. Four Demo Steps & Expected Cards (`MAP.md §8.5`, Andrei at `hydration_central`)

| Step | Action | Expected Rank-1 / Output |
|---|---|---|
| **1 (Baseline)** | Chip `Am 12 lei, ce pot mânca?` | **Street Burger West** — `Hot Dog Clasic`, `12 RON`, queue `4m`, `2 min walk`, `11 min total`. Tapping `View on Map` draws lime path `hydration_central → food_west`. |
| **2 (After Surge + Offer)** | Surge `street_burger_west` (`25m`) + Flash `−20%` `veggie_lab_east`; ask again (`Am 12 lei, ce pot mânca?`) | Card 1: **Veggie Lab East** — `Toast cu Halloumi`, `11.20 RON` (struck `14 RON`), queue `2m`, `10 min total`, reply notes skipping `Street Burger West`. Card 2: **Langoș de la Mare East** (`Langoș Simplu cu Usturoi`, `10 RON`) with amber `Allergens unverified` badge. |
| **3 (Group + Vegan + Deadline)** | Chip `Suntem 4, un vegan, avem 60 lei și 25 minute până la concert, unde mâncăm?` | Card 1: **Veggie Lab East** — `3 × Toast cu Halloumi` + `1 × Bowl Hummus & Falafel`, `46.40 RON` (after −20%), `10 min total`, sit mode, reach `Nibiru Arena` with `1 min` slack. Near-tie: **Wrap & Roll West** (4 × Wrap Falafel, `56 RON`, `9 min total`, `2 min` to spare) may come first instead, depending on the minute of the tap (`MAP.md §6.4` step 4); both are correct. |
| **4 (Simulate + Offline)** | Organizer `Simulate 40 groups` → Phone `Offline` toggle → Map to First Aid & Emergency | Load bars distribute across `Wrap & Roll West`, `Pizza la Felie East`, `Veggie Lab East` (`max_queue_minutes_projected < 15`, `street_burger_west` gets 0). Offline: amber banner, First Aid path draws, `Call 112` card present. |

---

## 4. 20 RO/EN Utterances Check (`/ai/chat`)

Run these against the deployed backend in Wave 2 (non-chip free-text utterances) and verify intent + language + sane reply:
1. `Ce pot mânca cu 15 lei?` (`food_search`, `ro`)
2. `We are 3, one gluten free, 80 lei budget` (`food_search`, `en`)
3. `Unde e cea mai mică coadă la burgeri?` (`queue_status` or `food_search`, `ro`)
4. `How long is the wait at Mici & Grill East?` (`queue_status`, `en`)
5. `Cum ajung la Nibiru Arena?` (`route`, `ro`)
6. `Where is the nearest water point?` (`poi` `water`, `en`)
7. `Unde sunt toaletele?` (`poi` `toilets`, `ro`)
8. `Cine cântă acum?` (`lineup_now`, `ro`)
9. `Who is playing right now?` (`lineup_now`, `en`)
10. `Când cântă KRONOS 808?` (`lineup_artist`, `ro`)
11. `When does DJ Sirena play?` (`lineup_artist`, `en`)
12. `Când e ultimul autobuz spre Costinești?` (`transport`, `ro`)
13. `How do I order an Uber or Bolt?` (`transport` rideshare, `en`)
14. `Ce oferte active sunt acum?` (`offers`, `ro`)
15. `Any active discounts nearby?` (`offers`, `en`)
16. `Câți bani mai am în buget?` (`wallet_status`, `ro`)
17. `How much budget do I have left?` (`wallet_status`, `en`)
18. `Fă-mi un plan cu Ecou Modular și ceva de mâncare` (`plan_night`, `ro`)
19. `I feel dizzy and overheated` (`emergency` `heat`, `en`)
20. `Salut!` (`smalltalk`, `ro`)
21. `How do I get to the main stage?` (`route`, `en`; old name must resolve to `main_stage` through Darius's alias table)
