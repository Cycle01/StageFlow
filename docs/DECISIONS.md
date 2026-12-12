# Architecture Decisions & Smoke Gate Log

## D-01 — Mobile Runtime: Expo SDK 58 in Store Expo Go
- **Decision:** Target **Expo SDK 58** running in the store **Expo Go** client (TypeScript `strict: true`, Expo Router, Zustand, React Native `StyleSheet`, `expo-audio` isolated in `mobile/components/voice/VoiceRecorder.tsx`).
- **Rationale (`MAP.md §2.8`):** Store Expo Go only supports the latest SDK, so older SDKs (e.g., SDK 55) cannot be used on demo phones without custom dev builds. Native modules outside Expo Go are disallowed.

## D-02 — Template Phrasing with a Single LLM Intent Call
- **Decision:** The LLM (`google-genai`, hedged primary + fallback within a 6.0 s budget) is called **at most once per request** solely to convert user text or audio into the structured intent JSON (`MAP.md §6.5`). All entity resolution, Dijkstra walking times, group budget/deadline feasibility, capacity-aware ranking, and reply phrasing (`phrasing_ro.json` / `phrasing_en.json`) run deterministically in Python.
- **Rationale (`MAP.md §1`, `§6`):** Guarantees the LLM never fabricates a price, queue time, walking duration, or vendor choice, and enables instant deterministic fallbacks via chips, rules parser (`intent_rules.py`), and offline Smart Finder.

## D-03 — Hour-0 Smoke Gate Results (`MAP.md §8.2`)

| Gate | Owner | Status | Result / Notes |
|---|---|---|---|
| **G1** Expo Go | Agent 1 (Pana) | PENDING | — |
| **G2** `expo-audio` Recorder | Agent 1 (Pana) | PENDING | — |
| **G3** Gemini Text Intent | Bogdan (core takeover) | **PASSED** | `backend/scripts/smoke_gemini.py`: both chips return a valid intent JSON on both models. Primary takes about 1 s; fallback takes about 31 s with default thinking, so `llm.py` must use the lowest thinking setting. |
| **G4** Gemini Audio STT + Intent | Bogdan (core takeover) | PENDING | Waiting for Pana's `.m4a` clip (G2). Winning `GEMINI_AUDIO_MIME` to be recorded here. |
| **G5** Supabase Schema & Seed | Agent 4 (David) | **PASSED** | Applied `0001_schema.sql`, `0002_seed_static.sql`, and `0003_reset_baseline.sql` on `iklyjzqfnopygiasrril` (`eu-north-1`, Postgres 17). Publishable key confirmed `[]` on `/rest/v1/zones` (RLS blocking public reads). Secret key reads all 10 zones (verified by Bogdan, 12 Dec). |
| **G6** Public Backend Deploy (`/health`) | Bogdan (core takeover) | **PASSED** | 12 Dec 2026: `https://stageflow-production-82afcae4.up.railway.app` (Railway, EU West, 1 replica, auto-deploys `main`). `npm run smoke:api` 11/11. |

### Gate G5 Verified Row Counts (`2026-12-12`)

```text
festival_meta            : 1
zones                    : 10
zone_edges               : 16
pois                     : 14
artists                  : 11
performances             : 11
vendors                  : 12
menu_items               : 39  (4 with allergens = NULL, 10 with allergens = '{}')
transport_routes         : 4
transport_departures     : 36  (16 s1_constanta, 12 s2_mamaia, 8 local_costinesti)
personas                 : 3
persona_favorite_artists : 7
news_items (is_seed)     : 2
demo_clock               : 1   (pinned to 2027-07-09T22:20:00Z = Sat 01:20 Europe/Bucharest)
wallet_expenses          : 6   (baseline reset rows)
```

Integrity checks (all returned **0** offending rows):
- Vegan items missing `vegetarian` tag: `0`
- Route departure count mismatches (`16 / 12 / 8`): `0`
- Timetabled routes without exactly one `is_last_of_night = true`: `0`

## D-04 — Real venue layout (NIBIRU, Costinești)
- **Decision (12 Dec 2026):** `MAP.md` §4 uses the real NIBIRU festival park layout: zone/POI names, coordinates, the 16 edges and walking minutes come from `map3d/data/mapmd_spec.json` (OpenStreetMap, ODbL, plus the official 2D map). **All ids are unchanged**; menus, prices, lineup and transport times are unchanged.
- **Consequences:** fixtures regenerated (`npm run fixtures:regen`); the DB needs `supabase/seed/0004_nibiru_layout.sql` (David); old names stay understood as aliases (Darius, `ai/tools.py`).

## D-05 — Optional 3D Map Renderer (Three.js on Web + WebView on Expo Go)
- **Decision (12 Dec 2026):** Implement the optional 3D Map tab view (`mobile/components/map3d/`) using plain `three` (`GLTFLoader` + `DRACOLoader` + `OrbitControls`) directly on web (`beach_map.glb`) and `react-native-webview` running Three.js on iOS/Android Expo Go (`beach_map_lite.glb`), with the 2D SVG map remaining the default (`2D`) and automatic 4-second fallback.
- **Rationale:** Both `beach_map.glb` and `beach_map_lite.glb` require `KHR_draco_mesh_compression`, whose decoder needs `WebAssembly` and Web Workers — neither is available in Expo Go's Hermes runtime (`expo-gl`). `react-native-webview` is built into store Expo Go (zero custom native modules) and provides hardware-accelerated WebGL2, WASM Draco decoding, and smooth touch orbit. GLB and Draco decoder binaries are bundled as offline base64 TS modules so no `metro.config.js` edits are needed.
