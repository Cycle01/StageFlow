# STAGEFLOW — Architecture (Frontend + Backend)

> This document is the readable overview. [`MAP.md`](../MAP.md) is the **frozen contract**: if this file and `MAP.md` disagree, `MAP.md` wins. Section numbers in brackets (e.g. §5.2) point into `MAP.md`.
>
> Who does what: [`docs/tasks/README.md`](tasks/README.md).
>
> **Ownership update (12 Dec 2026):** Bogdan built and owns the backend core (`main.py`, `core/`, `live`, `locations`, `ai/load.py`) and the deploy, on top of his community modules. Darius owns the food engine and the AI copilot (`food`, `lineup`, `transport`, `ai/` except `load.py` and `prompts/`) on branch `feat/ai-engine`. MAP.md §3.2 still shows the original Agent 2 / Agent 3 split; the owners in this file are the current ones.

---

## 0. Current state (12 Dec 2026)

| Area | State |
|---|---|
| Backend | **Live:** `https://stageflow-production-82afcae4.up.railway.app` (Railway, EU West, auto-deploys `main`). Core, live, locations, queues, wallet, news, plans, organizer done; `/food/search`, `/ai/chat`, `/ai/voice` answer `503` until Darius's `feat/ai-engine` is merged. 48 tests. |
| Venue | **Real NIBIRU festival park, Costinești** (`MAP.md` §4): names, coordinates, edges and walking times changed on 12 Dec; **ids did not**. The source is `map3d/data/mapmd_spec.json` (OpenStreetMap ODbL + official 2D map). The live DB still has the old layout until David's re-seed (`supabase/seed/0004_nibiru_layout.sql`). |
| Fixtures | `shared/fixtures/` regenerated from the new `MAP.md` (`npm run fixtures:regen`). |
| Organizer panel | Nibiru redesign done (own palette, ticker, daylight theme). Fits a 1080p projector. Vercel deploy pending. |
| 3D map | `map3d/beach_map.glb` (full) and `map3d/beach_map_lite.glb` (phones), NIBIRU layout. Optional skin over the 2D map (see `docs/frontend/MAP_TAB.md` §11). |
| Mobile | Pana: specs per tab in `docs/frontend/`; switch the ready endpoints to the live URL. |

## 1. The big picture

StageFlow has **three runtime pieces** and **two external services**:

| Piece | Tech | Owner | Talks to |
|---|---|---|---|
| **Mobile app** (the product) | Expo SDK 58 in Expo Go, TypeScript, Expo Router, Zustand | **Pana** | Backend over HTTPS only |
| **Organizer web panel** (demo control room) | React + Vite + Tailwind + TypeScript | **Bogdan** | Backend over HTTPS only (`X-Organizer-Key`) |
| **Backend API** | Python 3.12, FastAPI, 1 Uvicorn worker | **Bogdan** (core, community modules, deploy) and **Darius** (food engine + AI) | Supabase, Gemini |
| Supabase Postgres | `supabase-py`, service-role key, RLS on | **David** sets up | Backend only |
| Gemini (Google AI Studio key) | `google-genai`, primary + fallback model | **David** creates key, **Darius** integrates | Backend only |

```mermaid
flowchart LR
  subgraph PHONE["Mobile app (Pana)"]
    UI["4 tabs + header + stack screens"]
    ADAPTER["services/api.ts<br/>mock / live / offline"]
    OFFLINE["Offline engines<br/>dijkstra · foodFilter · smartFinder"]
    STORE[("AsyncStorage<br/>festival pack + bundled seed")]
    VOICE["VoiceRecorder (expo-audio)"]
  end

  subgraph ORG["Organizer web (Bogdan)"]
    PANEL["Vendor rows + global controls<br/>poll /live-state every 2 s"]
  end

  subgraph API["FastAPI monolith, 1 worker"]
    ROUTERS["/api/v1 routers"]
    SEAM{{"core/contracts.py<br/>frozen seam"}}
    CORE["Bogdan: core, live,<br/>locations, routed load"]
    COMM["Bogdan: queues, wallet,<br/>news, plans, organizer"]
    AI["Darius: AI orchestrator + food engine<br/>food, lineup, transport<br/>intent → solver → ranker → templates"]
    MEM[("In-memory festival pack<br/>+ 1 s live cache")]
  end

  GEMINI["Gemini (David's key)"]
  DB[("Supabase Postgres (David)")]

  UI --> ADAPTER
  VOICE --> ADAPTER
  ADAPTER <--> STORE
  ADAPTER --> OFFLINE
  ADAPTER -- "GET /bootstrap once<br/>GET /live-state every 5 s<br/>POST /ai/*, mutations" --> ROUTERS
  PANEL -- "X-Organizer-Key" --> ROUTERS
  ROUTERS --> CORE & COMM & AI
  CORE <--> SEAM
  COMM <--> SEAM
  AI <--> SEAM
  AI -- "6 s budget" --> GEMINI
  CORE --> MEM --> DB
  COMM --> DB
```

### Five rules that shape everything

1. **The LLM only understands, Python decides.** Gemini is called once per request to turn text/audio into an *intent JSON* (§6.5). Every id, price, sum, time and vendor choice is computed in Python; reply text comes from bilingual templates (§6.8).
2. **Money is integer `bani`** (`1200` = 12 RON). Fields end in `_bani`. No floats.
3. **Two clocks.** The *festival clock* (demo-pinnable) drives lineup, countdowns and transport. *Real server UTC* drives every rolling window (queue reports, cooldowns, routed load, offer expiry). Never mix them.
4. **`allergens: null` ≠ `allergens: []`.** `null` = unverified (amber badge), `[]` = verified none.
5. **Every top-level API response has `"is_demo": true`.** All data is synthetic.

---

## 2. Frontend architecture

### 2.1 Mobile app (Pana) — `mobile/`

**Stack (locked, §2.8):** Expo SDK 58 in store Expo Go · TypeScript strict · Expo Router · Zustand · React Native `StyleSheet` only · `react-native-svg`, `reanimated`, `gesture-handler` · `expo-audio`, `expo-haptics`, `expo-font` · AsyncStorage. Install Expo packages only with `npx expo install`. **No** NativeWind, `expo-av`, NetInfo, or any native module outside Expo Go.

#### Layers

```mermaid
flowchart TB
  SCREENS["Screens (app/)<br/>(tabs)/live · map · ai · wallet<br/>food/ · transport · emergency · news · settings"]
  COMPONENTS["components/<br/>ui · cards · map · sheets · voice"]
  STORES["stores/ (Zustand)<br/>session · festival · live · wallet"]
  API["services/api.ts — the ONLY data entry point"]
  HTTP["services/http.ts<br/>timeouts, headers, error envelope"]
  STORAGE["services/storage.ts<br/>the ONLY AsyncStorage user"]
  CLOCK["services/clock.ts<br/>festival time = now + offset"]
  ENGINES["services/offline/<br/>dijkstra · foodFilter · smartFinder"]
  MOCKS["mocks/ (generated from shared/fixtures)"]

  SCREENS --> COMPONENTS
  SCREENS --> STORES
  STORES --> API
  API --> HTTP
  API --> STORAGE
  API --> ENGINES
  API --> MOCKS
  STORES --> CLOCK
```

| Layer | Responsibility | Spec |
|---|---|---|
| `app/` (Expo Router) | Root stack (fonts, bootstrap hydration, polling start) → 4-tab layout (Live, Map, AI centre button, Wallet) with a persistent header → stack screens (Food Court, Vendor menu, Transport, Emergency, News, Settings). | §3.1 |
| `components/` | `ui/` primitives (Pill, Chip, Button, Card, Sheet, Toast, SegmentedControl, Header), one component per AI result card type, map pieces (FestivalMap, ZoneNode, VendorPin, PoiPin, RoutePolyline, PinSheet), sheets (Zone, ReportQueue, AddExpense), `voice/VoiceRecorder.tsx`. | §2.6, §6.6 |
| `stores/` | `session` (persona, zone, settings, offline flag) · `festival` (the bootstrap pack) · `live` (latest `/live-state`, `network_down`, freshness) · `wallet`. | §7 |
| `services/api.ts` | One adapter, three sources, resolved per call: **Offline** → **Mock** → **Live**. Exports `getBootstrap`, `getLiveState`, `searchFoodLocal`, `aiChat`, `aiVoice`, `reportQueue`, `getWallet`, `addExpense`, `savePlan`, `getCurrentPlan`, `getNews`, `getRouteLocal`. `ENDPOINT_SOURCE` map flips each endpoint mock→live with one word. | §7.2 |
| `services/http.ts` | `fetch` wrapper: base URL, `X-Demo-Persona` header, per-endpoint timeouts (`/live-state` 3 s, `/bootstrap` 10 s, `/ai/chat` 9 s, `/ai/voice` 12 s, others 6 s), parses the error envelope. | §5, §5.8 |
| `services/storage.ts` | All `sf:v1:*` AsyncStorage keys. | §7.1 |
| `services/clock.ts` | `clock_offset_ms = festival_now − Date.now()` on every poll; persisted so the clock keeps ticking offline. | §7.5 |
| `services/offline/` | `dijkstra.ts` (must equal `walking_matrix.json` for all 100 pairs), `foodFilter.ts` (Food Court filters + `solveGroup` mirror of the backend solver), `smartFinder.ts` (offline AI form). | §7.3 |
| `theme/tokens.ts` | Colors, spacing, radius, typography (Barlow Condensed + Inter, tabular numerals for every dynamic number). | §2.2–§2.4 |
| `types/api.ts` | TypeScript mirror of §5 and §6.6, field for field. | §5, §6.6 |

#### Data flow on the phone

```mermaid
sequenceDiagram
  participant App as App launch
  participant S as storage.ts
  participant A as api.ts
  participant B as Backend
  App->>S: read sf:v1:pack
  alt no saved pack
    App->>App: load bundled mocks/bootstrap.json
  end
  App->>App: render immediately
  App->>A: getBootstrap() (background)
  A->>B: GET /api/v1/bootstrap
  B-->>A: festival pack + initial live state
  A->>S: save pack, update clock offset
  loop every 5 s in foreground (one request in flight)
    A->>B: GET /api/v1/live-state
    B-->>A: queues, routed load, offers, news, clock
    A->>S: save if state_version changed
  end
  Note over A: 2 failed polls → network_down → amber banner, offline sources
```

- **Computed locally, always** (identical online/offline, zero latency): Food Court directory, map routing, Now Playing, countdowns, Transport. The server solver is used only through `aiChat` / `aiVoice`.
- **Offline mode:** reads come from cache / local engines, `aiChat` becomes the Offline Smart Finder, mutations throw `offline_unavailable` (nothing is queued).
- **Voice:** `VoiceRecorder.tsx` is the only `expo-audio` importer, mounted only while the AI tab is focused, online and not in Emergency mode. Follow the 10 rules of §2.9 exactly (no recorder calls in cleanup, `safeCall` wrapper, 600 ms min, 15 s max, upload `clip.m4a` as `audio/mp4`).
- **Fixtures:** `shared/fixtures` (David) is the source of truth → `node mobile/scripts/sync-fixtures.mjs` copies into `mobile/mocks/`. The app never imports from `../shared` directly.

### 2.2 Organizer web panel (Bogdan) — `organizer-web/`

A single page projected during the demo, readable from the back of the room.

| Part | Detail |
|---|---|
| Stack | React + Vite + Tailwind + TypeScript. Components read the `--sf-*` CSS variables in `src/index.css` (never Tailwind's default palette); since the Nibiru redesign the panel has **its own palette** (dark/magenta + a daylight theme), separate from the mobile mockup. Tabular-number rule as mobile. |
| Data | `src/api.ts` fetch wrapper that always sends `X-Organizer-Key`. Polls `/live-state` every `VITE_POLL_MS` (2000) and refetches right after each action. |
| Vendor row (one per vendor) | Name · queue pill (level color) · AI-routed load bar (low/moderate/high) · Surge toggle · Flash offer button. |
| Global controls | Clock pin / live · Broadcast form · **Reset Demo State** · (P1) **Simulate 40 groups asking** with distribution readout. |
| Components | `VendorRow`, `SurgeToggle`, `FlashOfferButton`, `ClockControl`, `BroadcastForm`, `ResetButton`, `SimulateButton`, `LoadBar`, `News` (on-every-phone ticker + latest news), `Toast`, `ui` (shared primitives). |
| Hosting | Vercel (steps in `organizer-web/README.md`): root `organizer-web`, `VITE_API_URL` = the Railway URL. |

---

## 3. Backend architecture

### 3.1 Shape of the service

- **One FastAPI app, exactly one Uvicorn worker** (`--workers 1` is mandatory: the festival pack and live cache live in process memory).
- Hosted on **Railway**: `https://stageflow-production-82afcae4.up.railway.app`, region EU West (close to Supabase eu-north-1), 1 replica, serverless **off**, health check `/api/v1/health`, start `uvicorn app.main:app --host 0.0.0.0 --port $PORT --workers 1`, root directory `/backend`. Settings are set in the Railway UI (Railway ignores `railway.json` for new services); full list in `backend/README.md`. The static pack loads **once at startup**: restart the service after any seed change.
- Every module has exactly `router.py`, `schemas.py`, `service.py`.

```text
backend/app/
├── main.py            app factory, CORS, gzip, registers 10 module routers + AI router, wires contracts.services  (Bogdan)
├── core/              config · contracts · auth · errors · db · pack · clock · cache · utils                  (Bogdan)
├── modules/
│   ├── live/          GET /health, /bootstrap, /live-state                                                   (Bogdan)
│   ├── lineup/        now playing, next up (AI tool only, empty router)                                     (Darius)
│   ├── locations/     Dijkstra, GET /locations/route                                                        (Bogdan)
│   ├── food/          GET /food/search                                                                      (Darius)
│   ├── transport/     next departures (AI tool only, empty router)                                          (Darius)
│   ├── queues/        POST /queues/report, QueueService                                                     (Bogdan)
│   ├── wallet/        GET /wallet, POST /wallet/expenses                                                    (Bogdan)
│   ├── news/          GET /news, NewsService                                                                (Bogdan)
│   ├── plans/         POST /plans, GET /plans/current                                                       (Bogdan)
│   └── organizer/     all /organizer/* endpoints, OfferService                                              (Bogdan)
└── ai/                router · orchestrator · llm · intent_rules · tools · solver · ranker · planner · phrasing · simulation  (Darius)
    ├── load.py        RoutedLoadService (routed load, record_recommendation, simulate_groups hook)            (Bogdan)
    └── prompts/       intent_system.md, intent_schema.json, phrasing_ro/en.json, demo_prompts.json, safety_guidance.json  (David)
```

### 3.2 The seam: `core/contracts.py` (§3.4)

The two backend developers never import each other's `service.py`. All cross-module calls go through `contracts.services`, assigned once in `main.py` at startup.

```mermaid
flowchart LR
  subgraph Darius
    ORCH["ai/orchestrator"]
    SIM["ai/simulation.py"]
  end
  subgraph Bogdan
    CLK["core/clock.py<br/>ClockService"]
    CACHE["core/cache.py<br/>LiveCache"]
    LOAD["ai/load.py<br/>RoutedLoadService"]
    LIVE["modules/live<br/>/bootstrap, /live-state"]
    Q["queues/service.py<br/>QueueService"]
    O["organizer/service.py<br/>OfferService"]
    N["news/service.py<br/>NewsService"]
    ORGR["organizer/router.py"]
  end
  SVC{{"contracts.services"}}
  CLK & CACHE & LOAD --> SVC
  Q & O & N --> SVC
  SVC --> LIVE
  SVC --> ORCH
  ORGR -- "set_clock · simulate_groups · invalidate()" --> SVC
```

| Protocol | Implemented by | Used by |
|---|---|---|
| `ClockService` | Bogdan, `core/clock.py` | Everyone; Bogdan's `/organizer/clock` calls `set_clock` |
| `LiveCache` | Bogdan, `core/cache.py` | Every mutation that changes `/live-state` ends with `invalidate()`; Darius calls it after each `record_recommendation` |
| `RoutedLoadService` | Bogdan, `ai/load.py` | Darius's orchestrator calls `record_recommendation` and `get_routed_load`; `/organizer/simulate-groups` calls `simulate_groups`, which runs Darius's `ai/simulation.py` |
| `QueueReadService` → `QueueService` | Bogdan, `modules/queues/service.py` | `/live-state`, AI tools, ranker |
| `OfferReadService` → `OfferService` | Bogdan, `modules/organizer/service.py` | `/live-state`, AI tools, ranker |
| `NewsReadService` → `NewsService` | Bogdan, `modules/news/service.py` | `/live-state` |

Class names and import paths wired by `main.py` are fixed: `app.modules.queues.service.QueueService`, `app.modules.organizer.service.OfferService`, `app.modules.news.service.NewsService`, routers at `app.modules.<name>.router.router` and `app.ai.router.router`. Auth dependencies (`require_persona`, `require_organizer`, `require_persona_or_organizer`) and the error envelope come from `app.core` and are imported, never reimplemented.

### 3.3 Data access

| Data | How it is read |
|---|---|
| **Static tables** — `festival_meta`, `zones`, `zone_edges`, `pois`, `artists`, `performances`, `vendors`, `menu_items`, `transport_routes`, `transport_departures`, `personas`, `persona_favorite_artists` | Loaded **once at startup** into the in-memory festival pack (`core/pack.py`). |
| **Dynamic tables** — `queue_reports`, `organizer_overrides`, `flash_offers`, `news_items`, `demo_clock`, `ai_recommendation_events`, `wallet_expenses`, `plans` | Queried per request; `/live-state` sits behind a **1 s cache** that mutations invalidate. |

- Handlers that call `supabase-py` are plain `def` (threadpool). The two AI handlers are `async def` and use `run_in_threadpool` for Supabase.
- The phone **never** talks to Supabase. RLS is on with no policies; only the backend's service-role key reads.

### 3.4 The live loop (organizer action → phone)

```mermaid
sequenceDiagram
  participant Org as Organizer web
  participant R as /organizer/* (Bogdan)
  participant DB as Supabase
  participant C as LiveCache (Bogdan)
  participant L as /live-state (Bogdan)
  participant P as Phone
  Org->>R: POST /organizer/surge (X-Organizer-Key)
  R->>DB: upsert organizer_overrides
  R->>C: contracts.services.live_cache.invalidate()
  R-->>Org: 200 + refetch /live-state
  P->>L: GET /live-state (next 5 s poll)
  L->>DB: read dynamic tables (cache miss)
  L-->>P: vendor now surge, 25m
  Note over Org,P: worst case ≈ 5 s, typical 2–3 s
```

### 3.5 The AI pipeline (`/ai/chat`, `/ai/voice`) — Darius

```mermaid
flowchart LR
  IN["text / audio clip<br/>+ mode + persona"] --> CHIP{"demo chip?"}
  CHIP -- yes --> INTENT["pre-parsed intent<br/>(no LLM call)"]
  CHIP -- no --> LLM["Gemini intent call<br/>primary, hedged fallback at 2 s<br/>6 s hard wall"]
  LLM -- "fail / timeout" --> RULES["intent_rules.py<br/>RO/EN rules parser"]
  LLM --> INTENT
  RULES --> INTENT
  INTENT --> RESOLVE["entity resolution<br/>(zones, vendors, artists)"]
  RESOLVE --> TOOLS["deterministic tools<br/>solver · capacity-aware ranker<br/>route · lineup · transport"]
  TOOLS --> PHRASE["phrasing.py<br/>RO/EN templates"]
  PHRASE --> OUT["reply + result cards<br/>llm_model_role: primary|fallback|none"]
  TOOLS --> EVENT["record_recommendation()<br/>→ routed load in /live-state"]
```

- `ai/llm.py` is the **only** importer of `google-genai`. Model IDs live only in `.env`, `.env.example`, `core/config.py`. Responses expose `llm_model_role`, never a model ID.
- AI endpoints always return `200` with deterministic content when the LLM fails.
- Solver (§6.3) and capacity-aware ranker (§6.4) are pure functions with tests; the phone mirrors them in `foodFilter.ts`.
- Routed load: each recommendation is recorded; the ranker spreads groups across vendors so the crowd is distributed instead of moving the queue.

### 3.6 Endpoints and owners (§5.1)

| # | Method | Path | Owner | Auth | Tag |
|---|---|---|---|---|---|
| 1 | GET | `/api/v1/health` | Bogdan | none | P0 |
| 2 | GET | `/api/v1/bootstrap` | Bogdan | Persona | P0 |
| 3 | GET | `/api/v1/live-state` | Bogdan | Persona or Organizer | P0 |
| 4 | GET | `/api/v1/food/search` | Darius | Persona | P0 |
| 5 | GET | `/api/v1/locations/route` | Bogdan | Persona | P1 |
| 6 | POST | `/api/v1/ai/chat` | Darius | Persona | P0 |
| 7 | POST | `/api/v1/ai/voice` | Darius | Persona | P0 |
| 8 | POST | `/api/v1/queues/report` | Bogdan | Persona | P0 |
| 9 | GET | `/api/v1/wallet` | Bogdan | Persona | P0 |
| 10 | POST | `/api/v1/wallet/expenses` | Bogdan | Persona | P0 |
| 11 | POST | `/api/v1/plans` | Bogdan | Persona | P1 |
| 12 | GET | `/api/v1/plans/current` | Bogdan | Persona | P1 |
| 13 | GET | `/api/v1/news` | Bogdan | Persona | P1 |
| 14 | POST | `/api/v1/organizer/surge` | Bogdan | Organizer | P0 |
| 15 | POST | `/api/v1/organizer/flash-offer` | Bogdan | Organizer | P0 |
| 16 | POST | `/api/v1/organizer/clock` | Bogdan | Organizer | P0 |
| 17 | POST | `/api/v1/organizer/broadcast` | Bogdan | Organizer | P0 |
| 18 | POST | `/api/v1/organizer/reset` | Bogdan | Organizer | P0 |
| 19 | POST | `/api/v1/organizer/simulate-groups` | Bogdan | Organizer | P1 |

Auth headers: `X-Demo-Persona: <persona UUID>` (fails `401 invalid_persona`), `X-Organizer-Key: <ORGANIZER_KEY>` (fails `401 invalid_organizer_key`). Errors always use the envelope of §5.8.

---

## 4. Repo layout, ownership and branches

| Path | Owner | Branch |
|---|---|---|
| `MAP.md`, `docs/ARCHITECTURE.md`, `docs/tasks/**` | Bogdan (Lead) — changes only via contract PR | `main` |
| `mobile/**` | Pana | `feat/mobile` |
| `backend/app/main.py`, `backend/app/core/**`, `backend/app/modules/{live,locations}/**`, `backend/app/ai/load.py`, `backend/scripts/**`, `backend/tests/{conftest,test_core_dijkstra,test_core_clock}.py`, `backend/requirements.txt`, `backend/Procfile`, `backend/.env.example`, root `package.json` + `scripts/` + `.gitignore` | Bogdan (core takeover, 12 Dec) | `main` |
| `backend/app/modules/{queues,wallet,news,plans,organizer}/**`, `backend/tests/test_community_*.py`, `organizer-web/**` | Bogdan | `feat/organizer` |
| `backend/app/ai/**` (not `load.py`, not `prompts/`), `backend/app/modules/{food,lineup,transport}/**`, `backend/tests/test_core_{solver,ranker,ai,planner}.py` | Darius | `feat/ai-engine` |
| `supabase/**`, `shared/fixtures/**`, `backend/app/ai/prompts/**`, `docs/**` (except the Lead files above), `README.md` | David | `feat/data` (merged into `main` when needed) |

New dependencies, config constants and `contracts.py` changes go through Bogdan.

**Merge cadence at each checkpoint (§3.3):** `git fetch origin` → `git rebase origin/main` → fence check (must print nothing) → local smoke → push → PR → merge commit (no squash, no force-push to `main`).

| Branch | Local smoke before merge |
|---|---|
| `feat/mobile` | `npx tsc --noEmit` and `npx expo-doctor` in `mobile/` |
| `feat/ai-engine`, `feat/organizer` | `pytest backend/tests -q` and `python -c "import app.main"` in `backend/`; plus `npm run build` in `organizer-web/` for Bogdan |
| `feat/data` | `npm run fixtures:regen` gives no diff; `npm test`; re-run the SQL files on a scratch schema; `npm run smoke:api -- <url>` |

**Contract changes** (`MAP.md`, `contracts.py`): proposed in team chat with the exact diff, acknowledged by all four, committed by the Lead as a PR titled `contract: <summary>`. After Hour 6 only additive optional fields.

---

## 5. Environments and secrets

Real `.env` files are **never committed**, including `backend/.env`, whether the repository is private or public. Use ignored local files for development and Railway service variables for deployment. Supabase secret keys and Gemini keys belong only on the backend. Revoke any previously exposed credentials at their providers; old commits and external copies can retain them.

| File | Keys | Values come from |
|---|---|---|
| `backend/.env` | `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY` | David (Supabase) |
| | `GEMINI_API_KEY`, `GEMINI_MODEL`, `GEMINI_MODEL_FALLBACK`, `GEMINI_AUDIO_MIME` | David (key) + Bogdan (model/MIME from smoke gates G3/G4) |
| | `ORGANIZER_KEY`, `APP_ENV`, `PORT`, `CORS_ALLOW_ORIGINS`, `LLM_TOTAL_BUDGET_SECONDS` | `.env.example` defaults |
| `mobile/.env` | `EXPO_PUBLIC_API_URL`, `EXPO_PUBLIC_USE_MOCKS`, `EXPO_PUBLIC_LIVE_POLL_MS`, `EXPO_PUBLIC_DEFAULT_PERSONA_ID` | Bogdan (deployed URL) |
| `organizer-web/.env` | `VITE_API_URL`, `VITE_ORGANIZER_KEY`, `VITE_POLL_MS` | Bogdan (deployed URL) |

Configure the backend credentials in Railway's Variables tab. Never depend on a committed environment file for deployment.

## 6. Local development (§8.1)

| Purpose | Command (repo root) |
|---|---|
| One-time setup | `npm run setup` |
| Backend + organizer | `npm run dev` |
| Backend only | `npm run dev:backend` (port 8000) |
| Organizer only | `npm run dev:organizer` (port 5173) |
| Mobile | `npm run dev:mobile` (or `npm run dev:mobile:tunnel` on isolated Wi-Fi), then press `a` for the Android emulator |
| Tests | `npm run test` |
| Gemini smoke | `npm run smoke:gemini` (add `-- clip.m4a` for the audio gate G4) |
| API smoke (any backend) | `npm run smoke:api -- https://stageflow-production-82afcae4.up.railway.app` (add `--write` for the organizer flow; changes the shared DB) |
| Rebuild fixtures from `MAP.md` | `npm run fixtures:regen`, then `npm test` |

**Phone preview on Windows (§8.1.1):** Android Studio emulator (Pixel AVD) beside VS Code, optionally embedded with the EmbeDroid extension. Use mock mode for UI work; for a local backend set `EXPO_PUBLIC_API_URL=http://10.0.2.2:8000` (the emulator's address for the PC). Mic, haptics and offline still have to be checked on physical phones.
