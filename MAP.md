# MAP.md — STAGEFLOW (HACKSTAGE 2026 · Live & Festivals track)

> **Status: FROZEN CONTRACT.** Every agent reads this file fully before writing anything.
> If code and this file disagree, this file wins. Changes go through the Contract Change Protocol (§3.3).
> All festival data is synthetic and flagged `is_demo: true`. StageFlow is not affiliated with any real festival.

**Read order for agents:** §3 (your fence) → §5 (API contract) → §4 (data) → your section of §8 → your boot prompt in §9.

**Global conventions (apply everywhere):**

| Topic | Rule |
|---|---|
| Money | Integer `bani` only (`1200` = `12 RON`). Never floats. Field names end in `_bani`. |
| Time | All API timestamps are ISO-8601 UTC with `Z`. Durations are integer minutes. Festival timezone is `Europe/Bucharest`; conversion to local happens only in UI. |
| IDs | Static entities (zones, vendors, menu items, artists, performances, POIs, routes) use frozen text slugs from §4. Generated rows (reports, offers, events, expenses, plans, news) use UUID v4. |
| Coordinates | Integer grid `0..1000` on both axes, origin top-left, `y` grows downward (SVG convention). East (sea) is at high `x`. |
| Two clocks | **Festival clock** (demo-overridable) drives lineup, countdowns, transport. **Real server UTC** drives every rolling window (queue reports, rate limits, routed load, offer expiry). Never mix them. |
| Null vs empty | `allergens: null` = unverified. `allergens: []` = verified none. Never substitute one for the other. |
| Demo flag | Every top-level API response carries `"is_demo": true`. |
| Abbreviation | No placeholders anywhere in code, fixtures or docs. |

---

## 1. System Architecture Overview

```mermaid
flowchart LR
  subgraph PHONE["Mobile app - Expo SDK 58 - Expo Go"]
    UI["4 tabs + header + stack screens"]
    ADAPTER["services/api.ts adapter<br/>mock / live / offline switch"]
    OFFLINE["Offline engine<br/>Dijkstra + food filter + Smart Finder"]
    STORE[("AsyncStorage festival pack<br/>+ bundled seed pack")]
    VOICE["VoiceRecorder<br/>expo-audio, mounted on focus only"]
  end

  subgraph ORG["Organizer Web - React + Vite + Tailwind"]
    PANEL["5 controls + AI-routed load bars"]
  end

  subgraph API["FastAPI monolith - exactly 1 Uvicorn worker"]
    ROUTERS["/api/v1 routers"]
    SEAM{{"core/contracts.py<br/>frozen schemas + service protocols"}}
    A2MOD["Agent 2 modules<br/>live, lineup, locations, food, transport"]
    A3MOD["Agent 3 modules<br/>queues, wallet, news, plans, organizer"]
    ORCH["AI orchestrator<br/>1 intent call, hedged primary + fallback"]
    TOOLS["Deterministic tools<br/>solver + capacity-aware ranker + phrasing templates"]
    MEM[("In-memory festival pack<br/>+ 1 s live-state cache")]
  end

  GEMINI["Gemini via google-genai<br/>intent JSON + audio transcript<br/>model IDs from env: primary + fallback"]
  DB[("Supabase Postgres<br/>via supabase-py over HTTPS<br/>service-role key, RLS on")]

  UI --> ADAPTER
  VOICE --> ADAPTER
  ADAPTER -- "GET /bootstrap once" --> ROUTERS
  ADAPTER -- "GET /live-state every 5 s" --> ROUTERS
  ADAPTER -- "POST /ai/chat, /ai/voice, mutations" --> ROUTERS
  ADAPTER <--> STORE
  ADAPTER --> OFFLINE
  OFFLINE --> STORE
  PANEL -- "X-Organizer-Key, poll every 2 s" --> ROUTERS
  ROUTERS --> A2MOD
  ROUTERS --> A3MOD
  ROUTERS --> ORCH
  A2MOD <--> SEAM
  A3MOD <--> SEAM
  ORCH --> TOOLS
  ORCH -- "6 s total budget" --> GEMINI
  TOOLS <--> SEAM
  A2MOD --> MEM
  TOOLS --> MEM
  MEM --> DB
  A3MOD --> DB
```

**Request path in one sentence:** the LLM is called once to turn text or audio into an intent JSON; Python resolves entities, runs the solver and ranker, and writes the reply from bilingual templates. The LLM never produces a number, a price, a time or a vendor choice.

**Live path in one sentence:** an Organizer action writes to Supabase, invalidates the in-process live cache, and every phone sees it on its next `/live-state` poll (worst case 5 s, typical 2–3 s).

---

## 2. Design System Tokens, Tech Stack Locks & UX Rules

### 2.1 Brand

| Item | Value |
|---|---|
| Brand name | `STAGEFLOW` (always uppercase in the logo lockup) |
| Tagline EN | Own the night. Skip the chaos. |
| Tagline RO | Trăiește festivalul. Sari peste cozi. |
| Direction | Midnight Festival Utility / Tactile Neo-Editorial Dark Mode |
| Forbidden | Purple or blue AI gradients, white cards, glassmorphism, drop shadows heavier than a 1 px hairline, emoji as icons inside buttons (emoji allowed only in news titles and the zone pill). |

### 2.2 Color tokens (identical names in `mobile/theme/tokens.ts` and Organizer CSS variables)

| Token (mobile) | CSS variable (web) | Hex | Use |
|---|---|---|---|
| `color.canvas` | `--sf-canvas` | `#09090B` | Screen background |
| `color.surface` | `--sf-surface` | `#141418` | Cards |
| `color.surfaceRaised` | `--sf-surface-raised` | `#1C1C22` | Sheets, modals, pressed states, inputs |
| `color.hairline` | `--sf-hairline` | `#272730` | 1 px borders, dividers |
| `color.text` | `--sf-text` | `#F5F5F7` | Primary text |
| `color.textMuted` | `--sf-text-muted` | `#9A9AA6` | Secondary text, captions |
| `color.accent` | `--sf-accent` | `#CCFF00` | Primary CTA, active tab, live pulse, voice waveform, route polyline, current-zone beacon |
| `color.onAccent` | `--sf-on-accent` | `#09090B` | Text and icons on Acid Lime |
| `color.mint` | `--sf-mint` | `#00E676` | Short queue, verified dietary tag |
| `color.amber` | `--sf-amber` | `#FFB020` | Moderate queue, flash offer, allergen-unverified badge |
| `color.crimson` | `--sf-crimson` | `#FF3B30` | Queue surge, Emergency 112, errors |
| `color.cyan` | `--sf-cyan` | `#00D4FF` | Transport, info |

Tinted fills are always the semantic color at 14% opacity over `surface` (hex alpha `24`), with the full-strength color for text and a 1 px border at 40% opacity (hex alpha `66`). Example: short-queue pill background `#00E67624`, border `#00E67666`, text `#00E676`.

### 2.3 Spacing, radius, sizing

| Token | Value |
|---|---|
| `space` scale | `4, 8, 12, 16, 20, 24, 32, 40` (names `xs, sm, md, lg, xl, 2xl, 3xl, 4xl`) |
| Screen horizontal padding | `16` |
| Card padding | `16` |
| Gap between cards | `12` |
| `radius.sm` | `8` (badges) |
| `radius.md` | `12` (cards, inputs) |
| `radius.lg` | `20` (bottom sheets top corners, hero cards) |
| `radius.pill` | `999` (pills, chips) |
| Minimum touch target | `48 x 48` |
| Top header height | `52` + safe-area top |
| Bottom tab bar height | `64` + safe-area bottom |
| Center AI tab button | `56` circle, `color.accent` fill, `color.onAccent` icon, raised `12` above the bar |
| Push-to-talk button | `88` circle, `color.accent`, centered `24` above the tab bar |
| Hairline | `1` px `color.hairline` |

### 2.4 Typography

Fonts load through `expo-font` with `@expo-google-fonts/barlow-condensed` and `@expo-google-fonts/inter` (both work in Expo Go and cover Romanian `ă â î ș ț`). The Organizer panel loads the same two families.

| Style | Family / weight | Size / line height | Notes |
|---|---|---|---|
| `displayXl` | Barlow Condensed 800 | 40 / 44 | Uppercase, letter spacing 0.5. Screen titles, artist names in hero. |
| `displayLg` | Barlow Condensed 700 | 28 / 32 | Uppercase. Card titles, vendor names. |
| `displayMd` | Barlow Condensed 700 | 20 / 24 | Uppercase. Section headers, pill labels. |
| `bodyLg` | Inter 500 | 17 / 24 | AI reply text. |
| `body` | Inter 400 | 15 / 22 | Default. |
| `caption` | Inter 500 | 13 / 18 | Metadata, freshness lines. |
| `micro` | Inter 600 | 11 / 14 | Uppercase, letter spacing 0.8. Badges. |
| `numberHero` | Inter 800 | 44 / 48 | Countdown, remaining budget. `fontVariant: ['tabular-nums']`. |
| `numberMd` | Inter 700 | 17 / 22 | Prices, minutes inside pills. `fontVariant: ['tabular-nums']`. |

**Number rule:** every dynamic number (price, queue minutes, walking minutes, countdown, percentage) renders in Inter with `fontVariant: ['tabular-nums']` (web: `font-variant-numeric: tabular-nums`). Never render dynamic numbers in Barlow Condensed.

**Money formatting:** `formatRon(bani, lang)` → English UI chrome: `46.40 RON` (whole amounts as `12 RON`). Romanian AI replies: `46,40 lei` (whole amounts as `12 lei`).

### 2.5 Queue and status thresholds (single source of truth)

| Level | Condition on `estimated_minutes` | Color | Pill text |
|---|---|---|---|
| `short` | `0..5` | `mint` | `3m` |
| `moderate` | `6..14` | `amber` | `12m` |
| `surge` | `>= 15` | `crimson` | `25m` |
| `unknown` | `null` | `textMuted` | `?` |

| Load level | Condition | Display |
|---|---|---|
| `high` | `queue_minutes_projected >= 15` or `routed_people_10min >= throughput_people_per_10min` | Crimson bar |
| `moderate` | not high and `routed_people_10min * 2 >= throughput_people_per_10min` | Amber bar |
| `low` | otherwise | Mint bar |

### 2.6 Card anatomy (mobile, applies to AI cards, Food Court rows and Map sheets)

A `food_option` card renders top to bottom:

1. **Row 1:** vendor name (`displayLg`) left; price badge right (`numberMd`, total for the group; struck-through pre-discount total in `textMuted` when an offer applies).
2. **Row 2 pills (left to right, fixed order):** queue pill (level color, shows `queue_minutes_projected`, with `now 2m` caption when projected differs from now) · walking pill (cyan, `3 min walk`) · total pill (`text` on `surfaceRaised`, `9 min total`) · offer pill (amber, `⚡ -20%`) when present.
3. **Row 3:** picks list, one line per pick: `3 x Toast cu Halloumi` with dietary tags as mint micro badges.
4. **Row 4 warnings (only when present):** amber badge `Allergens unverified — confirm at stand.` · crimson badge `Surging — only option that fits.` · cyan badge `Eat on the way — no time to sit.` · muted line `Queue data from HH:MM — load balancing paused offline.`
5. **Row 5 actions:** max 2 buttons, `48` high. Primary (lime): `View on Map`. Secondary (outline hairline): `Open Menu`.

Other cards reuse rows 1, 2 and 5 with their own pills (see §6.6).

AI screen layout rule: reply text (max 3 sentences, `bodyLg`) above cards; max 2 food cards per reply; cards never scroll horizontally.

### 2.7 Haptics (`expo-haptics`)

| Event | Call |
|---|---|
| Zone selected | `selectionAsync()` |
| Queue report submitted | `notificationAsync(Success)` |
| Push-to-talk press | `impactAsync(Medium)` |
| Push-to-talk release | `impactAsync(Light)` |
| Offline toggle | `impactAsync(Heavy)` |
| Error toast | `notificationAsync(Error)` |

### 2.8 Tech stack locks

| Area | Lock |
|---|---|
| Mobile runtime | **Expo SDK 58** running in store **Expo Go** (see `docs/DECISIONS.md` D-01: store Expo Go runs only the latest SDK, so SDK 55 cannot be used with Expo Go). Create with `npx create-expo-app@latest`, confirm `expo` major is `58` in `package.json`, install every Expo/React Native package with `npx expo install <name>` (never plain `npm install` for those). |
| Mobile language | TypeScript `strict: true`. |
| Mobile libraries | Expo Router, Zustand, React Native `StyleSheet` only (no NativeWind, no styled-components), `react-native-svg`, `react-native-reanimated`, `react-native-gesture-handler`, `expo-audio`, `expo-haptics`, `expo-font`, `@react-native-async-storage/async-storage`. No native module outside Expo Go. No `expo-av`. No NetInfo (offline is detected from failed polls, §7.4). |
| Backend | Python 3.12, FastAPI, Uvicorn (**`--workers 1`, mandatory: the live cache and festival pack are in-process**), Pydantic v2, `supabase-py` with the service-role key, `google-genai`. Module layout is exactly `router.py`, `schemas.py`, `service.py` per module. |
| Backend data access | Static tables are loaded once at startup into the in-memory festival pack. Only dynamic tables (`queue_reports`, `organizer_overrides`, `flash_offers`, `news_items`, `demo_clock`, `ai_recommendation_events`, `wallet_expenses`, `plans`) are queried per request, behind a 1 s cache for `/live-state`. Route handlers that call `supabase-py` are plain `def` (FastAPI runs them in its threadpool); the two AI handlers are `async def` and call Supabase through `run_in_threadpool`. |
| AI | One provider (Gemini through `google-genai`), one API key. Model IDs are read only from env (`GEMINI_MODEL`, `GEMINI_MODEL_FALLBACK`) and referenced only in `.env`, `.env.example` and `backend/app/core/config.py`. Responses to users report `llm_model_role` (`primary`, `fallback`, `none`), never a model ID. |
| Organizer web | React, Vite, Tailwind CSS, TypeScript. Design tokens are the CSS variables of §2.2 declared in `organizer-web/src/index.css`; components use those variables, not Tailwind's default palette. |
| Hosting | Backend on Railway (preferred: no idle sleep) or Render. Start command: `uvicorn app.main:app --host 0.0.0.0 --port $PORT --workers 1`. Organizer web on Vercel or Netlify. |

### 2.9 `expo-audio` isolation pattern (mandatory, mobile)

1. `mobile/components/voice/VoiceRecorder.tsx` is the **only** file in the repo that imports `expo-audio`.
2. The AI tab renders `VoiceRecorder` **only while the tab is focused, the app is online and the mode is not Emergency** (`useIsFocused()` gate in the parent). Leaving the tab unmounts it, so the native recorder object is created and released together with focus and never survives a navigation transition or a hidden screen.
3. Inside the component, `useAudioRecorder(RecordingPresets.HIGH_QUALITY)` is called exactly once, at the top, with the preset constant itself (stable identity; never a fresh object literal, never `LOW_QUALITY`). Output is `.m4a` (AAC) on iOS and Android.
4. **No recorder method is ever called from an effect cleanup or unmount path.** The hook releases its native object before later cleanups run; calling `stop()` there throws `NativeSharedObjectNotFoundException`. If the component unmounts mid-recording, the clip is discarded.
5. Parent callbacks are stored in refs (`onResultRef.current = onResult` on every render); the component's effects have empty dependency arrays. A `mountedRef` guards every state update after an `await`.
6. Every recorder call (`prepareToRecordAsync`, `record`, `stop`, reading `uri`) goes through one `safeCall` wrapper: on any throw it resets the state machine to `idle`, shows the toast `Voice unavailable — type or tap a prompt.` and never rethrows.
7. Press flow: on first press call `AudioModule.requestRecordingPermissionsAsync()`; then `setAudioModeAsync({ allowsRecording: true, playsInSilentMode: true })`; then `prepareToRecordAsync()`; then `record()`. Release flow: `await stop()`, read `recorder.uri`, upload as multipart field `audio` with `name: 'clip.m4a'` and `type: 'audio/mp4'`.
8. Guards: clips shorter than `600 ms` are ignored silently (accidental tap); recording auto-stops at `15 s`.
9. State machine: `idle → requesting_permission → recording → uploading → idle` (or `→ error → idle`). The waveform animates only in `recording`.
10. The text input and the 3 demo prompt chips are rendered by the AI screen itself, outside `VoiceRecorder`, so they keep working when voice fails.

### 2.10 `.env.example` contracts

`mobile/.env.example`

```dotenv
EXPO_PUBLIC_API_URL=https://replace-with-deployed-backend.example.com
EXPO_PUBLIC_USE_MOCKS=true
EXPO_PUBLIC_LIVE_POLL_MS=5000
EXPO_PUBLIC_DEFAULT_PERSONA_ID=a1111111-1111-4111-8111-111111111111
```

`backend/.env.example`

```dotenv
APP_ENV=demo
PORT=8000
CORS_ALLOW_ORIGINS=*
SUPABASE_URL=https://replace-with-project-ref.supabase.co
SUPABASE_SERVICE_ROLE_KEY=replace-with-service-role-key
ORGANIZER_KEY=stageflow-organizer-demo
GEMINI_API_KEY=replace-with-gemini-api-key
GEMINI_MODEL=gemini-3.5-flash-lite
GEMINI_MODEL_FALLBACK=gemini-3.8-flash
GEMINI_AUDIO_MIME=audio/mp4
LLM_TOTAL_BUDGET_SECONDS=6.0
VOICE_BUDGET_SECONDS=13.0
```

`organizer-web/.env.example`

```dotenv
VITE_API_URL=https://replace-with-deployed-backend.example.com
VITE_ORGANIZER_KEY=stageflow-organizer-demo
VITE_POLL_MS=2000
```

Notes: real `.env` files are never committed. `VITE_ORGANIZER_KEY` ships inside the web bundle; that is accepted for a demo-only key and must be stated honestly if a judge asks. `GEMINI_AUDIO_MIME` is set to whichever MIME type passed the Hour-0 smoke test (§8.2).

---

## 3. Monorepo Tree, Ownership Locks, Branch Protocol, `contracts.py`

### 3.1 Directory tree with hard owner locks

```text
stageflow/
├── MAP.md                                  [OWNER: Team Lead (human) — frozen contract]
├── README.md                               [OWNER: Agent 4]
├── package.json                            [OWNER: Agent 2 — Wave 0 only, root dev scripts, then frozen]
├── .gitignore                              [OWNER: Agent 2 — Wave 0 only, then frozen]
│
├── mobile/                                 [OWNER: Agent 1]
│   ├── app.json
│   ├── package.json
│   ├── tsconfig.json
│   ├── .env.example
│   ├── app/
│   │   ├── _layout.tsx                     root stack, fonts, bootstrap hydration, polling start
│   │   ├── (tabs)/
│   │   │   ├── _layout.tsx                 4-tab bar + persistent header
│   │   │   ├── live.tsx
│   │   │   ├── map.tsx
│   │   │   ├── ai.tsx                      Copilot / Planner / Emergency segmented control
│   │   │   └── wallet.tsx                  Budget / My Plan segmented control
│   │   ├── food/
│   │   │   ├── index.tsx                   Food Court Directory
│   │   │   └── [vendorId].tsx              Vendor Digital Menu
│   │   ├── transport.tsx
│   │   ├── emergency.tsx
│   │   ├── news.tsx
│   │   └── settings.tsx                    profile, dietary, favorites, wallet permission, persona switcher
│   ├── components/
│   │   ├── ui/                             Pill, Chip, Button, Card, Sheet, Toast, SegmentedControl, Header
│   │   ├── cards/                          one component per result card type of §6.6
│   │   ├── map/                            FestivalMap, ZoneNode, VendorPin, PoiPin, RoutePolyline, PinSheet
│   │   ├── sheets/                         ZoneSheet, ReportQueueSheet, AddExpenseSheet
│   │   └── voice/VoiceRecorder.tsx         the only importer of expo-audio
│   ├── theme/tokens.ts
│   ├── stores/                             session.ts, festival.ts, live.ts, wallet.ts (Zustand)
│   ├── services/
│   │   ├── api.ts                          single adapter: mock / live / offline (§7.2)
│   │   ├── http.ts                         fetch wrapper, headers, timeouts, error envelope parsing
│   │   ├── storage.ts                      AsyncStorage keys of §7.1
│   │   ├── clock.ts                        festival clock from offset (§7.5)
│   │   └── offline/
│   │       ├── dijkstra.ts                 mirror of backend shortest path (§7.3)
│   │       ├── foodFilter.ts               mirror of solver hard filters (§7.3)
│   │       └── smartFinder.ts              Offline Smart Finder (§7.3)
│   ├── mocks/                              GENERATED copy of /shared/fixtures — never hand-edited
│   ├── scripts/sync-fixtures.mjs           copies ../shared/fixtures/*.json into ./mocks
│   └── types/api.ts                        TypeScript mirror of §5 and §6.6
│
├── backend/
│   ├── requirements.txt                    [OWNER: Agent 2]
│   ├── Procfile                            [OWNER: Agent 2]
│   ├── .env.example                        [OWNER: Agent 2]
│   ├── scripts/smoke_gemini.py             [OWNER: Agent 2]
│   ├── tests/
│   │   ├── test_core_ranker.py             [OWNER: Agent 2]
│   │   ├── test_core_solver.py             [OWNER: Agent 2]
│   │   ├── test_core_dijkstra.py           [OWNER: Agent 2]
│   │   ├── test_core_clock.py              [OWNER: Agent 2]
│   │   ├── test_community_queues.py        [OWNER: Agent 3]
│   │   └── test_community_organizer.py     [OWNER: Agent 3]
│   └── app/
│       ├── main.py                         [OWNER: Agent 2] app factory, CORS, router registration, services wiring
│       ├── core/                           [OWNER: Agent 2]
│       │   ├── config.py                   env + every constant of §6.1
│       │   ├── contracts.py                frozen seam (§3.4)
│       │   ├── auth.py                     require_persona, require_organizer, require_persona_or_organizer
│       │   ├── errors.py                   normalized error envelope (§5.8)
│       │   ├── db.py                       supabase-py client singleton
│       │   ├── pack.py                     in-memory festival pack (static tables)
│       │   ├── clock.py                    ClockService implementation
│       │   └── cache.py                    LiveCache implementation (1 s TTL + invalidate)
│       ├── modules/
│       │   ├── live/                       [OWNER: Agent 2] GET /health, /bootstrap, /live-state
│       │   ├── lineup/                     [OWNER: Agent 2] now playing, next up, next favorite
│       │   ├── locations/                  [OWNER: Agent 2] Dijkstra, GET /locations/route
│       │   ├── food/                       [OWNER: Agent 2] GET /food/search
│       │   ├── transport/                  [OWNER: Agent 2] next departures, last-shuttle flag
│       │   ├── queues/                     [OWNER: Agent 3] POST /queues/report, QueueReadService
│       │   ├── wallet/                     [OWNER: Agent 3] GET /wallet, POST /wallet/expenses
│       │   ├── news/                       [OWNER: Agent 3] NewsReadService
│       │   ├── plans/                      [OWNER: Agent 3] POST /plans, GET /plans/current
│       │   └── organizer/                  [OWNER: Agent 3] all /organizer endpoints, OfferReadService
│       └── ai/                             [OWNER: Agent 2, except prompts/]
│           ├── router.py                   POST /ai/chat, POST /ai/voice
│           ├── schemas.py
│           ├── orchestrator.py             budget, hedging, fallback chain
│           ├── llm.py                      the only importer of google-genai
│           ├── intent_rules.py             deterministic RO/EN intent parser (fallback)
│           ├── tools.py                    tool functions of §6.2
│           ├── solver.py                   group budget + time feasibility (§6.3)
│           ├── ranker.py                   rank_food_options (§6.4)
│           ├── load.py                     RoutedLoadService implementation
│           ├── planner.py                  deterministic itinerary builder (§6.7)
│           ├── phrasing.py                 renders reply text from templates
│           └── prompts/                    [OWNER: Agent 4]
│               ├── intent_system.md        system prompt for the single intent call
│               ├── intent_schema.json      JSON schema of the intent object (§6.5)
│               ├── phrasing_ro.json        Romanian reply templates
│               ├── phrasing_en.json        English reply templates
│               ├── demo_prompts.json       the 3 one-tap chips per mode
│               └── safety_guidance.json    verified emergency guidance entries
│
├── organizer-web/                          [OWNER: Agent 3]
│   ├── package.json
│   ├── vite.config.ts
│   ├── index.html
│   ├── .env.example
│   └── src/
│       ├── main.tsx
│       ├── App.tsx                         the single page
│       ├── index.css                       CSS variables of §2.2
│       ├── api.ts                          fetch wrapper with X-Organizer-Key
│       └── components/                     VendorRow, SurgeToggle, FlashOfferButton, ClockControl, BroadcastForm, ResetButton, SimulateButton, LoadBar
│
├── supabase/                               [OWNER: Agent 4]
│   ├── migrations/0001_schema.sql          DDL of §4.1, verbatim
│   ├── seed/0002_seed_static.sql           all static seed rows of §4.2–§4.4
│   └── seed/0003_reset_baseline.sql        SQL equivalent of Demo Reset (§5.9) for manual recovery
│
├── shared/
│   └── fixtures/                           [OWNER: Agent 4]
│       ├── bootstrap.json                  full festival pack, every seed row, shape of §5.2
│       ├── live_state.json                 shape of §5.3, baseline state
│       ├── live_state_surge.json           shape of §5.3, after surge + flash offer
│       ├── food_search_demo.json           exactly the response of §5.4
│       ├── ai_chat_demo.json               exactly the response of §5.5
│       ├── ai_voice_demo.json              exactly the response of §5.6
│       ├── wallet_demo.json                shape of §5.9 GET /wallet
│       ├── walking_matrix.json             all-pairs minutes of §4.3 for Dijkstra parity tests
│       └── error_envelope.json             shape of §5.8
│
└── docs/                                   [OWNER: Agent 4]
    ├── DECISIONS.md                        D-01 onward, smoke test results
    ├── DEMO_RUNBOOK.md                     copy of §8.5 plus rehearsal notes
    └── QA_CHECKLIST.md                     per-wave acceptance checks
```

### 3.2 Guardrails per agent

| Agent | Tool / model | Branch | May edit | Must never edit |
|---|---|---|---|---|
| Agent 1 — Mobile & Design System | Codex (GPT-6.3 Astra) | `feat/mobile` | `mobile/**` | `backend/**`, `organizer-web/**`, `supabase/**`, `shared/**`, `docs/**`, root files |
| Agent 2 — Backend Core, Graph & AI | Claude Code (Opus 5.5) | `feat/backend-core` | `backend/app/main.py`, `backend/app/core/**`, `backend/app/modules/{live,lineup,locations,food,transport}/**`, `backend/app/ai/**` except `prompts/`, `backend/scripts/**`, `backend/tests/test_core_*.py`, `backend/requirements.txt`, `backend/Procfile`, `backend/.env.example`; root `package.json` and `.gitignore` in Wave 0 only | `backend/app/ai/prompts/**`, `backend/app/modules/{queues,wallet,news,plans,organizer}/**` after the Wave 0 stub commit, `mobile/**`, `organizer-web/**`, `supabase/**`, `shared/**`, `docs/**` |
| Agent 3 — Community Backend & Organizer Web | Codex (GPT-6.3 Astra) | `feat/organizer` | `backend/app/modules/{queues,wallet,news,plans,organizer}/**`, `backend/tests/test_community_*.py`, `organizer-web/**` | `backend/app/main.py`, `backend/app/core/**`, `backend/app/ai/**`, `backend/requirements.txt`, `mobile/**`, `supabase/**`, `shared/**`, `docs/**` |
| Agent 4 — Data, Fixtures, Prompts, QA & Demo Ops | Gemini Pro (Gemini 4 Neon / Carbon) | `feat/data` | `supabase/**`, `shared/fixtures/**`, `backend/app/ai/prompts/**`, `docs/**`, `README.md` | Everything else |

If Agent 3 needs a new Python dependency, Agent 3 asks Agent 2 in team chat; Agent 2 adds it to `requirements.txt`.

### 3.3 GitHub branch and fence protocol

1. **Wave 0 bootstrap commit** is made by Agent 2 directly on `main` (the only direct commit to `main`): root files, backend skeleton, `contracts.py`, `main.py` with every router registered, and stub `router.py` / `schemas.py` / `service.py` files for all five Agent 3 modules that satisfy the protocols of §3.4 by returning baseline data. After this commit the Agent 3 folders belong to Agent 3.
2. Each agent then works only on its branch from §3.2, created from `main` after the bootstrap commit.
3. **Merge cadence:** at each checkpoint of §8.3 every developer runs, in order:
   `git fetch origin` → `git rebase origin/main` → fence check (below) → local smoke (below) → push → open PR → merge with a merge commit. No squash, no force-push to `main`.
4. **Fence check** — the command must print nothing; any printed path means the fence was crossed and the change is reverted before merging:

   | Branch | Fence check command |
   |---|---|
   | `feat/mobile` | `git diff --name-only origin/main...HEAD \| grep -v '^mobile/'` |
   | `feat/backend-core` | `git diff --name-only origin/main...HEAD \| grep -vE '^(backend/app/main\.py\|backend/app/core/\|backend/app/modules/(live\|lineup\|locations\|food\|transport)/\|backend/app/ai/\|backend/scripts/\|backend/tests/test_core_\|backend/requirements\.txt\|backend/Procfile\|backend/\.env\.example)'` and additionally `git diff --name-only origin/main...HEAD \| grep '^backend/app/ai/prompts/'` |
   | `feat/organizer` | `git diff --name-only origin/main...HEAD \| grep -vE '^(backend/app/modules/(queues\|wallet\|news\|plans\|organizer)/\|backend/tests/test_community_\|organizer-web/)'` |
   | `feat/data` | `git diff --name-only origin/main...HEAD \| grep -vE '^(supabase/\|shared/fixtures/\|backend/app/ai/prompts/\|docs/\|README\.md)'` |

5. **Local smoke before every merge:** backend branches run `pytest backend/tests -q` and `python -c "import app.main"` from `backend/`; mobile runs `npx tsc --noEmit` and `npx expo-doctor` from `mobile/`; organizer runs `npm run build` from `organizer-web/`; data validates every fixture with `python -m json.tool` and re-runs both SQL files on a scratch Supabase schema.
6. **Contract Change Protocol:** nobody edits `MAP.md` or `contracts.py` on a feature branch. A change is proposed in team chat with the exact diff, acknowledged by all four developers, then committed by the Team Lead as a PR titled `contract: <summary>`. Agent 4 updates fixtures in the same hour. Additive optional fields are allowed after Hour 6; renames and removals are forbidden after Hour 6.
7. **Fixtures flow one way:** `shared/fixtures` is the source of truth. Agent 1 runs `node mobile/scripts/sync-fixtures.mjs` after every pull and commits the regenerated `mobile/mocks/`. Metro does not resolve files outside the project root reliably, so the app never imports from `../shared` directly.
8. `main` deploys continuously to the backend host. A red deploy is fixed or reverted within 15 minutes by whoever merged last.

### 3.4 `backend/app/core/contracts.py` — exact interface specification

Frozen after the Wave 0 commit. Shown as signatures only; Agent 2 writes the file, Agent 3 implements the protocols marked `Agent 3`.

```python
# backend/app/core/contracts.py — INTERFACE SPECIFICATION (signatures only)
from dataclasses import dataclass
from datetime import datetime
from typing import Literal, Protocol
from uuid import UUID
from pydantic import BaseModel

QueueSource = Literal["crowd", "organizer_override", "baseline", "unknown"]
QueueLevel = Literal["short", "moderate", "surge", "unknown"]
Confidence = Literal["high", "medium", "low", "none"]
LoadLevel = Literal["low", "moderate", "high"]
ClockMode = Literal["live", "pinned"]
NewsKind = Literal["announcement", "schedule_change", "flash_offer", "safety"]
RecommendationSource = Literal["ai_chat", "ai_voice", "smart_finder", "simulation"]

class FestivalClock(BaseModel):
    mode: ClockMode
    festival_now: datetime          # UTC
    server_now: datetime            # UTC, real time

class EffectiveQueue(BaseModel):
    vendor_id: str
    estimated_minutes: int | None   # None only when source == "unknown"
    level: QueueLevel
    source: QueueSource
    sample_size: int                # unique crowd reporters in the window; 0 for other sources
    confidence: Confidence
    updated_at: datetime | None     # real UTC of newest contributing row

class ActiveOffer(BaseModel):
    id: UUID
    vendor_id: str
    title: str
    discount_percent: int           # 5..50
    starts_at: datetime             # real UTC
    ends_at: datetime               # real UTC
    is_demo: bool

class NewsItem(BaseModel):
    id: UUID
    kind: NewsKind
    title: str
    body: str
    vendor_id: str | None
    created_at: datetime            # real UTC
    is_demo: bool

class RoutedLoad(BaseModel):
    vendor_id: str
    routed_people_10min: int
    queue_minutes_projected: int | None
    load_level: LoadLevel

class SimulationVendorCount(BaseModel):
    vendor_id: str
    groups: int
    people: int

class SimulationSummary(BaseModel):
    groups: int
    people: int
    distribution: list[SimulationVendorCount]

class ClockService(Protocol):                       # implemented by Agent 2 in core/clock.py
    def get_festival_now(self) -> FestivalClock: ...
    def set_clock(self, mode: ClockMode, pinned_festival_time: datetime | None) -> FestivalClock: ...

class QueueReadService(Protocol):                   # implemented by Agent 3 in modules/queues/service.py
    def get_effective_queues(self) -> dict[str, EffectiveQueue]: ...   # key = vendor_id, one entry per vendor

class OfferReadService(Protocol):                   # implemented by Agent 3 in modules/organizer/service.py
    def get_active_offers(self) -> list[ActiveOffer]: ...

class NewsReadService(Protocol):                    # implemented by Agent 3 in modules/news/service.py
    def get_latest_news(self, limit: int = 10) -> list[NewsItem]: ...  # newest first

class RoutedLoadService(Protocol):                  # implemented by Agent 2 in ai/load.py
    def get_routed_load(self, exclude_actor_key: str | None = None) -> dict[str, RoutedLoad]: ...
    def record_recommendation(self, vendor_id: str, group_size: int, actor_key: str,
                              persona_id: UUID | None, source: RecommendationSource) -> None: ...
    def simulate_groups(self, groups: int = 40) -> SimulationSummary: ...

class LiveCache(Protocol):                          # implemented by Agent 2 in core/cache.py
    def invalidate(self) -> None: ...

@dataclass
class Services:
    clock: ClockService
    queues: QueueReadService
    offers: OfferReadService
    news: NewsReadService
    routed_load: RoutedLoadService
    live_cache: LiveCache

services: Services                                  # assigned exactly once, in main.py, at startup

def get_festival_now() -> FestivalClock: ...        # delegates to services.clock
def get_effective_queues() -> dict[str, EffectiveQueue]: ...   # delegates to services.queues
def get_active_offers() -> list[ActiveOffer]: ...   # delegates to services.offers
```

Seam rules:

1. No module imports another module's `service.py`. Cross-module calls go only through `contracts.services` or the three module-level functions.
2. Fixed class names and import paths that `main.py` wires (never renamed): `app.modules.queues.service.QueueService`, `app.modules.organizer.service.OfferService`, `app.modules.news.service.NewsService`; routers are `app.modules.<name>.router.router` for all ten modules and `app.ai.router.router`.
3. Every Agent 3 mutation that changes what `/live-state` returns (queue report, surge, flash offer, clock, broadcast, reset, simulate) ends with `contracts.services.live_cache.invalidate()`.
4. Agent 3's clock endpoint calls `contracts.services.clock.set_clock(...)`; it never writes `demo_clock` itself. Agent 3's simulate endpoint calls `contracts.services.routed_load.simulate_groups(...)`.
5. Auth dependencies come from `app.core.auth` (Agent 2) and are imported, never reimplemented.

---

## 4. Canonical Database Schema and Frozen Coordinate Anchors

Agent 4 commits §4.1 verbatim as `supabase/migrations/0001_schema.sql` and turns §4.2–§4.4 into `supabase/seed/0002_seed_static.sql` and `shared/fixtures/bootstrap.json`. The mobile app never talks to Supabase; only the backend does, with the service-role key. RLS is enabled with no policies so the anon key reads nothing.

### 4.1 Full DDL

```sql
create extension if not exists pgcrypto;

-- ---------- static tables (loaded once into the backend festival pack) ----------

create table festival_meta (
  id            text primary key,
  name          text not null,
  venue_label   text not null,
  timezone      text not null default 'Europe/Bucharest',
  starts_at     timestamptz not null,
  ends_at       timestamptz not null,
  disclaimer    text not null,
  is_demo       boolean not null default true
);

create table zones (
  id            text primary key,
  name          text not null,
  kind          text not null check (kind in ('stage','food_court','entrance','transport','first_aid','hydration')),
  x             integer not null check (x between 0 and 1000),
  y             integer not null check (y between 0 and 1000),
  sort_order    integer not null,
  is_demo       boolean not null default true
);

create table zone_edges (
  id              text primary key,
  from_zone_id    text not null references zones(id),
  to_zone_id      text not null references zones(id),
  walking_minutes integer not null check (walking_minutes > 0),
  note            text,
  is_demo         boolean not null default true,
  check (from_zone_id < to_zone_id),
  unique (from_zone_id, to_zone_id)
);

create table pois (
  id            text primary key,
  zone_id       text not null references zones(id),
  name          text not null,
  category      text not null check (category in ('water','toilets','first_aid','security','shuttle_stop','rideshare')),
  x             integer not null check (x between 0 and 1000),
  y             integer not null check (y between 0 and 1000),
  is_demo       boolean not null default true
);

create table artists (
  id            text primary key,
  name          text not null,
  genre         text not null,
  is_demo       boolean not null default true
);

create table performances (
  id            text primary key,
  artist_id     text not null references artists(id),
  stage_zone_id text not null references zones(id),
  starts_at     timestamptz not null,
  ends_at       timestamptz not null,
  is_demo       boolean not null default true,
  check (ends_at > starts_at)
);

create table vendors (
  id                          text primary key,
  zone_id                     text not null references zones(id),
  name                        text not null,
  category                    text not null check (category in ('food','drinks')),
  kind                        text not null check (kind in ('burger_grill','wrap_stand','snack_kiosk','drinks_bar','veggie_kitchen','langos_stand','grill','pizza_slice','dessert','coffee')),
  description                 text not null,
  x                           integer not null check (x between 0 and 1000),
  y                           integer not null check (y between 0 and 1000),
  throughput_people_per_10min integer not null check (throughput_people_per_10min > 0),
  baseline_queue_minutes      integer check (baseline_queue_minutes >= 0),
  prep_minutes                integer not null check (prep_minutes >= 0),
  is_open                     boolean not null default true,
  is_demo                     boolean not null default true
);

create table menu_items (
  id            text primary key,
  vendor_id     text not null references vendors(id),
  name          text not null,
  category      text not null check (category in ('main','snack','dessert','drink')),
  price_bani    integer not null check (price_bani >= 0),
  dietary_tags  text[] not null default '{}'
                check (dietary_tags <@ array['vegan','vegetarian','halal','gluten_free']::text[]),
  allergens     text[]
                check (allergens is null or allergens <@ array['gluten','crustaceans','eggs','fish','peanuts','soy','milk','nuts','celery','mustard','sesame','sulphites','lupin','molluscs']::text[]),
  is_available  boolean not null default true,
  sort_order    integer not null,
  is_demo       boolean not null default true
);
comment on column menu_items.allergens is 'NULL = unverified (show amber warning). Empty array = verified none.';

create table transport_routes (
  id              text primary key,
  name            text not null,
  kind            text not null check (kind in ('shuttle','bus','rideshare')),
  destination     text not null,
  pickup_zone_id  text not null references zones(id),
  pickup_poi_id   text not null references pois(id),
  fare_bani       integer check (fare_bani >= 0),
  provenance      text not null default 'static_schedule' check (provenance in ('static_schedule','live_update')),
  note            text,
  is_demo         boolean not null default true
);

create table transport_departures (
  id                text primary key,
  route_id          text not null references transport_routes(id),
  departs_at        timestamptz not null,
  is_last_of_night  boolean not null default false,
  is_demo           boolean not null default true
);

create table personas (
  id                    uuid primary key,
  display_name          text not null,
  tagline               text not null,
  language              text not null check (language in ('ro','en')),
  home_zone_id          text not null references zones(id),
  dietary               text[] not null default '{}'
                        check (dietary <@ array['vegan','vegetarian','halal','gluten_free']::text[]),
  default_group_size    integer not null default 1 check (default_group_size between 1 and 20),
  initial_budget_bani   integer not null check (initial_budget_bani >= 0),
  wallet_access_default boolean not null default true,
  is_demo               boolean not null default true
);

create table persona_favorite_artists (
  persona_id  uuid not null references personas(id),
  artist_id   text not null references artists(id),
  priority    integer not null check (priority >= 1),
  primary key (persona_id, artist_id)
);

-- ---------- dynamic tables (queried per request; cleared by Demo Reset) ----------

create table queue_reports (
  id            uuid primary key default gen_random_uuid(),
  vendor_id     text not null references vendors(id),
  persona_id    uuid references personas(id),
  reporter_key  text not null,
  bucket        text not null check (bucket in ('0-5','5-10','10-20','20+')),
  minutes       integer not null check (minutes >= 0),
  is_demo       boolean not null default true,
  created_at    timestamptz not null default now()
);
create index queue_reports_vendor_created_idx on queue_reports (vendor_id, created_at desc);

create table organizer_overrides (
  id             uuid primary key default gen_random_uuid(),
  vendor_id      text not null references vendors(id),
  queue_minutes  integer not null check (queue_minutes between 0 and 120),
  reason         text not null default 'surge_simulation',
  is_demo        boolean not null default true,
  created_at     timestamptz not null default now(),
  cleared_at     timestamptz
);
create unique index organizer_overrides_one_active_idx on organizer_overrides (vendor_id) where cleared_at is null;

create table flash_offers (
  id                uuid primary key default gen_random_uuid(),
  vendor_id         text not null references vendors(id),
  title             text not null,
  discount_percent  integer not null check (discount_percent between 5 and 50),
  starts_at         timestamptz not null default now(),
  ends_at           timestamptz not null,
  deactivated_at    timestamptz,
  is_demo           boolean not null default true,
  created_at        timestamptz not null default now(),
  check (ends_at > starts_at)
);
create index flash_offers_vendor_idx on flash_offers (vendor_id, ends_at desc);

create table news_items (
  id          uuid primary key default gen_random_uuid(),
  kind        text not null check (kind in ('announcement','schedule_change','flash_offer','safety')),
  title       text not null,
  body        text not null,
  vendor_id   text references vendors(id),
  is_seed     boolean not null default false,
  is_demo     boolean not null default true,
  created_at  timestamptz not null default now()
);
create index news_items_created_idx on news_items (created_at desc);

create table demo_clock (
  id                    smallint primary key check (id = 1),
  mode                  text not null check (mode in ('live','pinned')),
  pinned_festival_time  timestamptz,
  pinned_at             timestamptz,
  updated_at            timestamptz not null default now(),
  check ((mode = 'live' and pinned_festival_time is null and pinned_at is null)
      or (mode = 'pinned' and pinned_festival_time is not null and pinned_at is not null))
);

create table ai_recommendation_events (
  id          uuid primary key default gen_random_uuid(),
  vendor_id   text not null references vendors(id),
  group_size  integer not null check (group_size between 1 and 20),
  persona_id  uuid references personas(id),
  actor_key   text not null,
  source      text not null check (source in ('ai_chat','ai_voice','smart_finder','simulation')),
  is_demo     boolean not null default true,
  created_at  timestamptz not null default now()
);
create index ai_recommendation_events_vendor_created_idx on ai_recommendation_events (vendor_id, created_at desc);

create table wallet_expenses (
  id           uuid primary key default gen_random_uuid(),
  persona_id   uuid not null references personas(id),
  amount_bani  integer not null check (amount_bani > 0),
  category     text not null check (category in ('food','drinks','transport','other')),
  label        text not null,
  vendor_id    text references vendors(id),
  is_demo      boolean not null default true,
  created_at   timestamptz not null default now()
);
create index wallet_expenses_persona_idx on wallet_expenses (persona_id, created_at desc);

create table plans (
  id          uuid primary key default gen_random_uuid(),
  persona_id  uuid not null unique references personas(id),
  title       text not null,
  items       jsonb not null,
  is_demo     boolean not null default true,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

-- ---------- RLS: on everywhere, no policies (service-role key bypasses RLS) ----------

alter table festival_meta            enable row level security;
alter table zones                    enable row level security;
alter table zone_edges               enable row level security;
alter table pois                     enable row level security;
alter table artists                  enable row level security;
alter table performances             enable row level security;
alter table vendors                  enable row level security;
alter table menu_items               enable row level security;
alter table transport_routes         enable row level security;
alter table transport_departures     enable row level security;
alter table personas                 enable row level security;
alter table persona_favorite_artists enable row level security;
alter table queue_reports            enable row level security;
alter table organizer_overrides      enable row level security;
alter table flash_offers             enable row level security;
alter table news_items               enable row level security;
alter table demo_clock               enable row level security;
alter table ai_recommendation_events enable row level security;
alter table wallet_expenses          enable row level security;
alter table plans                    enable row level security;
```

Semantics the DDL cannot express:

| Rule | Definition |
|---|---|
| `festival_now` | `mode = 'live'` → real UTC now. `mode = 'pinned'` → `pinned_festival_time + (real UTC now − pinned_at)`. The pinned clock always ticks. |
| Active override | Row with `cleared_at is null`. Publishing a new surge for a vendor first sets `cleared_at = now()` on the old one. |
| Active offer | `deactivated_at is null and starts_at <= now() and now() < ends_at` (real UTC). At most one active offer per vendor: publishing first deactivates the previous one. |
| `actor_key` / `reporter_key` | The persona UUID as text for real requests; `sim-00` to `sim-39` for simulation; `demo-<n>` for any synthetic queue report. |
| Vegan implies vegetarian | Every item tagged `vegan` is also tagged `vegetarian` in seed data, so filtering is a plain array-contains. |

### 4.2 Frozen Coordinate Anchor Table (zones) — the pixel contract between Agent 1 and Agent 4

Grid `0..1000` x `0..1000`, origin top-left, `y` downward. Agent 1 renders every zone, vendor and POI **from `bootstrap` data**, never from hardcoded coordinates; only the decorative layers below are drawn statically.

The layout is the real NIBIRU festival park in Costinești: 1 grid unit = 0.84 m (about 1.19 units per metre), axes rotated to match the official festival map, sea to the east (high `x`). Source: `map3d/data/mapmd_spec.json` (OpenStreetMap footpaths and the official 2D map).

| `id` | `name` | `kind` | `x` | `y` | `sort_order` |
|---|---|---|---|---|---|
| `main_stage` | Nibiru Arena | `stage` | 517 | 669 | 1 |
| `trap_stage` | Nibiru Central Stage | `stage` | 746 | 393 | 2 |
| `electronic_tent` | The Bus Music Spot | `stage` | 365 | 498 | 3 |
| `food_west` | Food Corner North | `food_court` | 518 | 380 | 4 |
| `food_east` | Food Corner East | `food_court` | 660 | 502 | 5 |
| `hydration_central` | Central Plaza | `hydration` | 471 | 519 | 6 |
| `first_aid_north` | Medical Tent North-West | `first_aid` | 196 | 480 | 7 |
| `main_entrance` | Main Entrance (Acces Rapid North-West) | `entrance` | 200 | 314 | 8 |
| `shuttle_hub` | Bus Station (Statie Autobuz) | `transport` | 23 | 262 | 9 |
| `gate_b` | Gate B · Beach Entrance (Acces Rapid South-East) | `transport` | 780 | 738 | 10 |

Decorative layers (static SVG in `mobile/components/map/`, same grid, not data):

| Layer | Geometry |
|---|---|
| Sea | Polygon `sea` below, fill `#A9D4E7` |
| Beach | The two polygons of `beach` below, fill `#F3E7CC` |
| Camping | Polygon of `camping` below (north of the venue), fill `#A3FE8E` |
| Venue outline | Closed polyline of `venue_outline` below (the real festival park boundary, replaces the old rectangular fence), stroke `#272730`, width 3. Entrances are the zone anchors `main_entrance` (north-west) and `gate_b` (south-east). |
| Walkways | One polyline per entry of `walkways` below (the real footpaths, not straight lines between anchors), stroke `#F7EDE1`, width 6, round caps |
| Railway | Polylines of `railway` below, stroke `#272730`, width 2 (between the Bus Station and the Main Entrance) |
| Route highlight | Polyline through the zone anchors of the path, stroke `#CCFF00`, width 8, round joins, drawn above walkways and below pins |
| Zone node | Circle radius 26 at the anchor, fill `#141418`, stroke `#272730`; stages use radius 34 |
| Current-zone beacon | Pulsing ring radius 26 → 46 at the anchor, stroke `#CCFF00` |
| Initial viewport | Whole grid fitted to screen width; pinch zoom `1x..4x`; pan clamped to the grid |

Decorative geometry (grid units, exactly `decorative` in `map3d/data/mapmd_spec.json`; colours follow the official 2D map: fields `#A3FE8E`, lawns `#98DE93`, paths `#F7EDE1`, sea `#A9D4E7`, beach `#F3E7CC`): Geometry outside the grid is clipped at the edge, so a point on `x`/`y` = `0` or `1000` is a real cut point; draw the arrays as they are.

```json
{
  "venue_outline": [[[809,334],[865,338],[862,366],[806,362],[801,425],[856,428],[853,465],[799,464],[769,782],[831,785],[827,825],[747,820],[749,797],[724,794],[726,758],[642,756],[652,626],[615,625],[615,640],[598,640],[589,754],[533,752],[524,895],[454,893],[463,750],[439,749],[426,891],[399,891],[412,748],[386,748],[376,890],[325,886],[336,746],[235,743],[231,778],[208,777],[198,886],[150,883],[213,297],[450,302],[449,342],[743,349],[748,293],[810,297],[809,334]]],
  "camping": [[[243,29],[239,103],[879,116],[885,45],[243,29]]],
  "beach": [
    [[1000,861],[950,931],[931,915],[956,865],[1000,801],[1000,861]],
    [[868,1000],[931,915],[950,931],[886,1000],[868,1000]]
  ],
  "sea": [[1000,1000],[1000,862],[982,888],[1000,890],[1000,913],[965,914],[915,971],[1000,972],[1000,978],[909,979],[887,1000],[1000,1000]],
  "walkways": [
    [[867,1000],[910,944],[946,882]],
    [[946,882],[1000,799]],
    [[834,805],[771,801],[744,780],[743,756]],
    [[732,749],[741,756],[750,754],[755,737],[746,730],[736,732],[732,749]],
    [[741,730],[736,504],[727,465],[713,442],[682,417],[624,401],[557,424],[510,456]],
    [[676,622],[717,598],[746,560],[787,450],[786,417],[767,391],[736,376],[682,384],[624,401]],
    [[696,425],[744,378]],
    [[788,443],[713,442]],
    [[736,504],[766,488]],
    [[768,493],[741,443]],
    [[464,388],[482,398],[585,398]],
    [[737,626],[505,617]],
    [[508,492],[343,403]],
    [[351,390],[324,435],[313,485],[315,533],[331,579],[355,610],[404,645],[443,659],[504,664]],
    [[513,348],[503,730],[492,819],[491,901]],
    [[460,661],[467,470]],
    [[508,505],[498,501],[473,505],[394,561],[336,585]],
    [[467,470],[242,461]],
    [[568,387],[662,390]],
    [[512,385],[351,390],[315,343],[295,334],[165,306],[0,135]],
    [[511,398],[563,383],[601,408]]
  ],
  "railway": [
    [[112,1000],[147,584],[213,0]]
  ]
}
```

### 4.3 Pedestrian graph (`zone_edges`, undirected) and all-pairs walking minutes

| `id` | `from_zone_id` | `to_zone_id` | `walking_minutes` | `note` |
|---|---|---|---|---|
| `e01` | `main_entrance` | `shuttle_hub` | 3 | Outside the fence, across the railway crossing |
| `e02` | `food_west` | `main_entrance` | 4 | Through the north-west gate |
| `e03` | `first_aid_north` | `main_entrance` | 3 | |
| `e04` | `electronic_tent` | `first_aid_north` | 2 | |
| `e05` | `electronic_tent` | `food_west` | 4 | |
| `e06` | `electronic_tent` | `hydration_central` | 2 | |
| `e07` | `electronic_tent` | `main_stage` | 4 | Past the planet lawn |
| `e08` | `food_west` | `hydration_central` | 2 | |
| `e09` | `food_west` | `trap_stage` | 3 | North stall row |
| `e10` | `food_east` | `food_west` | 4 | |
| `e11` | `food_east` | `hydration_central` | 4 | |
| `e12` | `hydration_central` | `main_stage` | 2 | Crowd-slowed approach |
| `e13` | `food_east` | `trap_stage` | 3 | |
| `e14` | `food_east` | `main_stage` | 4 | |
| `e15` | `gate_b` | `main_stage` | 5 | |
| `e16` | `gate_b` | `trap_stage` | 5 | Along Strada Emil Costinescu, east side of the park |

Walking minutes come from the real footpath lengths in `map3d/data/mapmd_spec.json` at 70 m per minute. There is no direct `trap_stage`–`main_stage` edge in the real layout: the two stages connect through `food_east` (`trap_stage > food_east > main_stage`, 7 min).

**All-pairs shortest walking minutes** (computed from the table above; this is `shared/fixtures/walking_matrix.json` and the parity target for both Dijkstra implementations). Row = from, column = to.

| from \ to | `main_stage` | `trap_stage` | `electronic_tent` | `food_west` | `food_east` | `main_entrance` | `shuttle_hub` | `first_aid_north` | `hydration_central` | `gate_b` |
|---|---|---|---|---|---|---|---|---|---|---|
| `main_stage` | 0 | 7 | 4 | 4 | 4 | 8 | 11 | 6 | 2 | 5 |
| `trap_stage` | 7 | 0 | 7 | 3 | 3 | 7 | 10 | 9 | 5 | 5 |
| `electronic_tent` | 4 | 7 | 0 | 4 | 6 | 5 | 8 | 2 | 2 | 9 |
| `food_west` | 4 | 3 | 4 | 0 | 4 | 4 | 7 | 6 | 2 | 8 |
| `food_east` | 4 | 3 | 6 | 4 | 0 | 8 | 11 | 8 | 4 | 8 |
| `main_entrance` | 8 | 7 | 5 | 4 | 8 | 0 | 3 | 3 | 6 | 12 |
| `shuttle_hub` | 11 | 10 | 8 | 7 | 11 | 3 | 0 | 6 | 9 | 15 |
| `first_aid_north` | 6 | 9 | 2 | 6 | 8 | 3 | 6 | 0 | 4 | 11 |
| `hydration_central` | 2 | 5 | 2 | 2 | 4 | 6 | 9 | 4 | 0 | 7 |
| `gate_b` | 5 | 5 | 9 | 8 | 8 | 12 | 15 | 11 | 7 | 0 |

**Path tie-break (identical in Python and TypeScript):** among equal-cost paths choose the one with fewer hops; if still tied, the path whose zone ids joined with `>` sorts first lexicographically. Reference paths: `trap_stage → main_stage` = `trap_stage > food_east > main_stage` (7); `shuttle_hub → main_stage` = `shuttle_hub > main_entrance > food_west > hydration_central > main_stage` (11); `hydration_central → gate_b` = `hydration_central > main_stage > gate_b` (7); `main_entrance → main_stage` = `main_entrance > food_west > hydration_central > main_stage` (8).

Walking time for a vendor or POI = walking time to its `zone_id` (pins inside a zone add 0 minutes).

### 4.4 Frozen seed data

```sql
insert into festival_meta (id, name, venue_label, timezone, starts_at, ends_at, disclaimer, is_demo) values
('litoral_nights_demo', 'LITORAL NIGHTS (Demo Festival)', 'NIBIRU festival park, Costinești (real venue layout)', 'Europe/Bucharest',
 '2027-07-08T13:00:00Z', '2027-07-11T03:00:00Z',
 'Synthetic demo data. Not affiliated with any real festival, artist or vendor. Venue layout from public map data (© OpenStreetMap contributors, ODbL).', true);

insert into zones (id, name, kind, x, y, sort_order) values
('main_stage',        'Nibiru Arena',                                     'stage',      517, 669, 1),
('trap_stage',        'Nibiru Central Stage',                             'stage',      746, 393, 2),
('electronic_tent',   'The Bus Music Spot',                               'stage',      365, 498, 3),
('food_west',         'Food Corner North',                                'food_court', 518, 380, 4),
('food_east',         'Food Corner East',                                 'food_court', 660, 502, 5),
('hydration_central', 'Central Plaza',                                    'hydration',  471, 519, 6),
('first_aid_north',   'Medical Tent North-West',                          'first_aid',  196, 480, 7),
('main_entrance',     'Main Entrance (Acces Rapid North-West)',           'entrance',   200, 314, 8),
('shuttle_hub',       'Bus Station (Statie Autobuz)',                     'transport',   23, 262, 9),
('gate_b',            'Gate B · Beach Entrance (Acces Rapid South-East)', 'transport',  780, 738, 10);

insert into zone_edges (id, from_zone_id, to_zone_id, walking_minutes, note) values
('e01', 'main_entrance',     'shuttle_hub',       3, 'Outside the fence, across the railway crossing'),
('e02', 'food_west',         'main_entrance',     4, 'Through the north-west gate'),
('e03', 'first_aid_north',   'main_entrance',     3, null),
('e04', 'electronic_tent',   'first_aid_north',   2, null),
('e05', 'electronic_tent',   'food_west',         4, null),
('e06', 'electronic_tent',   'hydration_central', 2, null),
('e07', 'electronic_tent',   'main_stage',        4, 'Past the planet lawn'),
('e08', 'food_west',         'hydration_central', 2, null),
('e09', 'food_west',         'trap_stage',        3, 'North stall row'),
('e10', 'food_east',         'food_west',         4, null),
('e11', 'food_east',         'hydration_central', 4, null),
('e12', 'hydration_central', 'main_stage',        2, 'Crowd-slowed approach'),
('e13', 'food_east',         'trap_stage',        3, null),
('e14', 'food_east',         'main_stage',        4, null),
('e15', 'gate_b',            'main_stage',        5, null),
('e16', 'gate_b',            'trap_stage',        5, 'Along Strada Emil Costinescu, east side of the park');

insert into vendors (id, zone_id, name, category, kind, description, x, y, throughput_people_per_10min, baseline_queue_minutes, prep_minutes) values
('street_burger_west', 'food_west',       'Street Burger West',     'food',   'burger_grill',   'Smash burgers and hot dogs off the grill.', 493, 363, 30,  4, 5),
('wrap_roll_west',     'food_west',       'Wrap & Roll West',       'food',   'wrap_stand',     'Fast wraps and one gluten-free bowl.',      478, 362, 45,  3, 4),
('covrig_co_west',     'food_west',       'Covrig & Co West',       'food',   'snack_kiosk',    'Warm covrigi, grab and go.',                522, 406, 60,  2, 1),
('bar_litoral_west',   'food_west',       'Bar Litoral West',       'drinks', 'drinks_bar',     'Draft beer, lemonade, water.',              520, 416, 80,  5, 1),
('veggie_lab_east',    'food_east',       'Veggie Lab East',        'food',   'veggie_kitchen', 'Vegan and vegetarian bowls and toasts.',    671, 500, 40,  2, 4),
('langos_mare_east',   'food_east',       'Langoș de la Mare East', 'food',   'langos_stand',   'Fried langoș, savory and sweet.',           663, 567, 35,  9, 3),
('mici_grill_east',    'food_east',       'Mici & Grill East',      'food',   'grill',          'Mici, pork neck and sausages.',             685, 481, 30, 11, 6),
('pizza_felie_east',   'food_east',       'Pizza la Felie East',    'food',   'pizza_slice',    'Pizza by the slice.',                       640, 439, 50,  6, 2),
('bar_val_east',       'food_east',       'Bar Val East',           'drinks', 'drinks_bar',     'Draft beer, spritz, water.',                692, 541, 80,  4, 1),
('gelato_tent',        'electronic_tent', 'Gelato & Clătite Tent',  'food',   'dessert',        'Gelato, sorbet and crêpes.',                393, 403, 40,  3, 2),
('espresso_poarta',    'main_entrance',   'Espresso la Poartă',     'drinks', 'coffee',         'Coffee and croissants at the gate.',        229, 412, 50,  2, 2),
('bar_trap',           'trap_stage',      'Bar Trap',               'drinks', 'drinks_bar',     'Beer, energy drinks, water.',               689, 399, 80,  7, 1);

insert into personas (id, display_name, tagline, language, home_zone_id, dietary, default_group_size, initial_budget_bani, wallet_access_default) values
('a1111111-1111-4111-8111-111111111111', 'Andrei Popa', 'Solo, tight budget',      'ro', 'hydration_central', '{}',            1, 15000, true),
('b2222222-2222-4222-8222-222222222222', 'Ioana Marin', 'Vegan, plans for four',   'ro', 'trap_stage',        '{vegan}',       4, 40000, true),
('c3333333-3333-4333-8333-333333333333', 'Sam Carter',  'International visitor',   'en', 'main_entrance',     '{gluten_free}', 2, 60000, true);

insert into demo_clock (id, mode, pinned_festival_time, pinned_at) values
(1, 'pinned', '2027-07-09T22:20:00Z', now());
```

**Throughput rationale (every vendor has a value):** burger grill and meat grill `30`, langoș `35`, veggie kitchen and dessert `40`, wrap stand `45`, pizza slice and coffee `50`, snack kiosk `60`, drinks bars `80` people per 10 minutes.

**Demo clock pin:** `2027-07-09T22:20:00Z` = Saturday 10 July 2027, 01:20 `Europe/Bucharest` (UTC+3 in July) — the peak of the Friday-night programme.

**POIs (`pois`)**

| `id` | `zone_id` | `name` | `category` | `x` | `y` |
|---|---|---|---|---|---|
| `water_central` | `hydration_central` | Water Point Central Plaza | `water` | 471 | 519 |
| `water_main` | `main_stage` | Water Point Nibiru Arena | `water` | 494 | 640 |
| `water_trap` | `trap_stage` | Water Point Central Stage | `water` | 722 | 416 |
| `toilets_west` | `first_aid_north` | Toilets North-West | `toilets` | 209 | 405 |
| `toilets_east` | `main_stage` | Toilets South-East (Arena / VIP) | `toilets` | 585 | 647 |
| `toilets_north` | `trap_stage` | Toilets North-East (Central Stage) | `toilets` | 664 | 369 |
| `toilets_gate` | `main_entrance` | Toilets Main Entrance | `toilets` | 209 | 417 |
| `fa_north_tent` | `first_aid_north` | Medical Tent North-West | `first_aid` | 196 | 479 |
| `fa_south_post` | `gate_b` | Medical Post South-East | `first_aid` | 737 | 671 |
| `sec_main_gate` | `main_entrance` | Police / Security Main Entrance | `security` | 277 | 372 |
| `sec_main_stage` | `gate_b` | Police / Security South-East | `security` | 745 | 691 |
| `stop_shuttles` | `shuttle_hub` | Bus Station Bays S1 / S2 | `shuttle_stop` | 23 | 262 |
| `stop_local_bus` | `shuttle_hub` | Local Bus Stop | `shuttle_stop` | 37 | 279 |
| `rideshare_gate_b` | `gate_b` | Rideshare Pickup Gate B | `rideshare` | 796 | 746 |

The water points have no public source data and sit beside their zone anchors; toilets, medical and security positions follow the official map icons (the official map shows 3 toilet blocks, so `toilets_gate` shares the north-west block with `toilets_west`).

**Map filter chips → data:** `All` = everything · `Stages` = zones with `kind = 'stage'` · `Food` = vendors `category = 'food'` · `Drinks` = vendors `category = 'drinks'` · `Water` = POIs `water` · `Toilets` = POIs `toilets` · `Shuttles` = POIs `shuttle_stop` and `rideshare` · `First Aid` = POIs `first_aid` and `security`.

**Artists (`artists`) — all fictional**

| `id` | `name` | `genre` |
|---|---|---|
| `tomis_wave` | Tomis Wave | indie pop |
| `ruxi_b` | Ruxi B | pop |
| `vlad_ardeal` | Vlad Ardeal | hip-hop |
| `kronos_808` | KRONOS 808 | trap |
| `nord2sud` | Nord2Sud | rap |
| `farul_nou` | Farul Nou | trap |
| `mara_lux` | Mara Lux | r&b |
| `sapte_valuri` | Șapte Valuri | rap |
| `briza_soundsystem` | Briza Soundsystem | house |
| `dj_sirena` | DJ Sirena | techno |
| `ecou_modular` | Ecou Modular | melodic techno |

**Performances (`performances`)** — local time is `Europe/Bucharest` for the night of Friday 9 July 2027; stored values are the UTC columns.

| `id` | `artist_id` | `stage_zone_id` | Local start–end | `starts_at` (UTC) | `ends_at` (UTC) |
|---|---|---|---|---|---|
| `p_main_1` | `tomis_wave` | `main_stage` | 22:00–23:15 | `2027-07-09T19:00:00Z` | `2027-07-09T20:15:00Z` |
| `p_main_2` | `ruxi_b` | `main_stage` | 23:30–00:30 | `2027-07-09T20:30:00Z` | `2027-07-09T21:30:00Z` |
| `p_main_3` | `vlad_ardeal` | `main_stage` | 00:45–01:30 | `2027-07-09T21:45:00Z` | `2027-07-09T22:30:00Z` |
| `p_main_4` | `kronos_808` | `main_stage` | 01:45–03:00 | `2027-07-09T22:45:00Z` | `2027-07-10T00:00:00Z` |
| `p_trap_1` | `nord2sud` | `trap_stage` | 22:30–23:30 | `2027-07-09T19:30:00Z` | `2027-07-09T20:30:00Z` |
| `p_trap_2` | `farul_nou` | `trap_stage` | 23:45–00:45 | `2027-07-09T20:45:00Z` | `2027-07-09T21:45:00Z` |
| `p_trap_3` | `mara_lux` | `trap_stage` | 01:00–01:50 | `2027-07-09T22:00:00Z` | `2027-07-09T22:50:00Z` |
| `p_trap_4` | `sapte_valuri` | `trap_stage` | 02:00–03:00 | `2027-07-09T23:00:00Z` | `2027-07-10T00:00:00Z` |
| `p_elec_1` | `briza_soundsystem` | `electronic_tent` | 22:00–00:00 | `2027-07-09T19:00:00Z` | `2027-07-09T21:00:00Z` |
| `p_elec_2` | `dj_sirena` | `electronic_tent` | 00:15–02:00 | `2027-07-09T21:15:00Z` | `2027-07-09T23:00:00Z` |
| `p_elec_3` | `ecou_modular` | `electronic_tent` | 02:00–04:00 | `2027-07-09T23:00:00Z` | `2027-07-10T01:00:00Z` |

At the demo pin (01:20): Nibiru Arena plays Vlad Ardeal (78% done), next KRONOS 808 in 25 min; Nibiru Central Stage plays Mara Lux (40%), next Șapte Valuri; The Bus Music Spot plays DJ Sirena (62%), next Ecou Modular.

**Favorites (`persona_favorite_artists`)**

| `persona_id` | `artist_id` | `priority` |
|---|---|---|
| `a1111111-1111-4111-8111-111111111111` | `kronos_808` | 1 |
| `a1111111-1111-4111-8111-111111111111` | `sapte_valuri` | 2 |
| `a1111111-1111-4111-8111-111111111111` | `ecou_modular` | 3 |
| `b2222222-2222-4222-8222-222222222222` | `mara_lux` | 1 |
| `b2222222-2222-4222-8222-222222222222` | `ecou_modular` | 2 |
| `c3333333-3333-4333-8333-333333333333` | `kronos_808` | 1 |
| `c3333333-3333-4333-8333-333333333333` | `dj_sirena` | 2 |

**Menu items (`menu_items`)** — `allergens` column: `NULL` means unverified, `{}` means verified none. `sort_order` = row order within the vendor starting at 1.

| `id` | `vendor_id` | `name` | `category` | `price_bani` | `dietary_tags` | `allergens` |
|---|---|---|---|---|---|---|
| `sbw_hot_dog` | `street_burger_west` | Hot Dog Clasic | `main` | 1200 | `{}` | `{gluten,mustard}` |
| `sbw_smash_burger` | `street_burger_west` | Smash Burger Vită | `main` | 2400 | `{}` | `{gluten,milk,eggs,mustard,sesame}` |
| `sbw_chicken_burger` | `street_burger_west` | Burger Crispy Pui | `main` | 2200 | `{halal}` | `{gluten,eggs,milk}` |
| `sbw_fries` | `street_burger_west` | Cartofi Prăjiți | `snack` | 1000 | `{vegan,vegetarian}` | `{}` |
| `wrw_falafel_wrap` | `wrap_roll_west` | Wrap Falafel | `main` | 1400 | `{vegan,vegetarian}` | `{gluten,sesame}` |
| `wrw_chicken_wrap` | `wrap_roll_west` | Wrap Pui la Grătar | `main` | 1600 | `{halal}` | `{gluten,milk}` |
| `wrw_beef_wrap` | `wrap_roll_west` | Wrap Vită & Cheddar | `main` | 1900 | `{}` | `{gluten,milk,mustard}` |
| `wrw_gf_bowl` | `wrap_roll_west` | Bowl Pui fără Gluten | `main` | 2100 | `{gluten_free,halal}` | `{milk}` |
| `ccw_covrig_sare` | `covrig_co_west` | Covrig cu Sare | `snack` | 500 | `{vegan,vegetarian}` | `{gluten,sesame}` |
| `ccw_covrig_cascaval` | `covrig_co_west` | Covrig cu Cașcaval | `snack` | 800 | `{vegetarian}` | `{gluten,milk}` |
| `ccw_covridog` | `covrig_co_west` | Covridog | `snack` | 1000 | `{}` | `{gluten,mustard}` |
| `blw_beer` | `bar_litoral_west` | Bere Draft 400 ml | `drink` | 1500 | `{vegan,vegetarian}` | `{gluten}` |
| `blw_lemonade` | `bar_litoral_west` | Limonadă cu Mentă | `drink` | 1400 | `{vegan,vegetarian,gluten_free,halal}` | `{}` |
| `blw_water` | `bar_litoral_west` | Apă Plată 500 ml | `drink` | 800 | `{vegan,vegetarian,gluten_free,halal}` | `{}` |
| `vle_halloumi_toast` | `veggie_lab_east` | Toast cu Halloumi | `main` | 1400 | `{vegetarian}` | `{gluten,milk}` |
| `vle_falafel_bowl` | `veggie_lab_east` | Bowl Hummus & Falafel | `main` | 1600 | `{vegan,vegetarian}` | `{sesame}` |
| `vle_buddha_bowl` | `veggie_lab_east` | Buddha Bowl Quinoa | `main` | 2200 | `{vegan,vegetarian,gluten_free}` | `{soy,sesame}` |
| `vle_smoothie` | `veggie_lab_east` | Smoothie Mango | `drink` | 1500 | `{vegan,vegetarian,gluten_free}` | `{}` |
| `lme_langos_simplu` | `langos_mare_east` | Langoș Simplu cu Usturoi | `main` | 1000 | `{vegan,vegetarian}` | `NULL` |
| `lme_langos_branza` | `langos_mare_east` | Langoș cu Brânză și Smântână | `main` | 1500 | `{vegetarian}` | `NULL` |
| `lme_langos_ciocolata` | `langos_mare_east` | Langoș cu Cremă de Ciocolată | `dessert` | 1600 | `{vegetarian}` | `NULL` |
| `mge_mici` | `mici_grill_east` | Mici (3 buc) cu Muștar | `main` | 2000 | `{}` | `{mustard}` |
| `mge_ceafa` | `mici_grill_east` | Ceafă la Grătar cu Cartofi | `main` | 2800 | `{gluten_free}` | `{}` |
| `mge_carnati` | `mici_grill_east` | Cârnați la Grătar | `main` | 2400 | `{}` | `NULL` |
| `pfe_margherita` | `pizza_felie_east` | Felie Margherita | `main` | 1600 | `{vegetarian}` | `{gluten,milk}` |
| `pfe_marinara` | `pizza_felie_east` | Felie Marinara | `main` | 1600 | `{vegan,vegetarian}` | `{gluten}` |
| `pfe_diavola` | `pizza_felie_east` | Felie Diavola | `main` | 1900 | `{}` | `{gluten,milk}` |
| `bve_beer` | `bar_val_east` | Bere Draft 400 ml | `drink` | 1500 | `{vegan,vegetarian}` | `{gluten}` |
| `bve_spritz` | `bar_val_east` | Șpriț de Vară | `drink` | 2200 | `{vegan,vegetarian,gluten_free}` | `{sulphites}` |
| `bve_water` | `bar_val_east` | Apă Plată 500 ml | `drink` | 800 | `{vegan,vegetarian,gluten_free,halal}` | `{}` |
| `glt_gelato` | `gelato_tent` | Gelato 2 Cupe | `dessert` | 1400 | `{vegetarian,gluten_free}` | `{milk}` |
| `glt_sorbet` | `gelato_tent` | Sorbet de Lămâie | `dessert` | 1200 | `{vegan,vegetarian,gluten_free}` | `{}` |
| `glt_clatita` | `gelato_tent` | Clătită cu Dulceață | `dessert` | 1300 | `{vegetarian}` | `{gluten,milk,eggs}` |
| `esp_espresso` | `espresso_poarta` | Espresso | `drink` | 900 | `{vegan,vegetarian,gluten_free,halal}` | `{}` |
| `esp_flat_white` | `espresso_poarta` | Flat White | `drink` | 1400 | `{vegetarian,gluten_free}` | `{milk}` |
| `esp_croissant` | `espresso_poarta` | Croissant cu Unt | `snack` | 1100 | `{vegetarian}` | `{gluten,milk,eggs}` |
| `btr_beer` | `bar_trap` | Bere Draft 400 ml | `drink` | 1500 | `{vegan,vegetarian}` | `{gluten}` |
| `btr_energy` | `bar_trap` | Energizant 250 ml | `drink` | 1300 | `{vegan,vegetarian,gluten_free}` | `{}` |
| `btr_water` | `bar_trap` | Apă Plată 500 ml | `drink` | 800 | `{vegan,vegetarian,gluten_free,halal}` | `{}` |

These prices are load-bearing for the demo (§8.5) and the unit tests (§6.3, §6.4). Do not change a price, a category or a dietary tag without the Contract Change Protocol.

**Transport routes (`transport_routes`)** — all `provenance = 'static_schedule'`.

| `id` | `name` | `kind` | `destination` | `pickup_zone_id` | `pickup_poi_id` | `fare_bani` | `note` |
|---|---|---|---|---|---|---|---|
| `s1_constanta` | Shuttle S1 → Constanța Gară | `shuttle` | Constanța Gară | `shuttle_hub` | `stop_shuttles` | 2500 | Demo timetable |
| `s2_mamaia` | Shuttle S2 → Mamaia | `shuttle` | Mamaia | `shuttle_hub` | `stop_shuttles` | 3000 | Demo timetable |
| `local_costinesti` | Local → Costinești Gară | `bus` | Costinești Gară | `shuttle_hub` | `stop_local_bus` | 500 | Demo timetable |
| `rideshare_gate_b` | Rideshare Gate B | `rideshare` | On demand | `gate_b` | `rideshare_gate_b` | `NULL` | Pickup zone only, no timetable |

**Departures (`transport_departures`)** — local times for the night of Friday 9 July 2027 into Saturday 10 July; store as UTC (local − 3 h). `id` = `dep_<route_id>_<HHMM local>`. The final time of each list has `is_last_of_night = true`.

| `route_id` | Local departure times (complete list) | Rows |
|---|---|---|
| `s1_constanta` | 20:00, 20:30, 21:00, 21:30, 22:00, 22:30, 23:00, 23:30, 00:00, 00:30, 01:00, 01:30, 02:00, 02:30, 03:00, 03:30 | 16 |
| `s2_mamaia` | 20:20, 21:00, 21:40, 22:20, 23:00, 23:40, 00:20, 01:00, 01:40, 02:20, 03:00, 03:40 | 12 |
| `local_costinesti` | 20:25, 21:25, 22:25, 23:25, 00:25, 01:25, 02:25, 03:25 | 8 |
| `rideshare_gate_b` | none | 0 |

At the demo pin (01:20) the next three are: S1 `01:30, 02:00, 02:30`; S2 `01:40, 02:20, 03:00`; Local `01:25, 02:25, 03:25` (the third carries the last-of-night warning).

**Seed news (`news_items`, `is_seed = true`, `created_at = now()` at seed time)**

| `kind` | `title` | `body` |
|---|---|---|
| `announcement` | Welcome to LITORAL NIGHTS (demo) | Synthetic demo festival. Lineup, prices and queues are simulated. |
| `safety` | Free water at 3 points | Refill at Central Plaza, Nibiru Arena and Nibiru Central Stage. |

**Row counts for QA:** zones 10 · edges 16 · POIs 14 · artists 11 · performances 11 · vendors 12 · menu items 39 · routes 4 · departures 36 · personas 3 · favorites 7 · seed news 2 · demo_clock 1 · festival_meta 1.

---

## 5. Canonical `/api/v1` Contract

Base URL = `EXPO_PUBLIC_API_URL` / `VITE_API_URL`. All bodies are JSON (`Content-Type: application/json`) except `POST /ai/voice` (multipart). The backend enables gzip and permissive CORS. Row-level `is_demo` flags are omitted from API objects; the top-level `"is_demo": true` covers the whole response.

**Auth headers**

| Header | Value | Failure |
|---|---|---|
| `X-Demo-Persona` | One of the 3 persona UUIDs of §4.4 | `401 invalid_persona` |
| `X-Organizer-Key` | Value of `ORGANIZER_KEY` | `401 invalid_organizer_key` |

**Client timeouts (mobile `http.ts`)**: `/live-state` 3 s · `/bootstrap` 10 s · `/ai/chat` 9 s · `/ai/voice` 12 s · everything else 6 s.

### 5.1 Endpoint table

| # | Method | Path | Owner | Auth | Tag | Purpose |
|---|---|---|---|---|---|---|
| 1 | GET | `/api/v1/health` | Agent 2 | none | P0 | Liveness, clock mode, pack version. |
| 2 | GET | `/api/v1/bootstrap` | Agent 2 | Persona | P0 | Full festival pack + embedded initial live state. One call hydrates the app. |
| 3 | GET | `/api/v1/live-state` | Agent 2 | Persona or Organizer | P0 | Queues, routed load, active offers, latest news, clock. Polled. |
| 4 | GET | `/api/v1/food/search` | Agent 2 | Persona | P0 | Solver + capacity-aware ranker over HTTP. Golden reference for the AI tool and for the offline mirror. |
| 5 | GET | `/api/v1/locations/route` | Agent 2 | Persona | P1 | Server Dijkstra (parity check; mobile always routes locally). |
| 6 | POST | `/api/v1/ai/chat` | Agent 2 | Persona | P0 | Text copilot, all 3 modes. |
| 7 | POST | `/api/v1/ai/voice` | Agent 2 | Persona | P0 | Audio clip → transcript → same pipeline as chat. |
| 8 | POST | `/api/v1/queues/report` | Agent 3 | Persona | P0 | 2-tap crowd queue report. |
| 9 | GET | `/api/v1/wallet` | Agent 3 | Persona | P0 | Budget summary, expenses, simulated vouchers. |
| 10 | POST | `/api/v1/wallet/expenses` | Agent 3 | Persona | P0 | Add an expense. |
| 11 | POST | `/api/v1/plans` | Agent 3 | Persona | P1 | Save (upsert) the persona's plan. |
| 12 | GET | `/api/v1/plans/current` | Agent 3 | Persona | P1 | Read the saved plan. |
| 13 | GET | `/api/v1/news` | Agent 3 | Persona | P1 | Full news feed (live-state already carries the latest 5). |
| 14 | POST | `/api/v1/organizer/surge` | Agent 3 | Organizer | P0 | Set or clear a vendor queue override. |
| 15 | POST | `/api/v1/organizer/flash-offer` | Agent 3 | Organizer | P0 | Publish or deactivate a timed discount. |
| 16 | POST | `/api/v1/organizer/clock` | Agent 3 | Organizer | P0 | Pin the festival clock or return to live time. |
| 17 | POST | `/api/v1/organizer/broadcast` | Agent 3 | Organizer | P0 | Push a news announcement. |
| 18 | POST | `/api/v1/organizer/reset` | Agent 3 | Organizer | P0 | Restore the demo baseline. |
| 19 | POST | `/api/v1/organizer/simulate-groups` | Agent 3 | Organizer | P1 | Fire 40 synthetic group requests through the ranker. |
| 20 | GET | `/api/v1/social` | Agent 3 | Persona | P1 | Curated social feed (§5.10). `GET /news?include=social` returns the same list as `social`. |
| 21 | GET · POST · PATCH · DELETE | `/api/v1/organizer/social[/{id}]` | Agent 3 | Organizer | P1 | Organizer curates posts from the official accounts and sites (§5.10). |
| 22 | POST | `/api/v1/organizer/upload` | Agent 3 | Organizer | P1 | Multipart `image` → public URL in the Supabase Storage bucket `social`. |
| 23 | GET · PUT · DELETE | `/api/v1/organizer/staff[/{id}]` | Agent 3 | Organizer | P0 | Live emergency staff positions (fire crews, stewards, help desks) → `/live-state.staff`. |
| 24 | POST | `/api/v1/organizer/emergency` | Agent 3 | Organizer | P0 | Emergency broadcast on/off → `/live-state.emergency`; every phone opens the emergency map. |

The `lineup` and `transport` modules have no HTTP routes: now-playing, countdowns and next departures are computed on the phone from the pack and the festival clock (so they work offline), and the same logic exists on the backend only as AI tools (§6.2). Their `router.py` declares an empty router so the wiring in `main.py` stays uniform.

### 5.2 `GET /api/v1/bootstrap`

Request: header `X-Demo-Persona`. No parameters. Response `200` — this is the complete pack (also `shared/fixtures/bootstrap.json`); the embedded `live` object has exactly the shape of §5.3 in its reset-baseline state.

```json
{
  "is_demo": true,
  "pack_version": "litoral-demo-1",
  "generated_at": "2026-12-13T10:00:00Z",
  "festival": {
    "id": "litoral_nights_demo",
    "name": "LITORAL NIGHTS (Demo Festival)",
    "venue_label": "NIBIRU festival park, Costinești (real venue layout)",
    "timezone": "Europe/Bucharest",
    "starts_at": "2027-07-08T13:00:00Z",
    "ends_at": "2027-07-11T03:00:00Z",
    "disclaimer": "Synthetic demo data. Not affiliated with any real festival, artist or vendor. Venue layout from public map data (© OpenStreetMap contributors, ODbL)."
  },
  "persona_id": "a1111111-1111-4111-8111-111111111111",
  "personas": [
    {"id": "a1111111-1111-4111-8111-111111111111", "display_name": "Andrei Popa", "tagline": "Solo, tight budget", "language": "ro", "home_zone_id": "hydration_central", "dietary": [], "default_group_size": 1, "initial_budget_bani": 15000, "wallet_access_default": true, "favorite_artist_ids": ["kronos_808", "sapte_valuri", "ecou_modular"]},
    {"id": "b2222222-2222-4222-8222-222222222222", "display_name": "Ioana Marin", "tagline": "Vegan, plans for four", "language": "ro", "home_zone_id": "trap_stage", "dietary": ["vegan"], "default_group_size": 4, "initial_budget_bani": 40000, "wallet_access_default": true, "favorite_artist_ids": ["mara_lux", "ecou_modular"]},
    {"id": "c3333333-3333-4333-8333-333333333333", "display_name": "Sam Carter", "tagline": "International visitor", "language": "en", "home_zone_id": "main_entrance", "dietary": ["gluten_free"], "default_group_size": 2, "initial_budget_bani": 60000, "wallet_access_default": true, "favorite_artist_ids": ["kronos_808", "dj_sirena"]}
  ],
  "zones": [
    {"id": "main_stage", "name": "Nibiru Arena", "kind": "stage", "x": 517, "y": 669, "sort_order": 1},
    {"id": "trap_stage", "name": "Nibiru Central Stage", "kind": "stage", "x": 746, "y": 393, "sort_order": 2},
    {"id": "electronic_tent", "name": "The Bus Music Spot", "kind": "stage", "x": 365, "y": 498, "sort_order": 3},
    {"id": "food_west", "name": "Food Corner North", "kind": "food_court", "x": 518, "y": 380, "sort_order": 4},
    {"id": "food_east", "name": "Food Corner East", "kind": "food_court", "x": 660, "y": 502, "sort_order": 5},
    {"id": "hydration_central", "name": "Central Plaza", "kind": "hydration", "x": 471, "y": 519, "sort_order": 6},
    {"id": "first_aid_north", "name": "Medical Tent North-West", "kind": "first_aid", "x": 196, "y": 480, "sort_order": 7},
    {"id": "main_entrance", "name": "Main Entrance (Acces Rapid North-West)", "kind": "entrance", "x": 200, "y": 314, "sort_order": 8},
    {"id": "shuttle_hub", "name": "Bus Station (Statie Autobuz)", "kind": "transport", "x": 23, "y": 262, "sort_order": 9},
    {"id": "gate_b", "name": "Gate B · Beach Entrance (Acces Rapid South-East)", "kind": "transport", "x": 780, "y": 738, "sort_order": 10}
  ],
  "zone_edges": [
    {"id": "e01", "from_zone_id": "main_entrance", "to_zone_id": "shuttle_hub", "walking_minutes": 3, "note": "Outside the fence, across the railway crossing"},
    {"id": "e02", "from_zone_id": "food_west", "to_zone_id": "main_entrance", "walking_minutes": 4, "note": "Through the north-west gate"},
    {"id": "e03", "from_zone_id": "first_aid_north", "to_zone_id": "main_entrance", "walking_minutes": 3, "note": null},
    {"id": "e04", "from_zone_id": "electronic_tent", "to_zone_id": "first_aid_north", "walking_minutes": 2, "note": null},
    {"id": "e05", "from_zone_id": "electronic_tent", "to_zone_id": "food_west", "walking_minutes": 4, "note": null},
    {"id": "e06", "from_zone_id": "electronic_tent", "to_zone_id": "hydration_central", "walking_minutes": 2, "note": null},
    {"id": "e07", "from_zone_id": "electronic_tent", "to_zone_id": "main_stage", "walking_minutes": 4, "note": "Past the planet lawn"},
    {"id": "e08", "from_zone_id": "food_west", "to_zone_id": "hydration_central", "walking_minutes": 2, "note": null},
    {"id": "e09", "from_zone_id": "food_west", "to_zone_id": "trap_stage", "walking_minutes": 3, "note": "North stall row"},
    {"id": "e10", "from_zone_id": "food_east", "to_zone_id": "food_west", "walking_minutes": 4, "note": null},
    {"id": "e11", "from_zone_id": "food_east", "to_zone_id": "hydration_central", "walking_minutes": 4, "note": null},
    {"id": "e12", "from_zone_id": "hydration_central", "to_zone_id": "main_stage", "walking_minutes": 2, "note": "Crowd-slowed approach"},
    {"id": "e13", "from_zone_id": "food_east", "to_zone_id": "trap_stage", "walking_minutes": 3, "note": null},
    {"id": "e14", "from_zone_id": "food_east", "to_zone_id": "main_stage", "walking_minutes": 4, "note": null},
    {"id": "e15", "from_zone_id": "gate_b", "to_zone_id": "main_stage", "walking_minutes": 5, "note": null},
    {"id": "e16", "from_zone_id": "gate_b", "to_zone_id": "trap_stage", "walking_minutes": 5, "note": "Along Strada Emil Costinescu, east side of the park"}
  ],
  "pois": [
    {"id": "water_central", "zone_id": "hydration_central", "name": "Water Point Central Plaza", "category": "water", "x": 471, "y": 519},
    {"id": "water_main", "zone_id": "main_stage", "name": "Water Point Nibiru Arena", "category": "water", "x": 494, "y": 640},
    {"id": "water_trap", "zone_id": "trap_stage", "name": "Water Point Central Stage", "category": "water", "x": 722, "y": 416},
    {"id": "toilets_west", "zone_id": "first_aid_north", "name": "Toilets North-West", "category": "toilets", "x": 209, "y": 405},
    {"id": "toilets_east", "zone_id": "main_stage", "name": "Toilets South-East (Arena / VIP)", "category": "toilets", "x": 585, "y": 647},
    {"id": "toilets_north", "zone_id": "trap_stage", "name": "Toilets North-East (Central Stage)", "category": "toilets", "x": 664, "y": 369},
    {"id": "toilets_gate", "zone_id": "main_entrance", "name": "Toilets Main Entrance", "category": "toilets", "x": 209, "y": 417},
    {"id": "fa_north_tent", "zone_id": "first_aid_north", "name": "Medical Tent North-West", "category": "first_aid", "x": 196, "y": 479},
    {"id": "fa_south_post", "zone_id": "gate_b", "name": "Medical Post South-East", "category": "first_aid", "x": 737, "y": 671},
    {"id": "sec_main_gate", "zone_id": "main_entrance", "name": "Police / Security Main Entrance", "category": "security", "x": 277, "y": 372},
    {"id": "sec_main_stage", "zone_id": "gate_b", "name": "Police / Security South-East", "category": "security", "x": 745, "y": 691},
    {"id": "stop_shuttles", "zone_id": "shuttle_hub", "name": "Bus Station Bays S1 / S2", "category": "shuttle_stop", "x": 23, "y": 262},
    {"id": "stop_local_bus", "zone_id": "shuttle_hub", "name": "Local Bus Stop", "category": "shuttle_stop", "x": 37, "y": 279},
    {"id": "rideshare_gate_b", "zone_id": "gate_b", "name": "Rideshare Pickup Gate B", "category": "rideshare", "x": 796, "y": 746}
  ],
  "artists": [
    {"id": "tomis_wave", "name": "Tomis Wave", "genre": "indie pop"},
    {"id": "ruxi_b", "name": "Ruxi B", "genre": "pop"},
    {"id": "vlad_ardeal", "name": "Vlad Ardeal", "genre": "hip-hop"},
    {"id": "kronos_808", "name": "KRONOS 808", "genre": "trap"},
    {"id": "nord2sud", "name": "Nord2Sud", "genre": "rap"},
    {"id": "farul_nou", "name": "Farul Nou", "genre": "trap"},
    {"id": "mara_lux", "name": "Mara Lux", "genre": "r&b"},
    {"id": "sapte_valuri", "name": "Șapte Valuri", "genre": "rap"},
    {"id": "briza_soundsystem", "name": "Briza Soundsystem", "genre": "house"},
    {"id": "dj_sirena", "name": "DJ Sirena", "genre": "techno"},
    {"id": "ecou_modular", "name": "Ecou Modular", "genre": "melodic techno"}
  ],
  "performances": [
    {"id": "p_main_1", "artist_id": "tomis_wave", "stage_zone_id": "main_stage", "starts_at": "2027-07-09T19:00:00Z", "ends_at": "2027-07-09T20:15:00Z"},
    {"id": "p_main_2", "artist_id": "ruxi_b", "stage_zone_id": "main_stage", "starts_at": "2027-07-09T20:30:00Z", "ends_at": "2027-07-09T21:30:00Z"},
    {"id": "p_main_3", "artist_id": "vlad_ardeal", "stage_zone_id": "main_stage", "starts_at": "2027-07-09T21:45:00Z", "ends_at": "2027-07-09T22:30:00Z"},
    {"id": "p_main_4", "artist_id": "kronos_808", "stage_zone_id": "main_stage", "starts_at": "2027-07-09T22:45:00Z", "ends_at": "2027-07-10T00:00:00Z"},
    {"id": "p_trap_1", "artist_id": "nord2sud", "stage_zone_id": "trap_stage", "starts_at": "2027-07-09T19:30:00Z", "ends_at": "2027-07-09T20:30:00Z"},
    {"id": "p_trap_2", "artist_id": "farul_nou", "stage_zone_id": "trap_stage", "starts_at": "2027-07-09T20:45:00Z", "ends_at": "2027-07-09T21:45:00Z"},
    {"id": "p_trap_3", "artist_id": "mara_lux", "stage_zone_id": "trap_stage", "starts_at": "2027-07-09T22:00:00Z", "ends_at": "2027-07-09T22:50:00Z"},
    {"id": "p_trap_4", "artist_id": "sapte_valuri", "stage_zone_id": "trap_stage", "starts_at": "2027-07-09T23:00:00Z", "ends_at": "2027-07-10T00:00:00Z"},
    {"id": "p_elec_1", "artist_id": "briza_soundsystem", "stage_zone_id": "electronic_tent", "starts_at": "2027-07-09T19:00:00Z", "ends_at": "2027-07-09T21:00:00Z"},
    {"id": "p_elec_2", "artist_id": "dj_sirena", "stage_zone_id": "electronic_tent", "starts_at": "2027-07-09T21:15:00Z", "ends_at": "2027-07-09T23:00:00Z"},
    {"id": "p_elec_3", "artist_id": "ecou_modular", "stage_zone_id": "electronic_tent", "starts_at": "2027-07-09T23:00:00Z", "ends_at": "2027-07-10T01:00:00Z"}
  ],
  "vendors": [
    {"id": "street_burger_west", "zone_id": "food_west", "name": "Street Burger West", "category": "food", "kind": "burger_grill", "description": "Smash burgers and hot dogs off the grill.", "x": 493, "y": 363, "throughput_people_per_10min": 30, "baseline_queue_minutes": 4, "prep_minutes": 5, "is_open": true},
    {"id": "wrap_roll_west", "zone_id": "food_west", "name": "Wrap & Roll West", "category": "food", "kind": "wrap_stand", "description": "Fast wraps and one gluten-free bowl.", "x": 478, "y": 362, "throughput_people_per_10min": 45, "baseline_queue_minutes": 3, "prep_minutes": 4, "is_open": true},
    {"id": "covrig_co_west", "zone_id": "food_west", "name": "Covrig & Co West", "category": "food", "kind": "snack_kiosk", "description": "Warm covrigi, grab and go.", "x": 522, "y": 406, "throughput_people_per_10min": 60, "baseline_queue_minutes": 2, "prep_minutes": 1, "is_open": true},
    {"id": "bar_litoral_west", "zone_id": "food_west", "name": "Bar Litoral West", "category": "drinks", "kind": "drinks_bar", "description": "Draft beer, lemonade, water.", "x": 520, "y": 416, "throughput_people_per_10min": 80, "baseline_queue_minutes": 5, "prep_minutes": 1, "is_open": true},
    {"id": "veggie_lab_east", "zone_id": "food_east", "name": "Veggie Lab East", "category": "food", "kind": "veggie_kitchen", "description": "Vegan and vegetarian bowls and toasts.", "x": 671, "y": 500, "throughput_people_per_10min": 40, "baseline_queue_minutes": 2, "prep_minutes": 4, "is_open": true},
    {"id": "langos_mare_east", "zone_id": "food_east", "name": "Langoș de la Mare East", "category": "food", "kind": "langos_stand", "description": "Fried langoș, savory and sweet.", "x": 663, "y": 567, "throughput_people_per_10min": 35, "baseline_queue_minutes": 9, "prep_minutes": 3, "is_open": true},
    {"id": "mici_grill_east", "zone_id": "food_east", "name": "Mici & Grill East", "category": "food", "kind": "grill", "description": "Mici, pork neck and sausages.", "x": 685, "y": 481, "throughput_people_per_10min": 30, "baseline_queue_minutes": 11, "prep_minutes": 6, "is_open": true},
    {"id": "pizza_felie_east", "zone_id": "food_east", "name": "Pizza la Felie East", "category": "food", "kind": "pizza_slice", "description": "Pizza by the slice.", "x": 640, "y": 439, "throughput_people_per_10min": 50, "baseline_queue_minutes": 6, "prep_minutes": 2, "is_open": true},
    {"id": "bar_val_east", "zone_id": "food_east", "name": "Bar Val East", "category": "drinks", "kind": "drinks_bar", "description": "Draft beer, spritz, water.", "x": 692, "y": 541, "throughput_people_per_10min": 80, "baseline_queue_minutes": 4, "prep_minutes": 1, "is_open": true},
    {"id": "gelato_tent", "zone_id": "electronic_tent", "name": "Gelato & Clătite Tent", "category": "food", "kind": "dessert", "description": "Gelato, sorbet and crêpes.", "x": 393, "y": 403, "throughput_people_per_10min": 40, "baseline_queue_minutes": 3, "prep_minutes": 2, "is_open": true},
    {"id": "espresso_poarta", "zone_id": "main_entrance", "name": "Espresso la Poartă", "category": "drinks", "kind": "coffee", "description": "Coffee and croissants at the gate.", "x": 229, "y": 412, "throughput_people_per_10min": 50, "baseline_queue_minutes": 2, "prep_minutes": 2, "is_open": true},
    {"id": "bar_trap", "zone_id": "trap_stage", "name": "Bar Trap", "category": "drinks", "kind": "drinks_bar", "description": "Beer, energy drinks, water.", "x": 689, "y": 399, "throughput_people_per_10min": 80, "baseline_queue_minutes": 7, "prep_minutes": 1, "is_open": true}
  ],
  "menu_items": [
    {"id": "sbw_hot_dog", "vendor_id": "street_burger_west", "name": "Hot Dog Clasic", "category": "main", "price_bani": 1200, "dietary_tags": [], "allergens": ["gluten", "mustard"], "is_available": true, "sort_order": 1},
    {"id": "sbw_smash_burger", "vendor_id": "street_burger_west", "name": "Smash Burger Vită", "category": "main", "price_bani": 2400, "dietary_tags": [], "allergens": ["gluten", "milk", "eggs", "mustard", "sesame"], "is_available": true, "sort_order": 2},
    {"id": "sbw_chicken_burger", "vendor_id": "street_burger_west", "name": "Burger Crispy Pui", "category": "main", "price_bani": 2200, "dietary_tags": ["halal"], "allergens": ["gluten", "eggs", "milk"], "is_available": true, "sort_order": 3},
    {"id": "sbw_fries", "vendor_id": "street_burger_west", "name": "Cartofi Prăjiți", "category": "snack", "price_bani": 1000, "dietary_tags": ["vegan", "vegetarian"], "allergens": [], "is_available": true, "sort_order": 4},
    {"id": "wrw_falafel_wrap", "vendor_id": "wrap_roll_west", "name": "Wrap Falafel", "category": "main", "price_bani": 1400, "dietary_tags": ["vegan", "vegetarian"], "allergens": ["gluten", "sesame"], "is_available": true, "sort_order": 1},
    {"id": "wrw_chicken_wrap", "vendor_id": "wrap_roll_west", "name": "Wrap Pui la Grătar", "category": "main", "price_bani": 1600, "dietary_tags": ["halal"], "allergens": ["gluten", "milk"], "is_available": true, "sort_order": 2},
    {"id": "wrw_beef_wrap", "vendor_id": "wrap_roll_west", "name": "Wrap Vită & Cheddar", "category": "main", "price_bani": 1900, "dietary_tags": [], "allergens": ["gluten", "milk", "mustard"], "is_available": true, "sort_order": 3},
    {"id": "wrw_gf_bowl", "vendor_id": "wrap_roll_west", "name": "Bowl Pui fără Gluten", "category": "main", "price_bani": 2100, "dietary_tags": ["gluten_free", "halal"], "allergens": ["milk"], "is_available": true, "sort_order": 4},
    {"id": "ccw_covrig_sare", "vendor_id": "covrig_co_west", "name": "Covrig cu Sare", "category": "snack", "price_bani": 500, "dietary_tags": ["vegan", "vegetarian"], "allergens": ["gluten", "sesame"], "is_available": true, "sort_order": 1},
    {"id": "ccw_covrig_cascaval", "vendor_id": "covrig_co_west", "name": "Covrig cu Cașcaval", "category": "snack", "price_bani": 800, "dietary_tags": ["vegetarian"], "allergens": ["gluten", "milk"], "is_available": true, "sort_order": 2},
    {"id": "ccw_covridog", "vendor_id": "covrig_co_west", "name": "Covridog", "category": "snack", "price_bani": 1000, "dietary_tags": [], "allergens": ["gluten", "mustard"], "is_available": true, "sort_order": 3},
    {"id": "blw_beer", "vendor_id": "bar_litoral_west", "name": "Bere Draft 400 ml", "category": "drink", "price_bani": 1500, "dietary_tags": ["vegan", "vegetarian"], "allergens": ["gluten"], "is_available": true, "sort_order": 1},
    {"id": "blw_lemonade", "vendor_id": "bar_litoral_west", "name": "Limonadă cu Mentă", "category": "drink", "price_bani": 1400, "dietary_tags": ["vegan", "vegetarian", "gluten_free", "halal"], "allergens": [], "is_available": true, "sort_order": 2},
    {"id": "blw_water", "vendor_id": "bar_litoral_west", "name": "Apă Plată 500 ml", "category": "drink", "price_bani": 800, "dietary_tags": ["vegan", "vegetarian", "gluten_free", "halal"], "allergens": [], "is_available": true, "sort_order": 3},
    {"id": "vle_halloumi_toast", "vendor_id": "veggie_lab_east", "name": "Toast cu Halloumi", "category": "main", "price_bani": 1400, "dietary_tags": ["vegetarian"], "allergens": ["gluten", "milk"], "is_available": true, "sort_order": 1},
    {"id": "vle_falafel_bowl", "vendor_id": "veggie_lab_east", "name": "Bowl Hummus & Falafel", "category": "main", "price_bani": 1600, "dietary_tags": ["vegan", "vegetarian"], "allergens": ["sesame"], "is_available": true, "sort_order": 2},
    {"id": "vle_buddha_bowl", "vendor_id": "veggie_lab_east", "name": "Buddha Bowl Quinoa", "category": "main", "price_bani": 2200, "dietary_tags": ["vegan", "vegetarian", "gluten_free"], "allergens": ["soy", "sesame"], "is_available": true, "sort_order": 3},
    {"id": "vle_smoothie", "vendor_id": "veggie_lab_east", "name": "Smoothie Mango", "category": "drink", "price_bani": 1500, "dietary_tags": ["vegan", "vegetarian", "gluten_free"], "allergens": [], "is_available": true, "sort_order": 4},
    {"id": "lme_langos_simplu", "vendor_id": "langos_mare_east", "name": "Langoș Simplu cu Usturoi", "category": "main", "price_bani": 1000, "dietary_tags": ["vegan", "vegetarian"], "allergens": null, "is_available": true, "sort_order": 1},
    {"id": "lme_langos_branza", "vendor_id": "langos_mare_east", "name": "Langoș cu Brânză și Smântână", "category": "main", "price_bani": 1500, "dietary_tags": ["vegetarian"], "allergens": null, "is_available": true, "sort_order": 2},
    {"id": "lme_langos_ciocolata", "vendor_id": "langos_mare_east", "name": "Langoș cu Cremă de Ciocolată", "category": "dessert", "price_bani": 1600, "dietary_tags": ["vegetarian"], "allergens": null, "is_available": true, "sort_order": 3},
    {"id": "mge_mici", "vendor_id": "mici_grill_east", "name": "Mici (3 buc) cu Muștar", "category": "main", "price_bani": 2000, "dietary_tags": [], "allergens": ["mustard"], "is_available": true, "sort_order": 1},
    {"id": "mge_ceafa", "vendor_id": "mici_grill_east", "name": "Ceafă la Grătar cu Cartofi", "category": "main", "price_bani": 2800, "dietary_tags": ["gluten_free"], "allergens": [], "is_available": true, "sort_order": 2},
    {"id": "mge_carnati", "vendor_id": "mici_grill_east", "name": "Cârnați la Grătar", "category": "main", "price_bani": 2400, "dietary_tags": [], "allergens": null, "is_available": true, "sort_order": 3},
    {"id": "pfe_margherita", "vendor_id": "pizza_felie_east", "name": "Felie Margherita", "category": "main", "price_bani": 1600, "dietary_tags": ["vegetarian"], "allergens": ["gluten", "milk"], "is_available": true, "sort_order": 1},
    {"id": "pfe_marinara", "vendor_id": "pizza_felie_east", "name": "Felie Marinara", "category": "main", "price_bani": 1600, "dietary_tags": ["vegan", "vegetarian"], "allergens": ["gluten"], "is_available": true, "sort_order": 2},
    {"id": "pfe_diavola", "vendor_id": "pizza_felie_east", "name": "Felie Diavola", "category": "main", "price_bani": 1900, "dietary_tags": [], "allergens": ["gluten", "milk"], "is_available": true, "sort_order": 3},
    {"id": "bve_beer", "vendor_id": "bar_val_east", "name": "Bere Draft 400 ml", "category": "drink", "price_bani": 1500, "dietary_tags": ["vegan", "vegetarian"], "allergens": ["gluten"], "is_available": true, "sort_order": 1},
    {"id": "bve_spritz", "vendor_id": "bar_val_east", "name": "Șpriț de Vară", "category": "drink", "price_bani": 2200, "dietary_tags": ["vegan", "vegetarian", "gluten_free"], "allergens": ["sulphites"], "is_available": true, "sort_order": 2},
    {"id": "bve_water", "vendor_id": "bar_val_east", "name": "Apă Plată 500 ml", "category": "drink", "price_bani": 800, "dietary_tags": ["vegan", "vegetarian", "gluten_free", "halal"], "allergens": [], "is_available": true, "sort_order": 3},
    {"id": "glt_gelato", "vendor_id": "gelato_tent", "name": "Gelato 2 Cupe", "category": "dessert", "price_bani": 1400, "dietary_tags": ["vegetarian", "gluten_free"], "allergens": ["milk"], "is_available": true, "sort_order": 1},
    {"id": "glt_sorbet", "vendor_id": "gelato_tent", "name": "Sorbet de Lămâie", "category": "dessert", "price_bani": 1200, "dietary_tags": ["vegan", "vegetarian", "gluten_free"], "allergens": [], "is_available": true, "sort_order": 2},
    {"id": "glt_clatita", "vendor_id": "gelato_tent", "name": "Clătită cu Dulceață", "category": "dessert", "price_bani": 1300, "dietary_tags": ["vegetarian"], "allergens": ["gluten", "milk", "eggs"], "is_available": true, "sort_order": 3},
    {"id": "esp_espresso", "vendor_id": "espresso_poarta", "name": "Espresso", "category": "drink", "price_bani": 900, "dietary_tags": ["vegan", "vegetarian", "gluten_free", "halal"], "allergens": [], "is_available": true, "sort_order": 1},
    {"id": "esp_flat_white", "vendor_id": "espresso_poarta", "name": "Flat White", "category": "drink", "price_bani": 1400, "dietary_tags": ["vegetarian", "gluten_free"], "allergens": ["milk"], "is_available": true, "sort_order": 2},
    {"id": "esp_croissant", "vendor_id": "espresso_poarta", "name": "Croissant cu Unt", "category": "snack", "price_bani": 1100, "dietary_tags": ["vegetarian"], "allergens": ["gluten", "milk", "eggs"], "is_available": true, "sort_order": 3},
    {"id": "btr_beer", "vendor_id": "bar_trap", "name": "Bere Draft 400 ml", "category": "drink", "price_bani": 1500, "dietary_tags": ["vegan", "vegetarian"], "allergens": ["gluten"], "is_available": true, "sort_order": 1},
    {"id": "btr_energy", "vendor_id": "bar_trap", "name": "Energizant 250 ml", "category": "drink", "price_bani": 1300, "dietary_tags": ["vegan", "vegetarian", "gluten_free"], "allergens": [], "is_available": true, "sort_order": 2},
    {"id": "btr_water", "vendor_id": "bar_trap", "name": "Apă Plată 500 ml", "category": "drink", "price_bani": 800, "dietary_tags": ["vegan", "vegetarian", "gluten_free", "halal"], "allergens": [], "is_available": true, "sort_order": 3}
  ],
  "transport_routes": [
    {"id": "s1_constanta", "name": "Shuttle S1 → Constanța Gară", "kind": "shuttle", "destination": "Constanța Gară", "pickup_zone_id": "shuttle_hub", "pickup_poi_id": "stop_shuttles", "fare_bani": 2500, "provenance": "static_schedule", "note": "Demo timetable"},
    {"id": "s2_mamaia", "name": "Shuttle S2 → Mamaia", "kind": "shuttle", "destination": "Mamaia", "pickup_zone_id": "shuttle_hub", "pickup_poi_id": "stop_shuttles", "fare_bani": 3000, "provenance": "static_schedule", "note": "Demo timetable"},
    {"id": "local_costinesti", "name": "Local → Costinești Gară", "kind": "bus", "destination": "Costinești Gară", "pickup_zone_id": "shuttle_hub", "pickup_poi_id": "stop_local_bus", "fare_bani": 500, "provenance": "static_schedule", "note": "Demo timetable"},
    {"id": "rideshare_gate_b", "name": "Rideshare Gate B", "kind": "rideshare", "destination": "On demand", "pickup_zone_id": "gate_b", "pickup_poi_id": "rideshare_gate_b", "fare_bani": null, "provenance": "static_schedule", "note": "Pickup zone only, no timetable"}
  ],
  "transport_departures": [
    {"id": "dep_s1_constanta_2000", "route_id": "s1_constanta", "departs_at": "2027-07-09T17:00:00Z", "is_last_of_night": false},
    {"id": "dep_s1_constanta_2030", "route_id": "s1_constanta", "departs_at": "2027-07-09T17:30:00Z", "is_last_of_night": false},
    {"id": "dep_s1_constanta_2100", "route_id": "s1_constanta", "departs_at": "2027-07-09T18:00:00Z", "is_last_of_night": false},
    {"id": "dep_s1_constanta_2130", "route_id": "s1_constanta", "departs_at": "2027-07-09T18:30:00Z", "is_last_of_night": false},
    {"id": "dep_s1_constanta_2200", "route_id": "s1_constanta", "departs_at": "2027-07-09T19:00:00Z", "is_last_of_night": false},
    {"id": "dep_s1_constanta_2230", "route_id": "s1_constanta", "departs_at": "2027-07-09T19:30:00Z", "is_last_of_night": false},
    {"id": "dep_s1_constanta_2300", "route_id": "s1_constanta", "departs_at": "2027-07-09T20:00:00Z", "is_last_of_night": false},
    {"id": "dep_s1_constanta_2330", "route_id": "s1_constanta", "departs_at": "2027-07-09T20:30:00Z", "is_last_of_night": false},
    {"id": "dep_s1_constanta_0000", "route_id": "s1_constanta", "departs_at": "2027-07-09T21:00:00Z", "is_last_of_night": false},
    {"id": "dep_s1_constanta_0030", "route_id": "s1_constanta", "departs_at": "2027-07-09T21:30:00Z", "is_last_of_night": false},
    {"id": "dep_s1_constanta_0100", "route_id": "s1_constanta", "departs_at": "2027-07-09T22:00:00Z", "is_last_of_night": false},
    {"id": "dep_s1_constanta_0130", "route_id": "s1_constanta", "departs_at": "2027-07-09T22:30:00Z", "is_last_of_night": false},
    {"id": "dep_s1_constanta_0200", "route_id": "s1_constanta", "departs_at": "2027-07-09T23:00:00Z", "is_last_of_night": false},
    {"id": "dep_s1_constanta_0230", "route_id": "s1_constanta", "departs_at": "2027-07-09T23:30:00Z", "is_last_of_night": false},
    {"id": "dep_s1_constanta_0300", "route_id": "s1_constanta", "departs_at": "2027-07-10T00:00:00Z", "is_last_of_night": false},
    {"id": "dep_s1_constanta_0330", "route_id": "s1_constanta", "departs_at": "2027-07-10T00:30:00Z", "is_last_of_night": true},
    {"id": "dep_s2_mamaia_2020", "route_id": "s2_mamaia", "departs_at": "2027-07-09T17:20:00Z", "is_last_of_night": false},
    {"id": "dep_s2_mamaia_2100", "route_id": "s2_mamaia", "departs_at": "2027-07-09T18:00:00Z", "is_last_of_night": false},
    {"id": "dep_s2_mamaia_2140", "route_id": "s2_mamaia", "departs_at": "2027-07-09T18:40:00Z", "is_last_of_night": false},
    {"id": "dep_s2_mamaia_2220", "route_id": "s2_mamaia", "departs_at": "2027-07-09T19:20:00Z", "is_last_of_night": false},
    {"id": "dep_s2_mamaia_2300", "route_id": "s2_mamaia", "departs_at": "2027-07-09T20:00:00Z", "is_last_of_night": false},
    {"id": "dep_s2_mamaia_2340", "route_id": "s2_mamaia", "departs_at": "2027-07-09T20:40:00Z", "is_last_of_night": false},
    {"id": "dep_s2_mamaia_0020", "route_id": "s2_mamaia", "departs_at": "2027-07-09T21:20:00Z", "is_last_of_night": false},
    {"id": "dep_s2_mamaia_0100", "route_id": "s2_mamaia", "departs_at": "2027-07-09T22:00:00Z", "is_last_of_night": false},
    {"id": "dep_s2_mamaia_0140", "route_id": "s2_mamaia", "departs_at": "2027-07-09T22:40:00Z", "is_last_of_night": false},
    {"id": "dep_s2_mamaia_0220", "route_id": "s2_mamaia", "departs_at": "2027-07-09T23:20:00Z", "is_last_of_night": false},
    {"id": "dep_s2_mamaia_0300", "route_id": "s2_mamaia", "departs_at": "2027-07-10T00:00:00Z", "is_last_of_night": false},
    {"id": "dep_s2_mamaia_0340", "route_id": "s2_mamaia", "departs_at": "2027-07-10T00:40:00Z", "is_last_of_night": true},
    {"id": "dep_local_costinesti_2025", "route_id": "local_costinesti", "departs_at": "2027-07-09T17:25:00Z", "is_last_of_night": false},
    {"id": "dep_local_costinesti_2125", "route_id": "local_costinesti", "departs_at": "2027-07-09T18:25:00Z", "is_last_of_night": false},
    {"id": "dep_local_costinesti_2225", "route_id": "local_costinesti", "departs_at": "2027-07-09T19:25:00Z", "is_last_of_night": false},
    {"id": "dep_local_costinesti_2325", "route_id": "local_costinesti", "departs_at": "2027-07-09T20:25:00Z", "is_last_of_night": false},
    {"id": "dep_local_costinesti_0025", "route_id": "local_costinesti", "departs_at": "2027-07-09T21:25:00Z", "is_last_of_night": false},
    {"id": "dep_local_costinesti_0125", "route_id": "local_costinesti", "departs_at": "2027-07-09T22:25:00Z", "is_last_of_night": false},
    {"id": "dep_local_costinesti_0225", "route_id": "local_costinesti", "departs_at": "2027-07-09T23:25:00Z", "is_last_of_night": false},
    {"id": "dep_local_costinesti_0325", "route_id": "local_costinesti", "departs_at": "2027-07-10T00:25:00Z", "is_last_of_night": true}
  ],
  "safety_guidance": [
    {"id": "call_112", "topic": "medical", "title_en": "Life-threatening emergency", "body_en": "Call 112 now. Say the festival name, your nearest zone and what happened. Stay with the person until help arrives.", "title_ro": "Urgență gravă", "body_ro": "Sună acum la 112. Spune numele festivalului, zona cea mai apropiată și ce s-a întâmplat. Rămâi lângă persoană până sosește ajutorul.", "source": "general_guidance"},
    {"id": "first_aid", "topic": "general", "title_en": "Not sure how serious it is?", "body_en": "Walk to the nearest First Aid point or stop any staff member. First Aid is free and open all night.", "title_ro": "Nu știi cât de grav e?", "body_ro": "Mergi la cel mai apropiat punct de prim ajutor sau oprește orice membru al staffului. Primul ajutor e gratuit și deschis toată noaptea.", "source": "general_guidance"},
    {"id": "heat", "topic": "heat", "title_en": "Dizzy, overheated or faint", "body_en": "Move out of the crowd, sit down somewhere cooler and sip water. Ask for First Aid, and call 112 if the person does not respond normally.", "title_ro": "Amețeală, căldură sau leșin", "body_ro": "Ieși din mulțime, așază-te într-un loc mai răcoros și bea apă cu înghițituri mici. Cere prim ajutor și sună la 112 dacă persoana nu răspunde normal.", "source": "general_guidance"},
    {"id": "lost_person", "topic": "lost_person", "title_en": "Lost your group", "body_en": "Meet at Central Plaza, the default meeting point in the middle of the grounds. If a child or vulnerable person is missing, tell Security immediately.", "title_ro": "Ți-ai pierdut grupul", "body_ro": "Întâlniți-vă la Central Plaza, punctul de întâlnire din mijlocul festivalului. Dacă lipsește un copil sau o persoană vulnerabilă, anunță imediat Security.", "source": "general_guidance"},
    {"id": "security", "topic": "security", "title_en": "Feeling unsafe or harassed", "body_en": "Go to the nearest Security Post or any bar and ask staff for help. In immediate danger, call 112.", "title_ro": "Te simți în nesiguranță", "body_ro": "Mergi la cel mai apropiat Security Post sau la orice bar și cere ajutorul staffului. În pericol imediat, sună la 112.", "source": "general_guidance"}
  ],
  "demo_prompts": [
    {"id": "copilot_budget_solo", "mode": "copilot", "language": "ro", "text": "Am 12 lei, ce pot mânca?"},
    {"id": "copilot_group_vegan", "mode": "copilot", "language": "ro", "text": "Suntem 4, un vegan, avem 60 lei și 25 minute până la concert, unde mâncăm?"},
    {"id": "copilot_last_shuttle", "mode": "copilot", "language": "en", "text": "When is the last shuttle to Constanța?"},
    {"id": "planner_rest_of_night", "mode": "planner", "language": "ro", "text": "Fă-mi planul pentru restul nopții"},
    {"id": "planner_kronos_food", "mode": "planner", "language": "en", "text": "Plan my night around KRONOS 808 with one food stop"},
    {"id": "planner_budget_50", "mode": "planner", "language": "ro", "text": "Am 50 lei pentru toată noaptea, ce plan îmi faci?"},
    {"id": "emergency_first_aid", "mode": "emergency", "language": "ro", "text": "Unde e cel mai apropiat punct de prim ajutor?"},
    {"id": "emergency_dizzy", "mode": "emergency", "language": "en", "text": "My friend feels dizzy, what do I do?"},
    {"id": "emergency_lost_group", "mode": "emergency", "language": "en", "text": "I lost my group"}
  ],
  "constants": {
    "queue_short_max": 5,
    "queue_moderate_max": 14,
    "surge_threshold_minutes": 15,
    "near_tie_minutes": 2,
    "eat_sit_minutes": 10,
    "eat_walk_minutes": 0,
    "unknown_queue_assumed_minutes": 8,
    "queue_report_cooldown_minutes": 10,
    "bucket_minutes": {"0-5": 3, "5-10": 8, "10-20": 15, "20+": 25},
    "live_poll_ms": 5000,
    "emergency_number": "112",
    "currency": "RON",
    "voice_enabled": true
  },
  "news": [
    {"id": "e0000000-0000-4000-8000-000000000002", "kind": "safety", "title": "Free water at 3 points", "body": "Refill at Central Plaza, Nibiru Arena and Nibiru Central Stage.", "vendor_id": null, "created_at": "2026-12-12T08:00:01Z", "is_demo": true},
    {"id": "e0000000-0000-4000-8000-000000000001", "kind": "announcement", "title": "Welcome to LITORAL NIGHTS (demo)", "body": "Synthetic demo festival. Lineup, prices and queues are simulated.", "vendor_id": null, "created_at": "2026-12-12T08:00:00Z", "is_demo": true}
  ],
  "live": {
    "is_demo": true,
    "state_version": 1,
    "clock": {"mode": "pinned", "festival_now": "2027-07-09T22:20:00Z", "server_now": "2026-12-13T10:00:00Z"},
    "vendors": [
      {"vendor_id": "street_burger_west", "estimated_minutes": 4, "level": "short", "source": "baseline", "sample_size": 0, "confidence": "low", "updated_at": null, "routed_people_10min": 0, "queue_minutes_projected": 4, "load_level": "low"},
      {"vendor_id": "wrap_roll_west", "estimated_minutes": 3, "level": "short", "source": "baseline", "sample_size": 0, "confidence": "low", "updated_at": null, "routed_people_10min": 0, "queue_minutes_projected": 3, "load_level": "low"},
      {"vendor_id": "covrig_co_west", "estimated_minutes": 2, "level": "short", "source": "baseline", "sample_size": 0, "confidence": "low", "updated_at": null, "routed_people_10min": 0, "queue_minutes_projected": 2, "load_level": "low"},
      {"vendor_id": "bar_litoral_west", "estimated_minutes": 5, "level": "short", "source": "baseline", "sample_size": 0, "confidence": "low", "updated_at": null, "routed_people_10min": 0, "queue_minutes_projected": 5, "load_level": "low"},
      {"vendor_id": "veggie_lab_east", "estimated_minutes": 2, "level": "short", "source": "baseline", "sample_size": 0, "confidence": "low", "updated_at": null, "routed_people_10min": 0, "queue_minutes_projected": 2, "load_level": "low"},
      {"vendor_id": "langos_mare_east", "estimated_minutes": 9, "level": "moderate", "source": "baseline", "sample_size": 0, "confidence": "low", "updated_at": null, "routed_people_10min": 0, "queue_minutes_projected": 9, "load_level": "low"},
      {"vendor_id": "mici_grill_east", "estimated_minutes": 11, "level": "moderate", "source": "baseline", "sample_size": 0, "confidence": "low", "updated_at": null, "routed_people_10min": 0, "queue_minutes_projected": 11, "load_level": "low"},
      {"vendor_id": "pizza_felie_east", "estimated_minutes": 6, "level": "moderate", "source": "baseline", "sample_size": 0, "confidence": "low", "updated_at": null, "routed_people_10min": 0, "queue_minutes_projected": 6, "load_level": "low"},
      {"vendor_id": "bar_val_east", "estimated_minutes": 4, "level": "short", "source": "baseline", "sample_size": 0, "confidence": "low", "updated_at": null, "routed_people_10min": 0, "queue_minutes_projected": 4, "load_level": "low"},
      {"vendor_id": "gelato_tent", "estimated_minutes": 3, "level": "short", "source": "baseline", "sample_size": 0, "confidence": "low", "updated_at": null, "routed_people_10min": 0, "queue_minutes_projected": 3, "load_level": "low"},
      {"vendor_id": "espresso_poarta", "estimated_minutes": 2, "level": "short", "source": "baseline", "sample_size": 0, "confidence": "low", "updated_at": null, "routed_people_10min": 0, "queue_minutes_projected": 2, "load_level": "low"},
      {"vendor_id": "bar_trap", "estimated_minutes": 7, "level": "moderate", "source": "baseline", "sample_size": 0, "confidence": "low", "updated_at": null, "routed_people_10min": 0, "queue_minutes_projected": 7, "load_level": "low"}
    ],
    "offers": [],
    "news": [
      {"id": "e0000000-0000-4000-8000-000000000002", "kind": "safety", "title": "Free water at 3 points", "body": "Refill at Central Plaza, Nibiru Arena and Nibiru Central Stage.", "vendor_id": null, "created_at": "2026-12-12T08:00:01Z", "is_demo": true},
      {"id": "e0000000-0000-4000-8000-000000000001", "kind": "announcement", "title": "Welcome to LITORAL NIGHTS (demo)", "body": "Synthetic demo festival. Lineup, prices and queues are simulated.", "vendor_id": null, "created_at": "2026-12-12T08:00:00Z", "is_demo": true}
    ]
  }
}
```

Notes: `personas` always contains all three (the switcher is local; only the header changes). `news` is the latest 10, newest first. `constants` is the only place the phone reads thresholds from. `safety_guidance` and `demo_prompts` are served from `backend/app/ai/prompts/` files.

### 5.3 `GET /api/v1/live-state`

Request: header `X-Demo-Persona` or `X-Organizer-Key`. No parameters. Served from a 1-second in-process cache that every mutation invalidates. `state_version` increases by 1 on every invalidation; clients skip re-rendering when it is unchanged (it restarts at 1 on server restart, so compare for inequality only). Size is about 4 KB raw and under 1 KB gzipped.

Response `200` — the state 40 seconds into the demo: one solo request was routed to Street Burger West, then the organizer surged it to 25 min and published −20% at Veggie Lab East (also `shared/fixtures/live_state_surge.json`):

```json
{
  "is_demo": true,
  "state_version": 4,
  "clock": {"mode": "pinned", "festival_now": "2027-07-09T22:20:40Z", "server_now": "2026-12-13T10:00:40Z"},
  "vendors": [
    {"vendor_id": "street_burger_west", "estimated_minutes": 25, "level": "surge", "source": "organizer_override", "sample_size": 0, "confidence": "high", "updated_at": "2026-12-13T10:00:20Z", "routed_people_10min": 1, "queue_minutes_projected": 26, "load_level": "high"},
    {"vendor_id": "wrap_roll_west", "estimated_minutes": 3, "level": "short", "source": "baseline", "sample_size": 0, "confidence": "low", "updated_at": null, "routed_people_10min": 0, "queue_minutes_projected": 3, "load_level": "low"},
    {"vendor_id": "covrig_co_west", "estimated_minutes": 2, "level": "short", "source": "baseline", "sample_size": 0, "confidence": "low", "updated_at": null, "routed_people_10min": 0, "queue_minutes_projected": 2, "load_level": "low"},
    {"vendor_id": "bar_litoral_west", "estimated_minutes": 5, "level": "short", "source": "baseline", "sample_size": 0, "confidence": "low", "updated_at": null, "routed_people_10min": 0, "queue_minutes_projected": 5, "load_level": "low"},
    {"vendor_id": "veggie_lab_east", "estimated_minutes": 2, "level": "short", "source": "baseline", "sample_size": 0, "confidence": "low", "updated_at": null, "routed_people_10min": 0, "queue_minutes_projected": 2, "load_level": "low"},
    {"vendor_id": "langos_mare_east", "estimated_minutes": 9, "level": "moderate", "source": "baseline", "sample_size": 0, "confidence": "low", "updated_at": null, "routed_people_10min": 0, "queue_minutes_projected": 9, "load_level": "low"},
    {"vendor_id": "mici_grill_east", "estimated_minutes": 11, "level": "moderate", "source": "baseline", "sample_size": 0, "confidence": "low", "updated_at": null, "routed_people_10min": 0, "queue_minutes_projected": 11, "load_level": "low"},
    {"vendor_id": "pizza_felie_east", "estimated_minutes": 6, "level": "moderate", "source": "baseline", "sample_size": 0, "confidence": "low", "updated_at": null, "routed_people_10min": 0, "queue_minutes_projected": 6, "load_level": "low"},
    {"vendor_id": "bar_val_east", "estimated_minutes": 4, "level": "short", "source": "baseline", "sample_size": 0, "confidence": "low", "updated_at": null, "routed_people_10min": 0, "queue_minutes_projected": 4, "load_level": "low"},
    {"vendor_id": "gelato_tent", "estimated_minutes": 3, "level": "short", "source": "baseline", "sample_size": 0, "confidence": "low", "updated_at": null, "routed_people_10min": 0, "queue_minutes_projected": 3, "load_level": "low"},
    {"vendor_id": "espresso_poarta", "estimated_minutes": 2, "level": "short", "source": "baseline", "sample_size": 0, "confidence": "low", "updated_at": null, "routed_people_10min": 0, "queue_minutes_projected": 2, "load_level": "low"},
    {"vendor_id": "bar_trap", "estimated_minutes": 7, "level": "moderate", "source": "baseline", "sample_size": 0, "confidence": "low", "updated_at": null, "routed_people_10min": 0, "queue_minutes_projected": 7, "load_level": "low"}
  ],
  "offers": [
    {"id": "f0000000-0000-4000-8000-000000000001", "vendor_id": "veggie_lab_east", "title": "-20% at Veggie Lab East", "discount_percent": 20, "starts_at": "2026-12-13T10:00:30Z", "ends_at": "2026-12-13T10:30:30Z", "is_demo": true}
  ],
  "news": [
    {"id": "e0000000-0000-4000-8000-000000000003", "kind": "flash_offer", "title": "⚡ -20% at Veggie Lab East", "body": "Valid for the next 30 minutes.", "vendor_id": "veggie_lab_east", "created_at": "2026-12-13T10:00:30Z", "is_demo": true},
    {"id": "e0000000-0000-4000-8000-000000000002", "kind": "safety", "title": "Free water at 3 points", "body": "Refill at Central Plaza, Nibiru Arena and Nibiru Central Stage.", "vendor_id": null, "created_at": "2026-12-12T08:00:01Z", "is_demo": true},
    {"id": "e0000000-0000-4000-8000-000000000001", "kind": "announcement", "title": "Welcome to LITORAL NIGHTS (demo)", "body": "Synthetic demo festival. Lineup, prices and queues are simulated.", "vendor_id": null, "created_at": "2026-12-12T08:00:00Z", "is_demo": true}
  ]
}
```

Field rules: `vendors` has exactly one entry per vendor, in seed order. `estimated_minutes` is the effective queue (§6.1 priority: active override → crowd median → baseline → unknown); map pins show it. `queue_minutes_projected` adds routed load (§6.4); food ranking uses it. `updated_at` is `null` for `baseline` and `unknown`. `offers` contains only active offers. `news` is the latest 5, newest first.

**Additive fields (contract change 12 Dec 2026, migration 0007; see §5.10).** Clients must treat both as optional (fixtures and older builds omit them):

```json
  "emergency": {"active": false, "title": "", "body": "", "started_at": null, "ended_at": null},
  "staff": [{"id": "fire_arena", "kind": "fire", "name": "Fire crew · Arena side", "px": 2330, "py": 1700, "active": true, "updated_at": "2026-12-12T15:30:39Z"}]
```

`staff` lists only active positions; `kind` ∈ `medic | police | fire | steward | help_desk`; `px`/`py` are pixels on the official 2026 map image (3840 × 2016, the space of `mobile/components/map/FestivalMap.tsx`). When `emergency.active` turns `true` the phone vibrates, opens the map in emergency mode and shows `title`/`body`; when it turns `false` it leaves emergency mode and shows "All clear". A new `offers[].id` shows a ⚡ toast.

### 5.4 `GET /api/v1/food/search`

Query parameters:

| Param | Type | Default | Meaning |
|---|---|---|---|
| `zone_id` | zone id | required | Where the user is. |
| `group_size` | int `1..20` | `1` | Number of diners. |
| `dietary` | csv of dietary tags | empty | Applies to every diner. |
| `special_diners` | csv of `tag:count` (join tags with `+`, e.g. `vegan:1` or `vegan+gluten_free:1`) | empty | Diners with extra requirements; the sum of counts must not exceed `group_size`. |
| `avoid_allergens` | csv of allergen codes | empty | Items containing any of them, or with unverified allergens, are excluded. |
| `budget_bani` | int | none | Total budget for the whole group. |
| `meal_type` | `meal` \| `snack` \| `drink` \| `any` | `meal` | `meal` = category `main`; `snack` = `snack` + `dessert`; `drink` = `drink`. |
| `deadline_minutes` | int | none | Minutes until the user must be at the destination. |
| `destination_zone_id` | zone id | `zone_id` | Where the user must be at the deadline. |
| `offers_only` | bool | `false` | Only vendors with an active offer. |
| `short_queue_only` | bool | `false` | Only vendors with `queue_minutes_projected < 10`. |
| `sort` | `fastest_total` \| `lowest_price` \| `shortest_queue` | `fastest_total` | Sort mode (§6.4). |
| `limit` | int `1..12` | `10` | Max results. |
| `record` | bool | `false` | When `true`, writes one `ai_recommendation_events` row for rank 1 with `source = 'smart_finder'`. |

Example: `GET /api/v1/food/search?zone_id=hydration_central&group_size=4&special_diners=vegan:1&budget_bani=6000&deadline_minutes=25&destination_zone_id=main_stage&limit=3` as Andrei in the demo state above. Response `200` (also `shared/fixtures/food_search_demo.json`):

```json
{
  "is_demo": true,
  "generated_at": "2026-12-13T10:01:30Z",
  "festival_now": "2027-07-09T22:21:30Z",
  "query": {
    "zone_id": "hydration_central",
    "group_size": 4,
    "dietary_all": [],
    "special_diners": [{"dietary": ["vegan"], "count": 1}],
    "avoid_allergens": [],
    "budget_bani": 6000,
    "meal_type": "meal",
    "deadline_minutes": 25,
    "destination_zone_id": "main_stage",
    "offers_only": false,
    "short_queue_only": false,
    "sort": "fastest_total",
    "limit": 3,
    "record": false
  },
  "results": [
    {
      "type": "food_option",
      "rank": 1,
      "vendor_id": "veggie_lab_east",
      "vendor_name": "Veggie Lab East",
      "zone_id": "food_east",
      "zone_name": "Food Corner East",
      "picks": [
        {"menu_item_id": "vle_halloumi_toast", "name": "Toast cu Halloumi", "quantity": 3, "unit_price_bani": 1400, "unit_price_final_bani": 1120, "dietary_tags": ["vegetarian"], "allergens": ["gluten", "milk"]},
        {"menu_item_id": "vle_falafel_bowl", "name": "Bowl Hummus & Falafel", "quantity": 1, "unit_price_bani": 1600, "unit_price_final_bani": 1280, "dietary_tags": ["vegan", "vegetarian"], "allergens": ["sesame"]}
      ],
      "subtotal_bani": 5800,
      "discount_bani": 1160,
      "total_bani": 4640,
      "budget_bani": 6000,
      "budget_left_bani": 1360,
      "offer": {
        "id": "f0000000-0000-4000-8000-000000000001",
        "title": "-20% at Veggie Lab East",
        "discount_percent": 20,
        "ends_at": "2026-12-13T10:30:30Z"
      },
      "walking_minutes": 4,
      "path_zone_ids": ["hydration_central", "food_east"],
      "queue_minutes_now": 2,
      "queue_minutes_projected": 2,
      "queue_level": "short",
      "queue_source": "baseline",
      "prep_minutes": 4,
      "time_to_food_minutes": 10,
      "deadline": {
        "deadline_minutes": 25,
        "destination_zone_id": "main_stage",
        "eat_mode": "sit",
        "eat_minutes": 10,
        "return_walking_minutes": 4,
        "total_minutes": 24,
        "slack_minutes": 1
      },
      "routed_people_10min": 0,
      "load_level": "low",
      "allergens_unverified": false,
      "warnings": [],
      "actions": [
        {"type": "view_on_map", "label": "View on Map", "vendor_id": "veggie_lab_east"},
        {"type": "open_menu", "label": "Open Menu", "vendor_id": "veggie_lab_east"}
      ]
    },
    {
      "type": "food_option",
      "rank": 2,
      "vendor_id": "wrap_roll_west",
      "vendor_name": "Wrap & Roll West",
      "zone_id": "food_west",
      "zone_name": "Food Corner North",
      "picks": [
        {"menu_item_id": "wrw_falafel_wrap", "name": "Wrap Falafel", "quantity": 4, "unit_price_bani": 1400, "unit_price_final_bani": 1400, "dietary_tags": ["vegan", "vegetarian"], "allergens": ["gluten", "sesame"]}
      ],
      "subtotal_bani": 5600,
      "discount_bani": 0,
      "total_bani": 5600,
      "budget_bani": 6000,
      "budget_left_bani": 400,
      "offer": null,
      "walking_minutes": 2,
      "path_zone_ids": ["hydration_central", "food_west"],
      "queue_minutes_now": 3,
      "queue_minutes_projected": 3,
      "queue_level": "short",
      "queue_source": "baseline",
      "prep_minutes": 4,
      "time_to_food_minutes": 9,
      "deadline": {
        "deadline_minutes": 25,
        "destination_zone_id": "main_stage",
        "eat_mode": "sit",
        "eat_minutes": 10,
        "return_walking_minutes": 4,
        "total_minutes": 23,
        "slack_minutes": 2
      },
      "routed_people_10min": 0,
      "load_level": "low",
      "allergens_unverified": false,
      "warnings": [],
      "actions": [
        {"type": "view_on_map", "label": "View on Map", "vendor_id": "wrap_roll_west"},
        {"type": "open_menu", "label": "Open Menu", "vendor_id": "wrap_roll_west"}
      ]
    },
    {
      "type": "food_option",
      "rank": 3,
      "vendor_id": "langos_mare_east",
      "vendor_name": "Langoș de la Mare East",
      "zone_id": "food_east",
      "zone_name": "Food Corner East",
      "picks": [
        {"menu_item_id": "lme_langos_simplu", "name": "Langoș Simplu cu Usturoi", "quantity": 4, "unit_price_bani": 1000, "unit_price_final_bani": 1000, "dietary_tags": ["vegan", "vegetarian"], "allergens": null}
      ],
      "subtotal_bani": 4000,
      "discount_bani": 0,
      "total_bani": 4000,
      "budget_bani": 6000,
      "budget_left_bani": 2000,
      "offer": null,
      "walking_minutes": 4,
      "path_zone_ids": ["hydration_central", "food_east"],
      "queue_minutes_now": 9,
      "queue_minutes_projected": 9,
      "queue_level": "moderate",
      "queue_source": "baseline",
      "prep_minutes": 3,
      "time_to_food_minutes": 16,
      "deadline": {
        "deadline_minutes": 25,
        "destination_zone_id": "main_stage",
        "eat_mode": "walk",
        "eat_minutes": 0,
        "return_walking_minutes": 4,
        "total_minutes": 20,
        "slack_minutes": 5
      },
      "routed_people_10min": 0,
      "load_level": "low",
      "allergens_unverified": true,
      "warnings": ["allergens_unverified", "eat_on_the_way"],
      "actions": [
        {"type": "view_on_map", "label": "View on Map", "vendor_id": "langos_mare_east"},
        {"type": "open_menu", "label": "Open Menu", "vendor_id": "langos_mare_east"}
      ]
    }
  ],
  "rejected": [
    {
      "vendor_id": "street_burger_west",
      "vendor_name": "Street Burger West",
      "reason": "no_item_for_dietary",
      "detail": {"dietary": ["vegan"]}
    },
    {
      "vendor_id": "mici_grill_east",
      "vendor_name": "Mici & Grill East",
      "reason": "no_item_for_dietary",
      "detail": {"dietary": ["vegan"]}
    },
    {
      "vendor_id": "pizza_felie_east",
      "vendor_name": "Pizza la Felie East",
      "reason": "over_budget",
      "detail": {"cheapest_total_bani": 6400, "over_by_bani": 400}
    }
  ],
  "skipped_surging": [],
  "near_misses": []
}
```

`rejected` lists only vendors that sell something in the requested category but failed a hard filter; reasons are `no_item_for_dietary`, `allergen_conflict`, `over_budget`, `misses_deadline`, `closed`, `filtered_no_offer`, `filtered_long_queue`. `skipped_surging` lists feasible vendors pushed out of rank 1 by the surge rule. `near_misses` is filled only when `results` is empty (§6.3 step 9).

### 5.5 `POST /api/v1/ai/chat`

Request:

```json
{
  "message": "Suntem 4, un vegan, avem 60 lei și 25 minute până la concert, unde mâncăm?",
  "mode": "copilot",
  "zone_id": "hydration_central",
  "demo_prompt_id": null,
  "language_hint": null,
  "wallet_access": true,
  "profile": {"dietary": [], "favorite_artist_ids": ["kronos_808", "sapte_valuri", "ecou_modular"]}
}
```

| Field | Rule |
|---|---|
| `message` | 1..500 chars. |
| `mode` | `copilot` \| `planner` \| `emergency`. `emergency` never calls the LLM. |
| `zone_id` | Current zone from the header pill. |
| `demo_prompt_id` | Id of a chip from `demo_prompts`, else `null`. A chip uses its pre-parsed intent and skips the LLM. |
| `language_hint` | `ro` \| `en` \| `null`. Only used when the message language cannot be detected. |
| `wallet_access` | When `true` and the message gives no budget, the remaining wallet balance becomes the budget and `budget_source` is `wallet`. |
| `profile` | Optional local Settings overrides; when absent the server uses the persona's seed values. |

The endpoint is stateless (no conversation history). Response `200` (also `shared/fixtures/ai_chat_demo.json`):

```json
{
  "is_demo": true,
  "request_id": "7c000000-0000-4000-8000-000000000003",
  "mode": "copilot",
  "language": "ro",
  "intent": "food_search",
  "transcript": null,
  "reply": "Mergeți la Veggie Lab East: 3 × Toast cu Halloumi și 1 × Bowl Hummus & Falafel, 46,40 lei cu oferta de −20%. Mâncarea e gata în 10 min, e timp de mâncat pe loc și de ajuns la Nibiru Arena cu 1 min în rezervă.",
  "constraints": {
    "zone_id": "hydration_central",
    "group_size": 4,
    "dietary_all": [],
    "special_diners": [{"dietary": ["vegan"], "count": 1}],
    "avoid_allergens": [],
    "budget_bani": 6000,
    "budget_source": "message",
    "meal_type": "meal",
    "deadline_minutes": 25,
    "destination_zone_id": "main_stage",
    "destination_reason": "performance:p_main_4"
  },
  "results": [
    {
      "type": "food_option",
      "rank": 1,
      "vendor_id": "veggie_lab_east",
      "vendor_name": "Veggie Lab East",
      "zone_id": "food_east",
      "zone_name": "Food Corner East",
      "picks": [
        {"menu_item_id": "vle_halloumi_toast", "name": "Toast cu Halloumi", "quantity": 3, "unit_price_bani": 1400, "unit_price_final_bani": 1120, "dietary_tags": ["vegetarian"], "allergens": ["gluten", "milk"]},
        {"menu_item_id": "vle_falafel_bowl", "name": "Bowl Hummus & Falafel", "quantity": 1, "unit_price_bani": 1600, "unit_price_final_bani": 1280, "dietary_tags": ["vegan", "vegetarian"], "allergens": ["sesame"]}
      ],
      "subtotal_bani": 5800,
      "discount_bani": 1160,
      "total_bani": 4640,
      "budget_bani": 6000,
      "budget_left_bani": 1360,
      "offer": {
        "id": "f0000000-0000-4000-8000-000000000001",
        "title": "-20% at Veggie Lab East",
        "discount_percent": 20,
        "ends_at": "2026-12-13T10:30:30Z"
      },
      "walking_minutes": 4,
      "path_zone_ids": ["hydration_central", "food_east"],
      "queue_minutes_now": 2,
      "queue_minutes_projected": 2,
      "queue_level": "short",
      "queue_source": "baseline",
      "prep_minutes": 4,
      "time_to_food_minutes": 10,
      "deadline": {
        "deadline_minutes": 25,
        "destination_zone_id": "main_stage",
        "eat_mode": "sit",
        "eat_minutes": 10,
        "return_walking_minutes": 4,
        "total_minutes": 24,
        "slack_minutes": 1
      },
      "routed_people_10min": 0,
      "load_level": "low",
      "allergens_unverified": false,
      "warnings": [],
      "actions": [
        {"type": "view_on_map", "label": "View on Map", "vendor_id": "veggie_lab_east"},
        {"type": "open_menu", "label": "Open Menu", "vendor_id": "veggie_lab_east"}
      ]
    },
    {
      "type": "food_option",
      "rank": 2,
      "vendor_id": "wrap_roll_west",
      "vendor_name": "Wrap & Roll West",
      "zone_id": "food_west",
      "zone_name": "Food Corner North",
      "picks": [
        {"menu_item_id": "wrw_falafel_wrap", "name": "Wrap Falafel", "quantity": 4, "unit_price_bani": 1400, "unit_price_final_bani": 1400, "dietary_tags": ["vegan", "vegetarian"], "allergens": ["gluten", "sesame"]}
      ],
      "subtotal_bani": 5600,
      "discount_bani": 0,
      "total_bani": 5600,
      "budget_bani": 6000,
      "budget_left_bani": 400,
      "offer": null,
      "walking_minutes": 2,
      "path_zone_ids": ["hydration_central", "food_west"],
      "queue_minutes_now": 3,
      "queue_minutes_projected": 3,
      "queue_level": "short",
      "queue_source": "baseline",
      "prep_minutes": 4,
      "time_to_food_minutes": 9,
      "deadline": {
        "deadline_minutes": 25,
        "destination_zone_id": "main_stage",
        "eat_mode": "sit",
        "eat_minutes": 10,
        "return_walking_minutes": 4,
        "total_minutes": 23,
        "slack_minutes": 2
      },
      "routed_people_10min": 0,
      "load_level": "low",
      "allergens_unverified": false,
      "warnings": [],
      "actions": [
        {"type": "view_on_map", "label": "View on Map", "vendor_id": "wrap_roll_west"},
        {"type": "open_menu", "label": "Open Menu", "vendor_id": "wrap_roll_west"}
      ]
    }
  ],
  "skipped_surging": [],
  "actions": [],
  "meta": {
    "llm_used": true,
    "llm_model_role": "primary",
    "intent_source": "llm",
    "fallback_reason": null,
    "latency_ms": 1840,
    "recommendation_recorded": true
  },
  "festival_now": "2027-07-09T22:21:30Z",
  "generated_at": "2026-12-13T10:01:30Z"
}
```

| Field | Rule |
|---|---|
| `intent` | One of the intents of §6.5. |
| `reply` | At most 3 sentences, rendered from templates (§6.8) in `language`. |
| `constraints` | What Python understood; `null` for non-food intents. Shown as small chips so the user can spot a misparse. |
| `results` | Typed cards (§6.6). At most 2 `food_option` cards. |
| `actions` | Response-level safe actions (§6.6); cards carry their own. |
| `meta.llm_model_role` | `primary` \| `fallback` \| `none`. Never a model ID. |
| `meta.intent_source` | `llm` \| `rules` \| `chip`. |
| `meta.fallback_reason` | `null` \| `llm_timeout` \| `llm_error` \| `llm_invalid_json` \| `stt_failed` \| `emergency_mode`. |
| `meta.recommendation_recorded` | `true` when a row was written for rank 1. |

LLM failure is never an HTTP error: the response is still `200` with deterministic content.

### 5.6 `POST /api/v1/ai/voice`

Request: `multipart/form-data` with header `X-Demo-Persona`.

| Part | Type | Rule |
|---|---|---|
| `audio` | file | `.m4a` (AAC). Max 2,000,000 bytes, max 15 s. Accepted part content types: `audio/mp4`, `audio/m4a`, `audio/x-m4a`, `audio/aac`. |
| `mode` | text | `copilot` or `planner` (the mic is hidden in Emergency mode). |
| `zone_id` | text | Current zone. |
| `wallet_access` | text | `true` or `false`. |
| `language_hint` | text | `ro`, `en` or empty. |

The backend sends the bytes inline to Gemini labelled with `GEMINI_AUDIO_MIME` and asks for the transcript and the intent in one call. Response `200` has exactly the chat shape with `transcript` filled (also `shared/fixtures/ai_voice_demo.json`) — the solo prompt spoken in the demo state:

```json
{
  "is_demo": true,
  "request_id": "7c000000-0000-4000-8000-000000000002",
  "mode": "copilot",
  "language": "ro",
  "intent": "food_search",
  "transcript": "Am 12 lei, ce pot mânca?",
  "reply": "Cu 12 lei: Toast cu Halloumi la Veggie Lab East, 11,20 lei cu oferta de −20%. Coada e de 2 min, iar mâncarea e gata în 10 min. Am sărit Street Burger West: are acum coadă de 25 min.",
  "constraints": {
    "zone_id": "hydration_central",
    "group_size": 1,
    "dietary_all": [],
    "special_diners": [],
    "avoid_allergens": [],
    "budget_bani": 1200,
    "budget_source": "message",
    "meal_type": "meal",
    "deadline_minutes": null,
    "destination_zone_id": null,
    "destination_reason": null
  },
  "results": [
    {
      "type": "food_option",
      "rank": 1,
      "vendor_id": "veggie_lab_east",
      "vendor_name": "Veggie Lab East",
      "zone_id": "food_east",
      "zone_name": "Food Corner East",
      "picks": [
        {"menu_item_id": "vle_halloumi_toast", "name": "Toast cu Halloumi", "quantity": 1, "unit_price_bani": 1400, "unit_price_final_bani": 1120, "dietary_tags": ["vegetarian"], "allergens": ["gluten", "milk"]}
      ],
      "subtotal_bani": 1400,
      "discount_bani": 280,
      "total_bani": 1120,
      "budget_bani": 1200,
      "budget_left_bani": 80,
      "offer": {
        "id": "f0000000-0000-4000-8000-000000000001",
        "title": "-20% at Veggie Lab East",
        "discount_percent": 20,
        "ends_at": "2026-12-13T10:30:30Z"
      },
      "walking_minutes": 4,
      "path_zone_ids": ["hydration_central", "food_east"],
      "queue_minutes_now": 2,
      "queue_minutes_projected": 2,
      "queue_level": "short",
      "queue_source": "baseline",
      "prep_minutes": 4,
      "time_to_food_minutes": 10,
      "deadline": null,
      "routed_people_10min": 0,
      "load_level": "low",
      "allergens_unverified": false,
      "warnings": [],
      "actions": [
        {"type": "view_on_map", "label": "View on Map", "vendor_id": "veggie_lab_east"},
        {"type": "open_menu", "label": "Open Menu", "vendor_id": "veggie_lab_east"}
      ]
    },
    {
      "type": "food_option",
      "rank": 2,
      "vendor_id": "langos_mare_east",
      "vendor_name": "Langoș de la Mare East",
      "zone_id": "food_east",
      "zone_name": "Food Corner East",
      "picks": [
        {"menu_item_id": "lme_langos_simplu", "name": "Langoș Simplu cu Usturoi", "quantity": 1, "unit_price_bani": 1000, "unit_price_final_bani": 1000, "dietary_tags": ["vegan", "vegetarian"], "allergens": null}
      ],
      "subtotal_bani": 1000,
      "discount_bani": 0,
      "total_bani": 1000,
      "budget_bani": 1200,
      "budget_left_bani": 200,
      "offer": null,
      "walking_minutes": 4,
      "path_zone_ids": ["hydration_central", "food_east"],
      "queue_minutes_now": 9,
      "queue_minutes_projected": 9,
      "queue_level": "moderate",
      "queue_source": "baseline",
      "prep_minutes": 3,
      "time_to_food_minutes": 16,
      "deadline": null,
      "routed_people_10min": 0,
      "load_level": "low",
      "allergens_unverified": true,
      "warnings": ["allergens_unverified"],
      "actions": [
        {"type": "view_on_map", "label": "View on Map", "vendor_id": "langos_mare_east"},
        {"type": "open_menu", "label": "Open Menu", "vendor_id": "langos_mare_east"}
      ]
    }
  ],
  "skipped_surging": [{"vendor_id": "street_burger_west", "vendor_name": "Street Burger West", "queue_minutes_projected": 25}],
  "actions": [],
  "meta": {
    "llm_used": true,
    "llm_model_role": "primary",
    "intent_source": "llm",
    "fallback_reason": null,
    "latency_ms": 2310,
    "recommendation_recorded": true
  },
  "festival_now": "2027-07-09T22:20:50Z",
  "generated_at": "2026-12-13T10:00:50Z"
}
```

If transcription fails on both models: `200` with `transcript: null`, `intent: "unknown"`, `results: []`, `reply` from template `fallback.stt_failed`, `meta.fallback_reason: "stt_failed"`. Invalid uploads return `400 audio_invalid`.

### 5.7 `POST /queues/report`, `POST /organizer/surge`, `POST /organizer/flash-offer`

**`POST /api/v1/queues/report`** (Persona). Request:

```json
{"vendor_id": "street_burger_west", "bucket": "20+"}
```

Response `201`:

```json
{
  "is_demo": true,
  "report_id": "9a000000-0000-4000-8000-000000000001",
  "accepted": true,
  "next_allowed_at": "2026-12-13T10:12:05Z",
  "queue": {"vendor_id": "street_burger_west", "estimated_minutes": 25, "level": "surge", "source": "crowd", "sample_size": 1, "confidence": "low", "updated_at": "2026-12-13T10:02:05Z"},
  "state_version": 6
}
```

Rules: `bucket` is one of `0-5`, `5-10`, `10-20`, `20+`, stored with `minutes` 3, 8, 15, 25. One report per persona per vendor per 10 minutes of real time, otherwise `429 rate_limited` with `retry_after_seconds`. Reports are stored even while an override is active (the override still wins).

**`POST /api/v1/organizer/surge`** (Organizer). Request to start a surge:

```json
{"vendor_id": "street_burger_west", "active": true, "queue_minutes": 25}
```

Response `200`:

```json
{
  "is_demo": true,
  "vendor_id": "street_burger_west",
  "active": true,
  "override_id": "d0000000-0000-4000-8000-000000000001",
  "queue": {"vendor_id": "street_burger_west", "estimated_minutes": 25, "level": "surge", "source": "organizer_override", "sample_size": 0, "confidence": "high", "updated_at": "2026-12-13T10:00:20Z"},
  "state_version": 3
}
```

Request to clear: `{"vendor_id": "street_burger_west", "active": false, "queue_minutes": null}` → same shape with `"active": false`, `"override_id": null` and the queue falling back to crowd or baseline. `queue_minutes` defaults to `25` when omitted; allowed `0..120`.

**`POST /api/v1/organizer/flash-offer`** (Organizer). Request to publish:

```json
{"vendor_id": "veggie_lab_east", "active": true, "discount_percent": 20, "duration_minutes": 30, "title": null}
```

Response `200`:

```json
{
  "is_demo": true,
  "active": true,
  "offer": {"id": "f0000000-0000-4000-8000-000000000001", "vendor_id": "veggie_lab_east", "title": "-20% at Veggie Lab East", "discount_percent": 20, "starts_at": "2026-12-13T10:00:30Z", "ends_at": "2026-12-13T10:30:30Z", "is_demo": true},
  "news_item_id": "e0000000-0000-4000-8000-000000000003",
  "state_version": 4
}
```

Request to deactivate: `{"vendor_id": "veggie_lab_east", "active": false, "discount_percent": null, "duration_minutes": null, "title": null}` → `"active": false`, `"offer": null`, `"news_item_id": null`. Rules: `discount_percent` `5..50` (default 20), `duration_minutes` `5..180` (default 30), `title` defaults to `-{percent}% at {vendor name}`. Publishing deactivates the vendor's previous offer and inserts a `flash_offer` news item titled `⚡ {title}` with body `Valid for the next {duration} minutes.`

### 5.8 Normalized error envelope

Every non-2xx response from every endpoint (also `shared/fixtures/error_envelope.json`):

```json
{
  "is_demo": true,
  "error": {
    "code": "rate_limited",
    "message": "You already reported this queue. Try again in 7 minutes.",
    "http_status": 429,
    "field": null,
    "retry_after_seconds": 412,
    "request_id": "7c000000-0000-4000-8000-000000000009"
  }
}
```

| `code` | HTTP | When |
|---|---|---|
| `invalid_persona` | 401 | Missing or unknown `X-Demo-Persona`. |
| `invalid_organizer_key` | 401 | Missing or wrong `X-Organizer-Key`. |
| `validation_error` | 422 | Body or query fails validation; `field` names the first offending field. |
| `not_found` | 404 | Unknown vendor, zone, plan or route id. |
| `rate_limited` | 429 | Queue report cooldown; `retry_after_seconds` is set. |
| `audio_invalid` | 400 | Voice clip too large, too long, empty or wrong type. |
| `upstream_unavailable` | 503 | Supabase unreachable. |
| `internal_error` | 500 | Anything else. |

`field` and `retry_after_seconds` are `null` when not applicable. `message` is English, safe to show in a toast. The mobile adapter raises its own client-side `offline_unavailable` for mutations attempted offline (never sent to the server).

### 5.9 Remaining endpoints (complete payloads)

**`GET /health`** → `200`

```json
{"is_demo": true, "status": "ok", "server_now": "2026-12-13T10:00:00Z", "clock_mode": "pinned", "festival_now": "2027-07-09T22:20:00Z", "pack_version": "litoral-demo-1", "db": "ok", "llm_configured": true, "voice_enabled": true, "state_version": 1}
```

**`GET /locations/route?from_zone_id=shuttle_hub&to_zone_id=main_stage`** → `200`

```json
{"is_demo": true, "from_zone_id": "shuttle_hub", "to_zone_id": "main_stage", "walking_minutes": 11, "path_zone_ids": ["shuttle_hub", "main_entrance", "food_west", "hydration_central", "main_stage"]}
```

**`GET /wallet`** → `200` (also `shared/fixtures/wallet_demo.json`; Andrei right after a reset, with the demo offer active)

```json
{
  "is_demo": true,
  "persona_id": "a1111111-1111-4111-8111-111111111111",
  "initial_budget_bani": 15000,
  "spent_bani": 4000,
  "remaining_bani": 11000,
  "by_category": {"food": 0, "drinks": 1500, "transport": 2500, "other": 0},
  "expenses": [
    {"id": "b7000000-0000-4000-8000-000000000002", "amount_bani": 1500, "category": "drinks", "label": "Bere Draft 400 ml", "vendor_id": "bar_trap", "created_at": "2026-12-13T09:20:00Z"},
    {"id": "b7000000-0000-4000-8000-000000000001", "amount_bani": 2500, "category": "transport", "label": "Shuttle S1", "vendor_id": null, "created_at": "2026-12-13T08:30:00Z"}
  ],
  "vouchers": [
    {"offer_id": "f0000000-0000-4000-8000-000000000001", "vendor_id": "veggie_lab_east", "vendor_name": "Veggie Lab East", "title": "-20% at Veggie Lab East", "discount_percent": 20, "ends_at": "2026-12-13T10:30:30Z", "is_simulated": true}
  ]
}
```

`expenses` is newest first. `vouchers` mirrors the active offers and is always badged `Simulated` in the UI.

**`POST /wallet/expenses`** request `{"amount_bani": 1120, "category": "food", "label": "Toast cu Halloumi", "vendor_id": "veggie_lab_east"}` → `201`

```json
{
  "is_demo": true,
  "expense": {"id": "b7000000-0000-4000-8000-000000000003", "amount_bani": 1120, "category": "food", "label": "Toast cu Halloumi", "vendor_id": "veggie_lab_east", "created_at": "2026-12-13T10:03:00Z"},
  "initial_budget_bani": 15000,
  "spent_bani": 5120,
  "remaining_bani": 9880
}
```

Rules: `amount_bani > 0`; `category` in `food`, `drinks`, `transport`, `other`; `label` 1..60 chars; `vendor_id` nullable. Overspending is allowed (`remaining_bani` may go negative and renders crimson).

**`POST /plans`** request: an object with `title` (string, 1..60 chars) and `items` (the `items` array of the `plan` card of §6.6, sent unchanged; each item has `kind`, `starts_at`, `ends_at`, `title`, `zone_id`, `ref_id`, `note`). Example with one item: `{"title": "Andrei's night", "items": [{"kind": "performance", "starts_at": "2027-07-09T22:45:00Z", "ends_at": "2027-07-10T00:00:00Z", "title": "KRONOS 808", "zone_id": "main_stage", "ref_id": "p_main_4", "note": null}]}` → `200`

```json
{"is_demo": true, "plan": {"id": "c9000000-0000-4000-8000-000000000001", "persona_id": "a1111111-1111-4111-8111-111111111111", "title": "Andrei's night", "items": [{"kind": "performance", "starts_at": "2027-07-09T22:45:00Z", "ends_at": "2027-07-10T00:00:00Z", "title": "KRONOS 808", "zone_id": "main_stage", "ref_id": "p_main_4", "note": null}], "created_at": "2026-12-13T10:04:00Z", "updated_at": "2026-12-13T10:04:00Z"}}
```

One plan per persona; saving again replaces it. **`GET /plans/current`** → the same `{"is_demo": true, "plan": {...}}`, or `{"is_demo": true, "plan": null}` when nothing is saved.

**`GET /news`** → `200` with two keys: `is_demo` (`true`) and `items`, an array of news objects with exactly the fields of the live-state `news` entries (`id`, `kind`, `title`, `body`, `vendor_id`, `created_at`, `is_demo`), newest first, at most 50. Right after a reset it equals the `news` array of §5.2.

**`POST /organizer/clock`** request `{"mode": "pinned", "pinned_festival_time": "2027-07-09T22:20:00Z"}` or `{"mode": "live", "pinned_festival_time": null}` → `200`

```json
{"is_demo": true, "clock": {"mode": "pinned", "festival_now": "2027-07-09T22:20:00Z", "server_now": "2026-12-13T10:00:00Z"}, "state_version": 2}
```

In `live` mode the festival clock is the real date, so before July 2027 the app honestly shows `Festival starts in N days` and empty now-playing strips. `pinned_festival_time` defaults to the demo pin when omitted in `pinned` mode.

**`POST /organizer/broadcast`** request `{"kind": "schedule_change", "title": "Nibiru Arena set moved +15 min", "body": "KRONOS 808 now starts at 02:00."}` → `201`

```json
{"is_demo": true, "news_item": {"id": "e0000000-0000-4000-8000-000000000004", "kind": "schedule_change", "title": "Nibiru Arena set moved +15 min", "body": "KRONOS 808 now starts at 02:00.", "vendor_id": null, "created_at": "2026-12-13T10:05:00Z", "is_demo": true}, "state_version": 7}
```

A broadcast is text only; it does not change `performances`. `kind` is `announcement`, `schedule_change` or `safety`; `title` 1..80 chars; `body` 0..240 chars.

**`POST /organizer/reset`** request `{}` → `200`

```json
{
  "is_demo": true,
  "reset_at": "2026-12-13T10:00:00Z",
  "deleted": {"queue_reports": 3, "organizer_overrides": 1, "flash_offers": 1, "ai_recommendation_events": 44, "wallet_expenses": 7, "plans": 1, "news_items": 2},
  "wallet_baseline_rows": 6,
  "clock": {"mode": "pinned", "festival_now": "2027-07-09T22:20:00Z", "server_now": "2026-12-13T10:00:00Z"},
  "state_version": 1
}
```

Reset does, in order: delete all rows of `queue_reports`, `organizer_overrides`, `flash_offers`, `ai_recommendation_events`, `wallet_expenses`, `plans`; delete `news_items` where `is_seed = false`; insert the six wallet baseline rows below; call `services.clock.set_clock('pinned', 2027-07-09T22:20:00Z)`; invalidate the live cache. Rate limits reset because they are derived from `queue_reports`. `supabase/seed/0003_reset_baseline.sql` performs the same steps.

| Persona | `label` | `category` | `amount_bani` | `vendor_id` | `created_at` |
|---|---|---|---|---|---|
| Andrei | Shuttle S1 | `transport` | 2500 | `NULL` | reset time − 90 min |
| Andrei | Bere Draft 400 ml | `drinks` | 1500 | `bar_trap` | reset time − 40 min |
| Ioana | Buddha Bowl Quinoa | `food` | 2200 | `veggie_lab_east` | reset time − 90 min |
| Ioana | Smoothie Mango | `drinks` | 1500 | `veggie_lab_east` | reset time − 40 min |
| Sam | Shuttle S2 | `transport` | 3000 | `NULL` | reset time − 90 min |
| Sam | Bowl Pui fără Gluten | `food` | 2100 | `wrap_roll_west` | reset time − 40 min |

**`POST /organizer/simulate-groups`** request `{"groups": 40}` → `200` (reference output when fired in the demo state of §8.5, measured on the pre-NIBIRU layout and to be re-measured once `simulate_groups` runs on the current walking matrix; exact counts shift by a few groups with the request minute)

```json
{
  "is_demo": true,
  "groups": 40,
  "people": 125,
  "distribution": [
    {"vendor_id": "pizza_felie_east", "groups": 13, "people": 43, "queue_minutes_projected": 11},
    {"vendor_id": "wrap_roll_west", "groups": 14, "people": 43, "queue_minutes_projected": 8},
    {"vendor_id": "veggie_lab_east", "groups": 11, "people": 29, "queue_minutes_projected": 7},
    {"vendor_id": "langos_mare_east", "groups": 2, "people": 10, "queue_minutes_projected": 11}
  ],
  "max_queue_minutes_projected": 11,
  "state_version": 5
}
```

### 5.10 Social feed, staff positions, emergency broadcast (contract change, 12 Dec 2026)

Tables (migration `supabase/migrations/0007_social_staff_emergency.sql`, additive): `social_posts`, `staff_positions`, `emergency_state` (one row, `id = 1`). Reads are defensive: before 0007 runs, `social` is empty, `staff` is `[]` and `emergency.active` is `false`.

**Social posts are curated, never scraped.** The organizer adds them in the panel (Social feed tab) from the official accounts and sites (NIBIRU: @nibiru.universe, nibiru.net; Beach, Please!: beach-please.ro), uploading an image or pasting the post's own share image. Starting set: `shared/data/social_seed.json`, loaded with `npm run seed:social` (idempotent on `url`).

```json
{"id": "uuid", "source": "instagram|tiktok|facebook|website|organizer", "account": "nibiru.net",
 "kind": "photo|video|artist_announcement|news", "caption": "…", "artist_name": "Becky G · Lucenzo",
 "url": "https://nibiru.net/event/galaxia-2027", "image_url": "https://…", "published_at": "2026-12-11T18:00:00Z",
 "is_pinned": false, "is_hidden": false}
```

`GET /news?include=social` → `{is_demo, items: NewsItem[], social: SocialPost[]}` (pinned first, then newest; hidden posts excluded). Without `include`, `social` is `null` and the payload is unchanged. `POST /organizer/social` body = the object above without `id`/`is_hidden` (`published_at` defaults to now). `PATCH` accepts `caption`, `artist_name`, `is_pinned`, `is_hidden`. `PUT /organizer/staff` upserts a list of `{id, kind, name, px, py, active}` (`id` = `[a-z0-9_]+`). `POST /organizer/emergency` `{active, title?, body?}` also writes a `safety` news item ("🚨 title" or "All clear"). `POST /organizer/reset` ends an active emergency; it does not touch social posts or staff.

---

## 6. Deterministic AI Tools, Solver, Ranker and Card Schemas

**Pipeline for `/ai/chat` and `/ai/voice`:** (1) resolve the intent — chip → pre-parsed intent; Emergency mode → rules parser; otherwise one LLM call with the rules parser as fallback; (2) Python resolves names to ids; (3) Python runs the tools; (4) Python renders `reply` from templates and builds cards; (5) for food intents, record one recommendation event for rank 1. The LLM never outputs ids, prices, times, sums or vendor choices.

### 6.1 Constants (defined once in `backend/app/core/config.py`; the phone receives the ones it needs via `bootstrap.constants`)

| Constant | Value | Meaning |
|---|---|---|
| `QUEUE_WINDOW_MINUTES` | `15` | Crowd reports older than this are ignored. |
| `QUEUE_REPORT_COOLDOWN_MINUTES` | `10` | Per persona per vendor. |
| `BUCKET_MINUTES` | `{'0-5': 3, '5-10': 8, '10-20': 15, '20+': 25}` | Bucket → minutes. |
| `QUEUE_SHORT_MAX` | `5` | Upper bound of `short`. |
| `QUEUE_MODERATE_MAX` | `14` | Upper bound of `moderate`. |
| `SURGE_THRESHOLD_MINUTES` | `15` | `surge` starts here. |
| `UNKNOWN_QUEUE_ASSUMED_MINUTES` | `8` | Used for ranking when the queue is unknown; card gets warning `queue_unknown`. |
| `ROUTED_WINDOW_MINUTES` | `10` | Window for routed load. |
| `ROUTED_CONVERSION_RATE` | `0.5` | Share of routed people expected to show up. |
| `NEAR_TIE_MINUTES` | `2` | Options this close to the best are equivalent. |
| `EAT_SIT_MINUTES` | `10` | Eating at the stand. |
| `EAT_WALK_MINUTES` | `0` | Eating on the way. |
| `MAX_AI_FOOD_CARDS` | `2` | Food cards per AI reply. |
| `DEADLINE_MATCH_WINDOW_MINUTES` | `5` | Tolerance when matching a deadline to a performance start. |
| `PLAN_ARRIVE_EARLY_MINUTES` | `5` | Planner arrives this early. |
| `PLAN_MIN_PARTIAL_MINUTES` | `30` | Minimum remaining set time to join a performance late. |
| `LLM_TOTAL_BUDGET_SECONDS` | `6.0` | Hard wall for all LLM work in one text request. |
| `VOICE_BUDGET_SECONDS` | `13.0` | Same wall for `/ai/voice` (Gemini audio is slower; the phone waits 15 s). |
| `LLM_HEDGE_DELAY_SECONDS` | `2.0` | When the fallback model is started in parallel. |
| `LIVE_CACHE_TTL_SECONDS` | `1.0` | `/live-state` cache. |
| `DEFAULT_SURGE_MINUTES` | `25` | Organizer surge default. |
| `DEFAULT_OFFER_PERCENT` / `DEFAULT_OFFER_DURATION_MINUTES` | `20` / `30` | Flash offer defaults. |
| `SIMULATION_GROUPS` | `40` | Demo simulation size. |
| `DEMO_PIN_FESTIVAL_TIME` | `2027-07-09T22:20:00Z` | Saturday 01:20 `Europe/Bucharest`. |
| `VOICE_MAX_BYTES` / `VOICE_MAX_SECONDS` | `2000000` / `15` | Upload limits. |

**Effective queue (Agent 3, `QueueReadService`):** per vendor, first match wins — (1) active organizer override → `source = organizer_override`, `confidence = high`; (2) crowd: take each reporter's most recent report within the last 15 real minutes, median of their `minutes` (even count: mean of the two middle values, rounded half up) → `source = crowd`, `sample_size` = number of reporters, `confidence` = `high` for ≥ 5, `medium` for 3–4, `low` for 1–2; (3) `baseline_queue_minutes` → `source = baseline`, `confidence = low`; (4) otherwise `estimated_minutes = null`, `source = unknown`, `confidence = none`.

### 6.2 Tool signatures (Agent 2, `backend/app/ai/tools.py`; all read-only)

```python
def find_food(constraints: FoodConstraints, persona_id: UUID, actor_key: str, now: datetime) -> FoodSearchResult: ...
def get_route(from_zone_id: str, to_zone_id: str) -> RouteResult: ...
def get_now_playing(festival_now: datetime) -> list[StageStatus]: ...
def get_artist_status(artist_id: str, from_zone_id: str, festival_now: datetime) -> PerformanceStatus: ...
def resolve_deadline(deadline_minutes: int | None, artist_id: str | None, favorite_artist_ids: list[str],
                     from_zone_id: str, festival_now: datetime) -> DeadlineTarget: ...
def get_next_departures(route_id: str | None, from_zone_id: str, festival_now: datetime, limit: int = 3) -> list[RouteDepartures]: ...
def find_nearest_poi(category: str, from_zone_id: str) -> PoiResult: ...
def get_queue_status(vendor_id: str, from_zone_id: str) -> QueueStatus: ...
def get_offers_near(from_zone_id: str) -> list[OfferStatus]: ...
def get_wallet_remaining(persona_id: UUID) -> WalletSummary: ...
def build_plan(persona_id: UUID, favorite_artist_ids: list[str], from_zone_id: str, festival_now: datetime,
               budget_bani: int | None, group_size: int, dietary: list[str]) -> PlanResult: ...
def get_safety_guidance(topic: str, from_zone_id: str) -> SafetyResult: ...
def resolve_entity(kind: Literal["artist", "zone", "vendor", "route"], query: str) -> str | None: ...
```

`FoodConstraints` fields: `zone_id`, `group_size`, `dietary_all: list[str]`, `special_diners: list[SpecialDiner(dietary, count)]`, `avoid_allergens: list[str]`, `budget_bani: int | None`, `meal_type`, `deadline_minutes: int | None`, `destination_zone_id: str | None`, `offers_only`, `short_queue_only`, `sort`, `limit`.

Rules: `resolve_entity` matches on lowercase, diacritic-stripped token overlap against names in the festival pack and returns `None` below a 0.6 overlap ratio (the reply then asks which one). `get_wallet_remaining` reads `personas` and `wallet_expenses` directly through `core/db.py` (a table read, not an import of Agent 3's module). Tools never write; the orchestrator alone calls `services.routed_load.record_recommendation`. Saving a plan and adding an expense happen only through the user tapping a button that calls Agent 3's endpoints.

### 6.3 Group budget + time feasibility algorithm (`solver.py`, mirrored by `foodFilter.ts`)

1. **Diners.** Build `group_size` dietary sets. If the request names any dietary need (`dietary_all` or `special_diners` non-empty): every diner gets `dietary_all`, and the first `count` diners of each `special_diners` entry also get that entry's tags. If the request names none: diner 1 gets the profile dietary (persona or `profile.dietary`), the others get the empty set. `group_size` missing → `1`.
2. **Budget.** `budget_bani` = stated amount in lei × 100, multiplied by `group_size` when the scope is `per_person`. If absent and `wallet_access` is true → remaining wallet balance. Otherwise no budget.
3. **Candidates.** Every open vendor having at least one available item in the categories of `meal_type`. Vendors with none are not candidates and are not reported.
4. **Price after offer.** With an active offer: `unit_price_final_bani = price_bani * (100 - discount_percent) // 100`, otherwise `unit_price_final_bani = price_bani`.
5. **Picks.** For each diner choose the available item in the allowed categories whose `dietary_tags` contain the diner's whole set, that passes the allergen rule (step 6), with the lowest `unit_price_final_bani`; ties → lowest `sort_order`. Any diner without an item → reject `no_item_for_dietary` (or `allergen_conflict`). Independent cheapest picks give the minimum possible total, so the budget check is exact. Identical picks are merged into one line with a `quantity`.
6. **Allergen rule.** When `avoid_allergens` is non-empty, an item is excluded if its `allergens` contain any of them **or are `null`**. Unverified is never treated as safe.
7. **Budget check.** `total_bani = Σ unit_price_final_bani`. `total_bani > budget_bani` → reject `over_budget` with `cheapest_total_bani` and `over_by_bani`.
8. **Time.** `walking_minutes` = Dijkstra(user zone → vendor zone). `queue_minutes_projected` from §6.4. `time_to_food_minutes = walking + projected queue + prep`. Without a deadline, `deadline` is `null` and the option is feasible. With a deadline: `return_walking_minutes` = Dijkstra(vendor zone → destination); if `time_to_food + 10 + return ≤ deadline` → `eat_mode = sit`; else if `time_to_food + 0 + return ≤ deadline` → `eat_mode = walk` plus warning `eat_on_the_way`; else reject `misses_deadline` with `minimum_total_minutes` and `late_by_minutes`. `slack_minutes = deadline − total_minutes`.
9. **Nothing fits.** Return `results: []` plus up to two `near_misses` (full `food_option` cards with an extra `near_miss` object): the cheapest option ignoring the budget (`{"relaxed": "budget", "over_by_bani": n}`) and the fastest ignoring the deadline (`{"relaxed": "deadline", "late_by_minutes": n}`). Dietary and allergen constraints are never relaxed. The reply uses `food.none.*`.
10. **Destination of a deadline.** Explicit zone or artist in the message wins. Otherwise, among performances starting within ±5 minutes of `festival_now + deadline_minutes`, pick a favorite if there is one, else the one closest in time; destination = its stage, `destination_reason = "performance:<id>"`. No match → destination = current zone, `destination_reason = "current_zone"`. An artist named without minutes → deadline = minutes until that performance starts.

### 6.4 Capacity-aware ranking — `[P0 — Stage Critical]`

```python
def rank_food_options(candidates: list[FoodCandidate], constraints: FoodConstraints,
                      persona_id: UUID | None, now: datetime, actor_key: str | None = None) -> RankedFood: ...
```

Pure function, no I/O. Each `FoodCandidate` arrives from the solver with `effective_queue_minutes`, `routed_people_10min`, `throughput_people_per_10min`, `walking_minutes`, `prep_minutes`, `total_bani`.

**Routed load input.** `routed_people_10min(vendor)` = Σ `group_size` over actors whose **most recent** recommendation event in the last 10 real minutes points at that vendor (a group is at one stand at a time, so repeated questions do not stack). When ranking for a request, the requester's own `actor_key` is excluded, so asking twice gives the same answer. `/live-state` shows the global, non-excluded values.

**Formula.**

```text
expected_arrivals        = routed_people_10min × ROUTED_CONVERSION_RATE            (0.5)
queue_minutes_projected  = effective_queue_minutes + ceil(expected_arrivals × 10 / throughput_people_per_10min)
time_to_food_minutes     = walking_minutes + queue_minutes_projected + prep_minutes
load_ratio               = routed_people_10min / throughput_people_per_10min       (compare as cross-multiplied integers)
```

**Order of operations.**

1. Hard filters first (§6.3 steps 3–8, using `queue_minutes_projected`). Spreading never overrides budget, dietary, allergen or deadline.
2. Split feasible options into `calm` (`projected < 15`) and `surging` (`projected ≥ 15`). The pool is `calm`; if `calm` is empty the pool is `surging` and every card in it gets warning `surging_only_option`.
3. Sort the pool. `fastest_total`: `(eat-mode rank [sit or no deadline = 0, walk = 1], time_to_food_minutes, total_bani, vendor_id)`. `lowest_price`: `(total_bani, time_to_food_minutes, vendor_id)`. `shortest_queue`: `(queue_minutes_projected, time_to_food_minutes, vendor_id)`.
4. Near-tie spreading (only for `fastest_total`): the tie set is every pool option with the same eat-mode rank as the first one and `time_to_food_minutes − best ≤ 2`. Keep those with the lowest `load_ratio`. If more than one remains, sort them by `vendor_id` and pick index `int(sha256(f"{persona_key}|{minute}").hexdigest(), 16) % n`, where `persona_key` is the persona UUID in lowercase (or `actor_key` when `persona_id` is `None`) and `minute` is `now` in UTC formatted `%Y-%m-%dT%H:%M`. The pick becomes rank 1.
5. The rest of the pool follows in sorted order. When the pool was `calm`, surging options are appended after it (they can be listed, never rank 1) and reported in `skipped_surging`.
6. Truncate to `limit`. The orchestrator records one event for rank 1 only.

**Three worked test cases (`backend/tests/test_core_ranker.py`; all from `hydration_central`, baseline queues, no offers unless stated).** Group = 4 diners, one vegan, budget 6000 bani.

| # | Scenario | Inputs | Expected |
|---|---|---|---|
| 1 | Normal spread | Deadline 25 min to `main_stage`. Routed: `veggie_lab_east` 40 people, others 0. | Veggie Lab: projected `2 + ceil(20×10/40) = 7`, time-to-food 15, walk-mode total 19. Wrap & Roll: projected 3, time-to-food 9, sit-mode total 23. Langoș: projected 9, time-to-food 16, walk-mode total 20. Order: `wrap_roll_west`, `veggie_lab_east`, `langos_mare_east`; Veggie Lab and Langoș carry `eat_on_the_way` (Wrap & Roll fits sit-mode); Veggie Lab `load_level = high`. (With zero load both Veggie Lab at 10 min and Wrap & Roll at 9 min fit sit-mode and near-tie; load drops Veggie Lab to walk-mode so Wrap & Roll wins outright.) Rejected: `street_burger_west` and `mici_grill_east` (`no_item_for_dietary`), `pizza_felie_east` (`over_budget`, 6400). |
| 2a | Near-tie, load decides | No deadline. Routed: `veggie_lab_east` 4, others 0. | Veggie Lab projected `2 + ceil(2×10/40) = 3`, time-to-food 11; Wrap & Roll time-to-food 9. Tie set = both; load ratios 4/40 vs 0/45 → rank 1 `wrap_roll_west` (5600 bani), rank 2 `veggie_lab_east` (5800), rank 3 `langos_mare_east` (4000, `allergens_unverified`). |
| 2b | Near-tie, hash decides | No deadline. No routed load. `now = 2026-12-12T12:00:30Z`. | Time-to-food 9 (Wrap & Roll) vs 10 (Veggie Lab): tie set = both, ratios equal. Sorted ids `[veggie_lab_east, wrap_roll_west]`. Persona `a1111111-1111-4111-8111-111111111111` → index 1 → `wrap_roll_west`. Persona `c3333333-3333-4333-8333-333333333333` → index 0 → `veggie_lab_east`. Two users, two equally good stands. |
| 3 | Only option is surging | Solo diner `[vegan, gluten_free]`, budget 2500, no deadline. Organizer override on `veggie_lab_east` = 18 min. | The only matching main is Buddha Bowl Quinoa (2200). Projected 18 ≥ 15, pool falls back to surging: rank 1 `veggie_lab_east`, time-to-food `4 + 18 + 4 = 26`, warnings `["surging_only_option"]`, `load_level = high`. |

Additional required tests: discount rounding (`1400 → 1120`, `1600 → 1280` at 20%); the four demo steps of §8.5 (at the fixture timestamps of §5.3–§5.6) return exactly the vendors listed there; own events are excluded; the simulation from a reset baseline sends no more than 35% of people to any one vendor and leaves every chosen vendor's projected queue below 15 (reference run measured on the pre-NIBIRU layout, to be re-measured once `simulate_groups` runs on the current walking matrix: `pizza_felie_east` 11 groups / 38 people (projected 10 min); `wrap_roll_west` 11 groups / 34 people (projected 7 min); `veggie_lab_east` 11 groups / 30 people (projected 6 min); `street_burger_west` 6 groups / 21 people (projected 8 min); `langos_mare_east` 1 groups / 2 people (projected 10 min)).

### 6.5 Intent object, LLM switching and the 6-second budget

**Intent JSON (the only thing the LLM produces; also `prompts/intent_schema.json`).** Example for the group prompt:

```json
{
  "language": "ro",
  "intent": "food_search",
  "transcript": null,
  "group_size": 4,
  "budget_lei": 60,
  "budget_scope": "total",
  "dietary_all": [],
  "special_diners": [{"dietary": ["vegan"], "count": 1}],
  "avoid_allergens": [],
  "meal_type": "meal",
  "deadline_minutes": 25,
  "destination_hint": "concert",
  "artist_query": null,
  "zone_query": null,
  "vendor_query": null,
  "poi_category": null,
  "transport_query": null,
  "safety_topic": null
}
```

| Field | Allowed values |
|---|---|
| `language` | `ro` \| `en` — language of the user's message; the reply uses it. |
| `intent` | `food_search` \| `queue_status` \| `route` \| `poi` \| `lineup_now` \| `lineup_artist` \| `transport` \| `offers` \| `plan_night` \| `wallet_status` \| `emergency` \| `smalltalk` \| `unknown` |
| `transcript` | Verbatim transcript for voice, `null` for text. |
| `group_size` | int or `null`. |
| `budget_lei` | Number exactly as the user said it, or `null`. Python converts to bani. |
| `budget_scope` | `total` \| `per_person` \| `null`. |
| `dietary_all`, `special_diners[].dietary` | Subset of `vegan`, `vegetarian`, `halal`, `gluten_free`. |
| `avoid_allergens` | Subset of the 14 allergen codes of §4.1. |
| `meal_type` | `meal` \| `snack` \| `drink` \| `any` \| `null`. |
| `deadline_minutes` | int or `null`. |
| `destination_hint` | `concert` \| `artist` \| `zone` \| `null`. |
| `artist_query`, `zone_query`, `vendor_query`, `transport_query` | Free text as heard, or `null`. Python resolves it to an id. |
| `poi_category` | `water` \| `toilets` \| `first_aid` \| `security` \| `shuttle_stop` \| `rideshare` \| `null`. |
| `safety_topic` | `medical` \| `general` \| `heat` \| `lost_person` \| `security` \| `null`. |

The solo chip's intent differs only in: `group_size: null`, `budget_lei: 12`, `special_diners: []`, `deadline_minutes: null`, `destination_hint: null`. `prompts/demo_prompts.json` stores, for each of the 9 chips, the fields shown in `bootstrap.demo_prompts` plus this pre-parsed `intent`.

**LLM call rules (`llm.py`, the only file importing `google-genai`).** One call per request, JSON-only output constrained by the schema above, lowest thinking setting, temperature 0, system prompt from `prompts/intent_system.md`. For voice the same call carries the audio bytes inline with MIME `GEMINI_AUDIO_MIME` and must fill `transcript`. Which SDK call surface is used is decided by the Hour-0 smoke test and recorded in `docs/DECISIONS.md`.

**Primary / fallback switching and timeout (`orchestrator.py`).**

| Time | Event | Action |
|---|---|---|
| 0.0 s | Request starts | Rules parser runs first (a few ms) and its result is kept. Call the primary model (`GEMINI_MODEL`). |
| any | Primary returns 404, 429 or 5xx, or invalid JSON | Start the fallback model (`GEMINI_MODEL_FALLBACK`) immediately. |
| 2.0 s | Primary still pending | Start the fallback in parallel (hedge). First valid intent wins; the other call is cancelled. |
| 6.0 s | Nothing valid | Cancel everything. Use the rules-parser intent; `meta.llm_used = false`, `llm_model_role = "none"`, `fallback_reason = "llm_timeout"` (or `llm_error` / `llm_invalid_json`). |
| voice only | Both models fail on audio | `fallback_reason = "stt_failed"`, reply `fallback.stt_failed`. |

A startup flag `voice_enabled` (from the smoke test, exposed in `/health` and `bootstrap.constants`) hides the mic when no model accepts the clip format.

**Rules parser (`intent_rules.py`, deterministic, also the Emergency-mode parser).** Normalize: lowercase, strip diacritics (`ă â → a`, `î → i`, `ș ş → s`, `ț ţ → t`). Then:

| Slot | Patterns (after normalization) |
|---|---|
| Language | `ro` if any of `lei, ce, unde, suntem, avem, mananc, mancam, cand, pana, coada, vreau, cat, ultimul` appears; else `en`. |
| Group size | `suntem N`, `N persoane`, `we are N`, `N of us`, `for N`, `group of N`; number words `doi/doua/two = 2`, `trei/three = 3`, `patru/four = 4`, `cinci/five = 5`, `sase/six = 6`. |
| Budget | `N lei`, `N ron`, `N de lei` (decimal comma or point allowed); `per_person` when followed by `de persoana`, `fiecare`, `each`, `per person`. |
| Dietary | `vegan/vegana/vegani`, `vegetarian/vegetariana/vegetarieni`, `halal`, `fara gluten/gluten free/gluten-free`. Preceded by `un/o/unul/una/one/1` or a number → `special_diners` with that count; with `toti/all` or when `group_size` is 1 or missing → `dietary_all`. |
| Deadline | `N min`, `N minute`, `N de minute`; `jumatate de ora` / `half an hour` = 30. `destination_hint = concert` when `concert, show, set, incepe, starts` appears. |
| POI | `apa, water` → `water`; `toaleta, wc, toilet, bathroom` → `toilets`. |
| Intent (first match in this order) | `emergency`: `urgenta, ajutor, prim ajutor, first aid, emergency, doctor, rau, dizzy, ametit, lesinat, ranit, hurt, pierdut, lost, unsafe, security, paza` · `plan_night`: `plan, planul, itinerar` · `food_search`: `manca, mancam, mananc, mancare, foame, eat, food, hungry` · `transport`: `shuttle, autobuz, bus, tren, gara, constanta, mamaia, costinesti, rideshare, taxi, uber, bolt` · `queue_status`: `coada, queue, line, wait` · `lineup_now`: `cine canta, who is playing, whos on` · `lineup_artist`: `cand canta, when does, what time` · `offers`: `oferta, oferte, reducere, discount, offer, deal` · `wallet_status`: `cat mai am, buget, budget, how much do i have` · `route` / `poi`: `unde e, unde este, cum ajung, where is, how do i get` · else `unknown`. |

### 6.6 Result cards (`results[]`) and safe actions

`food_option` is shown in full in §5.4–§5.6. Warning codes: `allergens_unverified`, `surging_only_option`, `eat_on_the_way`, `queue_unknown`, `offline_cached_queues` (set only by the phone's offline engine). One complete example of every other card type:

```json
[
  {"type": "route", "from_zone_id": "hydration_central", "to_zone_id": "main_stage", "to_name": "Nibiru Arena", "walking_minutes": 2, "path_zone_ids": ["hydration_central", "main_stage"], "actions": [{"type": "show_path", "label": "Show Walking Path", "from_zone_id": "hydration_central", "to_zone_id": "main_stage", "path_zone_ids": ["hydration_central", "main_stage"]}]},
  {"type": "now_playing", "stages": [
    {"stage_zone_id": "main_stage", "stage_name": "Nibiru Arena", "current": {"performance_id": "p_main_3", "artist_id": "vlad_ardeal", "artist_name": "Vlad Ardeal", "starts_at": "2027-07-09T21:45:00Z", "ends_at": "2027-07-09T22:30:00Z", "progress_percent": 78}, "next": {"performance_id": "p_main_4", "artist_id": "kronos_808", "artist_name": "KRONOS 808", "starts_at": "2027-07-09T22:45:00Z", "starts_in_minutes": 25}},
    {"stage_zone_id": "trap_stage", "stage_name": "Nibiru Central Stage", "current": {"performance_id": "p_trap_3", "artist_id": "mara_lux", "artist_name": "Mara Lux", "starts_at": "2027-07-09T22:00:00Z", "ends_at": "2027-07-09T22:50:00Z", "progress_percent": 40}, "next": {"performance_id": "p_trap_4", "artist_id": "sapte_valuri", "artist_name": "Șapte Valuri", "starts_at": "2027-07-09T23:00:00Z", "starts_in_minutes": 40}},
    {"stage_zone_id": "electronic_tent", "stage_name": "The Bus Music Spot", "current": {"performance_id": "p_elec_2", "artist_id": "dj_sirena", "artist_name": "DJ Sirena", "starts_at": "2027-07-09T21:15:00Z", "ends_at": "2027-07-09T23:00:00Z", "progress_percent": 62}, "next": {"performance_id": "p_elec_3", "artist_id": "ecou_modular", "artist_name": "Ecou Modular", "starts_at": "2027-07-09T23:00:00Z", "starts_in_minutes": 40}}
  ], "actions": []},
  {"type": "performance", "performance_id": "p_main_4", "artist_id": "kronos_808", "artist_name": "KRONOS 808", "stage_zone_id": "main_stage", "stage_name": "Nibiru Arena", "starts_at": "2027-07-09T22:45:00Z", "ends_at": "2027-07-10T00:00:00Z", "status": "upcoming", "starts_in_minutes": 25, "walking_minutes": 2, "is_favorite": true, "actions": [{"type": "view_on_map", "label": "View on Map", "zone_id": "main_stage"}]},
  {"type": "transport_departures", "route_id": "s1_constanta", "route_name": "Shuttle S1 → Constanța Gară", "kind": "shuttle", "destination": "Constanța Gară", "fare_bani": 2500, "provenance": "static_schedule", "pickup_zone_id": "shuttle_hub", "pickup_poi_id": "stop_shuttles", "walking_minutes": 9, "departures": [
    {"departure_id": "dep_s1_constanta_0130", "departs_at": "2027-07-09T22:30:00Z", "departs_in_minutes": 10, "is_last_of_night": false, "catchable": true},
    {"departure_id": "dep_s1_constanta_0200", "departs_at": "2027-07-09T23:00:00Z", "departs_in_minutes": 40, "is_last_of_night": false, "catchable": true},
    {"departure_id": "dep_s1_constanta_0230", "departs_at": "2027-07-09T23:30:00Z", "departs_in_minutes": 70, "is_last_of_night": false, "catchable": true}
  ], "actions": [{"type": "open_transport", "label": "View Next Departures", "route_id": "s1_constanta"}]},
  {"type": "offer", "offer_id": "f0000000-0000-4000-8000-000000000001", "vendor_id": "veggie_lab_east", "vendor_name": "Veggie Lab East", "title": "-20% at Veggie Lab East", "discount_percent": 20, "ends_at": "2026-12-13T10:30:30Z", "ends_in_minutes": 29, "queue_minutes_projected": 2, "walking_minutes": 4, "is_simulated": true, "actions": [{"type": "open_menu", "label": "Open Menu", "vendor_id": "veggie_lab_east"}, {"type": "view_on_map", "label": "View on Map", "vendor_id": "veggie_lab_east"}]},
  {"type": "queue_status", "vendor_id": "street_burger_west", "vendor_name": "Street Burger West", "estimated_minutes": 25, "level": "surge", "source": "organizer_override", "sample_size": 0, "confidence": "high", "updated_at": "2026-12-13T10:00:20Z", "queue_minutes_projected": 25, "load_level": "high", "walking_minutes": 2, "actions": [{"type": "report_queue", "label": "Report Queue", "vendor_id": "street_burger_west"}, {"type": "view_on_map", "label": "View on Map", "vendor_id": "street_burger_west"}]},
  {"type": "poi", "poi_id": "fa_north_tent", "name": "Medical Tent North-West", "category": "first_aid", "zone_id": "first_aid_north", "walking_minutes": 4, "path_zone_ids": ["hydration_central", "electronic_tent", "first_aid_north"], "actions": [{"type": "show_path", "label": "Show Walking Path", "from_zone_id": "hydration_central", "to_zone_id": "first_aid_north", "path_zone_ids": ["hydration_central", "electronic_tent", "first_aid_north"]}]},
  {"type": "safety", "guidance_id": "heat", "title": "Dizzy, overheated or faint", "body": "Move out of the crowd, sit down somewhere cooler and sip water. Ask for First Aid, and call 112 if the person does not respond normally.", "source": "general_guidance", "disclaimer": "General guidance, not medical advice. StageFlow does not contact emergency services for you.", "nearest_first_aid": {"poi_id": "fa_north_tent", "name": "Medical Tent North-West", "walking_minutes": 4, "path_zone_ids": ["hydration_central", "electronic_tent", "first_aid_north"]}, "actions": [{"type": "call_112", "label": "Call 112"}, {"type": "open_emergency", "label": "Emergency Guidance"}]},
  {"type": "news", "items": [
    {"id": "4b0c…", "source": "website", "kind": "artist_announcement", "title": "Becky G · Lucenzo", "text": "Galaxia Festival 2027, 15–18 July: …", "url": "https://nibiru.net/event/galaxia-2027", "image_url": "https://cdn.nibiru.net/media/nibiru/events/galaxia_web_24nov.jpg", "published_at": "2026-12-11T18:00:00Z"},
    {"id": "e0000000-0000-4000-8000-000000000002", "source": "organizer", "kind": "safety", "title": "Free water at 3 points", "text": "Refill at Central Plaza, Nibiru Arena and Nibiru Central Stage.", "url": null, "image_url": null, "published_at": "2026-12-12T08:00:01Z"}
  ], "actions": [{"type": "open_news", "label": "Open News"}]},
  {"type": "wallet_summary", "initial_budget_bani": 15000, "spent_bani": 4000, "remaining_bani": 11000, "actions": [{"type": "open_wallet", "label": "Open Wallet"}]},
  {"type": "notice", "tone": "info", "title": "Try one of these", "body": "Tap a suggestion below or type your question.", "actions": []},
  {"type": "plan", "title": "Andrei's night", "estimated_spend_bani": 1400, "items": [
    {"kind": "meal", "starts_at": "2027-07-09T22:20:00Z", "ends_at": "2027-07-09T22:30:00Z", "title": "Toast cu Halloumi at Veggie Lab East", "zone_id": "food_east", "ref_id": "veggie_lab_east", "note": "14 RON · eat on the way"},
    {"kind": "walk", "starts_at": "2027-07-09T22:30:00Z", "ends_at": "2027-07-09T22:34:00Z", "title": "Walk to Nibiru Arena", "zone_id": "main_stage", "ref_id": null, "note": "4 min"},
    {"kind": "performance", "starts_at": "2027-07-09T22:45:00Z", "ends_at": "2027-07-10T00:00:00Z", "title": "KRONOS 808", "zone_id": "main_stage", "ref_id": "p_main_4", "note": null},
    {"kind": "walk", "starts_at": "2027-07-10T00:00:00Z", "ends_at": "2027-07-10T00:04:00Z", "title": "Walk to The Bus Music Spot", "zone_id": "electronic_tent", "ref_id": null, "note": "4 min"},
    {"kind": "performance", "starts_at": "2027-07-10T00:04:00Z", "ends_at": "2027-07-10T01:00:00Z", "title": "Ecou Modular", "zone_id": "electronic_tent", "ref_id": "p_elec_3", "note": "Joining late · ends after the last shuttle (03:40)"},
    {"kind": "note", "starts_at": "2027-07-10T00:25:00Z", "ends_at": "2027-07-10T00:40:00Z", "title": "Last departures: Local 03:25 · S1 03:30 · S2 03:40", "zone_id": "shuttle_hub", "ref_id": null, "note": "Static schedule"}
  ], "skipped": [{"performance_id": "p_trap_4", "artist_name": "Șapte Valuri", "reason": "overlaps_higher_priority", "conflicts_with_performance_id": "p_main_4"}], "warnings": ["ends_after_last_shuttle"], "actions": [{"type": "save_plan", "label": "Save to My Plan"}]}
]
```

`performance.status` is `upcoming`, `live` or `finished`. `catchable` = `departs_in_minutes ≥ walking_minutes`. The plan example's meal vendor is illustrative (three stands tie within 2 minutes there, so the hash decides).

**Safe actions (whitelist; the phone ignores any other `type`).** Actions only navigate or open a local sheet. None of them changes server state by itself.

| `type` | Extra fields | Phone behaviour |
|---|---|---|
| `view_on_map` | exactly one of `vendor_id`, `poi_id`, `zone_id` | Open Map tab centred on the pin, open its sheet. |
| `open_menu` | `vendor_id` | Push `/food/[vendorId]`. |
| `show_path` | `from_zone_id`, `to_zone_id`, `path_zone_ids` | Open Map tab and draw the lime polyline. |
| `report_queue` | `vendor_id` | Open the Report Queue sheet (the user still taps a bucket). |
| `open_transport` | `route_id` | Push `/transport` scrolled to the route. |
| `save_plan` | none (the plan is the card it sits on) | On tap, `POST /plans` with the card's `title` and `items`. |
| `open_wallet` | none | Switch to the Wallet tab. |
| `open_emergency` | none | Open the Map tab in **emergency mode**: red exit routes from the user's zone, medics, police, fire crews and stewards (live positions from `/live-state.staff`), Call 112. |
| `open_news` | none | Push `/news` (organizer news + curated social feed). |
| `call_112` | none | Show a confirm sheet `Call 112?`; only on confirm open `tel:112`. Never auto-dial. |
| `set_mode` | `mode` | Switch the AI segmented control. |

### 6.7 Planner (`planner.py`, deterministic) — `[P1 — Cut at Hour 14 if behind]`

1. Candidates = performances of the favorite artists that have not ended, in favorite priority order.
2. Take them greedily by priority. A performance is added whole if, counting the walk between stages and arriving 5 minutes early, it does not overlap anything already chosen. If it overlaps, it may be joined late when at least 30 minutes of it remain after arrival; otherwise it goes to `skipped` with `overlaps_higher_priority`.
3. One meal stop: in the gap before the first chosen performance (or the largest later gap), call `find_food` with deadline = gap − 5 minutes, destination = the next stage, the group size and dietary from the request, and budget = stated budget or remaining wallet. Rank 1 becomes a `meal` item followed by a `walk` item. No gap fits → no meal and a `notice` card says so. Planner meals do not write recommendation events.
4. Append one `note` item with the last-of-night departures. If any chosen performance ends after the latest of them, add warning `ends_after_last_shuttle`.
5. Sort items by `starts_at`. `estimated_spend_bani` = the meal total.

### 6.8 Reply templates, allergen rules, emergency rules

**Composition.** `reply` = sentence 1 (`food.best.*`, with `food.offer_suffix` when an offer applied) + sentence 2 (`food.time.*`) + at most one note, first applicable of `food.note.surging_only`, `food.note.skipped_surge`, `food.note.allergens`. Other intents use one or two keys. Slots are filled by Python: money via `formatRon` rules of §2.4 (`46,40 lei` in RO, `46.40 RON` in EN), times as `HH:MM` in `Europe/Bucharest`, picks as `3 × Toast cu Halloumi și 1 × Bowl Hummus & Falafel` (RO joiner `și`, EN joiner `and`; quantity 1 shows the bare name).

| Key | Slots | English (`phrasing_en.json`) | Romanian (`phrasing_ro.json`) |
|---|---|---|---|
| `food.best.solo` | picks, vendor, total, offer_suffix | Fastest pick: {picks} at {vendor}, {total}{offer_suffix}. | Cel mai rapid: {picks} la {vendor}, {total}{offer_suffix}. |
| `food.best.solo_budget` | budget, picks, vendor, total, offer_suffix | With {budget}: {picks} at {vendor}, {total}{offer_suffix}. | Cu {budget}: {picks} la {vendor}, {total}{offer_suffix}. |
| `food.best.group` | vendor, picks, total, offer_suffix | Go to {vendor}: {picks}, {total}{offer_suffix}. | Mergeți la {vendor}: {picks}, {total}{offer_suffix}. |
| `food.offer_suffix` | percent | ` with the −{percent}% offer` | ` cu oferta de −{percent}%` |
| `food.time.no_deadline` | queue, ttf | The queue is {queue} min and your food is ready in {ttf} min. | Coada e de {queue} min, iar mâncarea e gata în {ttf} min. |
| `food.time.sit` | ttf, destination, slack | Food is ready in {ttf} min, with time to eat there and reach {destination} with {slack} min to spare. | Mâncarea e gata în {ttf} min, e timp de mâncat pe loc și de ajuns la {destination} cu {slack} min în rezervă. |
| `food.time.walk` | ttf, destination, slack | Food is ready in {ttf} min, but eat on the way: you reach {destination} with {slack} min to spare. | Mâncarea e gata în {ttf} min, dar se mănâncă pe drum: ajungeți la {destination} cu {slack} min în rezervă. |
| `food.note.surging_only` | queue | Heads up: it is surging ({queue} min), but it is the only option that fits. | Atenție: e aglomerat ({queue} min), dar e singura variantă care se potrivește. |
| `food.note.skipped_surge` | vendor, queue | I skipped {vendor}: its queue is {queue} min right now. | Am sărit {vendor}: are acum coadă de {queue} min. |
| `food.note.allergens` | none | Allergens are unverified there. Confirm at the stand. | Alergenii nu sunt verificați acolo. Confirmă la stand. |
| `food.none.budget` | budget, vendor, total | Nothing fits {budget}. The closest is {vendor} at {total}. | Nimic nu se încadrează în {budget}. Cel mai aproape: {vendor}, {total}. |
| `food.none.deadline` | deadline, vendor, total | Nothing fits {deadline} min. The fastest is {vendor}: {total} min in total. | Nimic nu se încadrează în {deadline} min. Cel mai rapid: {vendor}, {total} min în total. |
| `food.none.dietary` | dietary | No stand has a verified {dietary} option right now. | Niciun stand nu are acum o opțiune {dietary} verificată. |
| `queue.status` | vendor, queue, source_label | {vendor}: about {queue} min ({source_label}). | {vendor}: cam {queue} min ({source_label}). |
| `queue.source.crowd` | sample | from {sample} reports | din {sample} raportări |
| `queue.source.organizer_override` | none | organizer update | actualizare de la organizator |
| `queue.source.baseline` | none | typical estimate | estimare obișnuită |
| `queue.source.unknown` | none | no data yet | fără date deocamdată |
| `route.walk` | destination, minutes | {destination} is a {minutes} min walk. | {destination} e la {minutes} min de mers. |
| `poi.nearest` | name, minutes | Nearest: {name}, a {minutes} min walk. | Cel mai aproape: {name}, la {minutes} min de mers. |
| `lineup.now` | lines | Now playing: {lines}. | Acum cântă: {lines}. |
| `lineup.now_line` | artist, stage | {artist} at {stage} | {artist} la {stage} |
| `lineup.artist_next` | artist, stage, time, minutes, walk | {artist} plays {stage} at {time}, in {minutes} min. It is a {walk} min walk from you. | {artist} cântă la {stage} la {time}, peste {minutes} min. Ești la {walk} min de mers. |
| `lineup.artist_live` | artist, stage, time | {artist} is on at {stage} right now, until {time}. | {artist} cântă chiar acum la {stage}, până la {time}. |
| `lineup.artist_done` | artist | {artist} already played tonight. | {artist} a cântat deja în seara asta. |
| `transport.next` | route, times, fare, walk | {route}: next at {times}, {fare}. The stop is a {walk} min walk. | {route}: următoarele la {times}, {fare}. Stația e la {walk} min de mers. |
| `transport.last_warning` | time | The {time} one is the last of the night. | Cel de la {time} e ultimul din noapte. |
| `transport.rideshare` | walk | Rideshare pickup is at Gate B, a {walk} min walk. There is no timetable: order from your own app. | Preluarea pentru ridesharing e la Gate B, la {walk} min de mers. Nu există orar: comandă din aplicația ta. |
| `offers.active` | lines | Live offers: {lines}. | Oferte active: {lines}. |
| `offers.line` | percent, vendor, queue, walk | −{percent}% at {vendor} ({queue} min queue, {walk} min walk) | −{percent}% la {vendor} (coadă {queue} min, {walk} min de mers) |
| `offers.none` | none | No flash offers right now. | Nicio ofertă flash acum. |
| `plan.ready` | count, first | Your night is planned: {count} stops, starting with {first}. Tap Save to keep it. | Planul tău e gata: {count} opriri, începând cu {first}. Apasă Save ca să-l păstrezi. |
| `plan.conflict` | skipped, kept | {skipped} overlaps {kept}, so I kept the one you rank higher. | {skipped} se suprapune cu {kept}, așa că am păstrat artistul pe care îl preferi. |
| `wallet.status` | remaining, initial | You have {remaining} left of {initial}. | Mai ai {remaining} din {initial}. |
| `emergency.pinned` | name, minutes | For anything life-threatening call 112 now. Nearest First Aid: {name}, a {minutes} min walk. | Pentru orice urgență gravă sună acum la 112. Cel mai apropiat punct de prim ajutor: {name}, la {minutes} min de mers. |
| `fallback.unknown` | none | I did not catch that. Try one of the suggestions. | N-am înțeles. Încearcă una dintre sugestii. |
| `fallback.stt_failed` | none | I could not hear that over the music. Type it or tap a suggestion. | Nu te-am auzit din cauza muzicii. Scrie sau apasă o sugestie. |
| `smalltalk.hello` | none | Hi! Ask me about food, queues, set times or shuttles. | Salut! Întreabă-mă despre mâncare, cozi, program sau shuttle-uri. |

**Allergen safety rules (apply to backend, fixtures and phone).** (1) `allergens: null` is stored, returned and cached as `null`; no layer may turn it into `[]`. (2) Any card with a pick whose `allergens` is `null` sets `allergens_unverified: true`, carries warning `allergens_unverified`, and renders the amber badge `Allergens unverified — confirm at stand.` (3) `avoid_allergens` excludes unverified items (§6.3 step 6). (4) Dietary tags are shown only when present in data; the app never infers a tag. (5) The AI never states that something is allergen-free; with `allergens: []` the menu shows `No declared allergens`.

**Emergency rules.** The pinned Emergency card is built on the phone from the pack (nearest `first_aid` and `security` POIs by local Dijkstra, `Call 112` behind a confirm sheet) and needs no network. Emergency-mode chat uses only the rules parser and returns one `safety` card from `safety_guidance` (topic match, default `first_aid`) plus reply `emergency.pinned`. No diagnosis, no dosage advice, no claim that help was dispatched; the disclaimer string of the `safety` card is mandatory.

---

## 7. Offline Mode, `USE_MOCKS` Adapter and Sync Contract

### 7.1 `AsyncStorage` keys (`mobile/services/storage.ts`, the only file touching AsyncStorage)

| Key | Value | Written when |
|---|---|---|
| `sf:v1:pack` | Full `/bootstrap` response JSON | Every successful bootstrap. |
| `sf:v1:pack_saved_at` | ISO UTC string | Same. |
| `sf:v1:live` | Last `/live-state` response JSON | Every successful poll with a new `state_version`. |
| `sf:v1:live_saved_at` | ISO UTC string | Same. |
| `sf:v1:clock_offset_ms` | Integer as string | Every successful poll (§7.5). |
| `sf:v1:persona_id` | Persona UUID | Persona switch. |
| `sf:v1:zone_id` | Zone id | Zone change. |
| `sf:v1:offline_forced` | `true` or `false` | Header Offline toggle. |
| `sf:v1:settings` | `{"dietary": [], "favorite_artist_ids": [], "wallet_access": true}` | Settings change. |
| `sf:v1:wallet:<persona_id>` | Last `/wallet` response JSON | Every successful wallet fetch or expense. |
| `sf:v1:plan:<persona_id>` | Last plan JSON or `null` | Every successful plan fetch or save. |
| `sf:v1:news_last_seen_at` | ISO UTC string | Opening the News screen (drives the unread dot). |
| `sf:v1:report_cooldowns` | `{"<persona_id>:<vendor_id>": "<next_allowed_at ISO>"}` | Every accepted queue report. |

Launch order: read `sf:v1:pack` → if missing, load the bundled `mobile/mocks/bootstrap.json` as the seed pack (first launch on dead Wi-Fi still works) → render → fetch `/bootstrap` in the background and swap in. Bump the `v1` prefix on any breaking pack change.

### 7.2 `mobile/services/api.ts` — one adapter, three sources

Screens and stores import only from `api.ts`. Exported functions: `getBootstrap`, `getLiveState`, `searchFoodLocal`, `aiChat`, `aiVoice`, `reportQueue`, `getWallet`, `addExpense`, `savePlan`, `getCurrentPlan`, `getNews`, `getRouteLocal`.

Source resolution per call, in this order:

1. **Offline** (`offline_forced` is true or `network_down` is true): reads return cached or locally computed data; `aiChat` routes to the Offline Smart Finder; mutations (`reportQueue`, `addExpense`, `savePlan`, `aiVoice`) throw `offline_unavailable` and the UI shows the toast `You're offline — this needs a connection.` Nothing is queued.
2. **Mock** (`EXPO_PUBLIC_USE_MOCKS=true`, or the endpoint's entry in the `ENDPOINT_SOURCE` map is `mock`): return the matching file from `mobile/mocks/` after a 400 ms delay. Mutations return a success shape built from the request.
3. **Live**: `http.ts` request to `EXPO_PUBLIC_API_URL` with the persona header and the timeouts of §5.

`ENDPOINT_SOURCE` is a constant object in `api.ts` with one entry per endpoint key (`bootstrap`, `liveState`, `aiChat`, `aiVoice`, `queuesReport`, `wallet`, `walletExpenses`, `plans`, `news`), each `mock` or `live`. Flipping an endpoint to live is a one-word change in that map; `EXPO_PUBLIC_USE_MOCKS=true` overrides the whole map to mock. Target: every entry `live` and the env flag `false` by Hour 12. Dev aid: long-pressing the STAGEFLOW logo while in mock mode swaps `live_state.json` for `live_state_surge.json`, so surge and offer UI can be built before the backend exists; the same gesture is the last-resort stage fallback (§8.5).

Food Court Directory, Map routing, Now Playing, countdowns and Transport always compute locally from the pack plus the live store (identical online and offline, zero latency). The server solver is reached only through `aiChat` / `aiVoice`.

### 7.3 Local engines (`mobile/services/offline/`)

**`dijkstra.ts`** — same graph, same tie-break as §4.3 (fewer hops, then lexicographic `>`-joined path). Parity test: all 100 pairs equal `mocks/walking_matrix.json`, and the four reference paths of §4.3 match exactly. Output `{walking_minutes, path_zone_ids}`.

**`foodFilter.ts`** — two entry points over pack + live store.
- `filterDirectory(filters)` for the Food Court screen: budget preset = item `unit_price_final_bani ≤ preset` (1200, 2500 or 5000); dietary chips = item tags contain all selected; `Active Offers Only`; `Short Queue (<10m)` on `queue_minutes_projected`; sort `Fastest Total Time` = walking + projected queue + prep, `Lowest Price` = cheapest matching item, `Shortest Queue` = projected queue. Ties break by `vendor_id`.
- `solveGroup(constraints)` — the §6.3 steps 1–9 and the §6.4 sort, returning `food_option` cards of the same shape. Parity test: with the fixture state it reproduces `mocks/food_search_demo.json` `results` vendor order, totals and minutes.

**`smartFinder.ts`** (AI tab when offline) — a form instead of chat: group-size stepper (default = persona `default_group_size`), budget field, dietary chips, optional deadline minutes and destination. It calls `solveGroup` with these differences: routed load is treated as 0 for every vendor, no near-tie hash (plain sort), no recommendation event, every card carries warning `offline_cached_queues` and the line `Queue data from HH:MM — load balancing paused offline.` where `HH:MM` is `sf:v1:live_saved_at` in festival-local format. Planner mode offline shows the saved plan read-only; Emergency mode is unchanged.

### 7.4 Polling, freshness and offline detection

| Rule | Value |
|---|---|
| Poll interval | `EXPO_PUBLIC_LIVE_POLL_MS` (5000) while the app is in the foreground. |
| Extra fetches | On app foreground, on tab/screen focus, and immediately after any successful mutation from this phone. |
| Timeout | 3 s; only one request in flight (skip a tick if the previous one is pending). |
| `network_down` | Set after 2 consecutive failed polls; cleared by the first success. Polling continues while down. |
| Banner (forced) | `Offline Festival Mode — data from HH:MM`, amber, with a `Go live` button. |
| Banner (network) | `No connection — showing data from HH:MM`, amber. |
| Stale marker | When online but the last successful poll is older than 20 s, queue pills show a small `HH:MM` caption. |
| Organizer panel | Polls `/live-state` every `VITE_POLL_MS` (2000) and refetches right after each of its own actions. |

Worst-case propagation of an organizer action to a phone: 1 s cache (already invalidated by the action) + up to 5 s poll = about 5 s; typical 2–3 s.

### 7.5 Demo clock on the phone (`mobile/services/clock.ts`)

On every successful `/live-state` (and bootstrap): `clock_offset_ms = Date.parse(clock.festival_now) − Date.now()`. Festival time anywhere in the app = `Date.now() + clock_offset_ms`; this also cancels wrong phone clocks. The offset is persisted, so offline the festival clock keeps ticking from the last known offset. A clock change made by the organizer while a phone is offline reaches that phone on its next successful poll; until then the banner's `data from HH:MM` tells the truth. Now Playing, countdowns, transport lists and `departs_in_minutes` recompute every 15 s from this clock; all local display uses `Europe/Bucharest`.

---

## 8. 24-Hour Parallel Wave Plan, Startup and Demo Runbook

Hours are counted from the official start (`H0`). Team Lead = the human running the repo and the stage.

### 8.1 One-command local startup

| Purpose | Command (from repo root) |
|---|---|
| One-time setup | `npm run setup` — creates `backend/.venv`, installs `backend/requirements.txt`, runs `npm install` in `mobile/` and `organizer-web/`. |
| Backend + Organizer together | `npm run dev` — runs `dev:backend` and `dev:organizer` in parallel. |
| Backend only | `npm run dev:backend` — `uvicorn app.main:app --reload --port 8000` inside `backend/`. |
| Organizer only | `npm run dev:organizer` — Vite on port 5173. |
| Mobile | `npm run dev:mobile` — `npx expo start` inside `mobile/`; scan the QR with Expo Go. On Wi-Fi with client isolation use `npm run dev:mobile:tunnel` (`npx expo start --tunnel`). |
| Tests | `npm run test` — `pytest backend/tests -q`. |
| Gemini smoke | `npm run smoke:gemini` — `python backend/scripts/smoke_gemini.py`. |

These script names are the contract for the root `package.json` Agent 2 creates in Wave 0.

#### 8.1.1 Windows 11 development environment — live Android preview in VS Code

Keep the React Native code on the left and an interactive Android device on the right. Expo delivers saved changes through Fast Refresh. The optional [EmbeDroid extension](https://marketplace.visualstudio.com/items?itemName=UtpalBarman.embedroid) displays the emulator inside VS Code.

**One-time setup**

1. Install [Android Studio](https://developer.android.com/studio). In SDK Manager, install Android Emulator, Android SDK Platform-Tools and an Android system image. Follow the [Expo Android setup guide](https://docs.expo.dev/get-started/set-up-your-environment/?device=simulated&mode=expo-go&platform=android) to configure the SDK path on Windows.
2. Open **More Actions → Virtual Device Manager → Create Virtual Device**. Choose a Pixel, select the downloaded system image and finish creating the Android Virtual Device (AVD).
3. In VS Code, press `Ctrl+Shift+X` and install **EmbeDroid** for the embedded preview. Optional extensions include **Expo Tools** for debugging, **ESLint** for linting and **Prettier** for formatting.
4. Open the repository root and run `npm run setup` once as described in §8.1.

**Start a development session**

1. Click the Android icon in VS Code. Select the Pixel under **Available AVDs**, then click it under **Running Devices**. Drag the device tab to the right editor group. If the extension is unavailable, launch the same AVD from Android Studio's Device Manager and place its window beside VS Code.
2. For UI work with fixtures, set `EXPO_PUBLIC_USE_MOCKS=true` in `mobile/.env`. For live integration, configure the backend environment, set the flag to `false`, switch the relevant §7.2 endpoint entries to `live` and use `EXPO_PUBLIC_API_URL=http://10.0.2.2:8000` for the standard Android emulator. This address reaches the development PC's loopback interface.
3. For live integration, run `npm run dev` in a root terminal. This starts FastAPI with automatic reload and the organizer dashboard with Vite. Skip this step when all endpoints use fixtures.
4. In a separate root terminal run `npm run dev:mobile`. Once Expo starts, press `a` in that terminal to open the app on Android with Expo Go.
5. Open `mobile/app/(tabs)/live.tsx`, change a visible label and press `Ctrl+S`. Verify that the preview updates within a few seconds, then undo the change and save again. **File → Auto Save** is optional. If the preview stalls, check that Fast Refresh is enabled in the React Native developer menu and press `r` in the Expo terminal to reload.

**Physical device check.** Scan the Expo QR code with Expo Go on Android and iOS. For live requests, use a backend URL reachable from the phone, such as the deployed API URL from §2.10. The Expo tunnel carries the mobile bundle only. Test microphone recording, haptics and offline navigation on a physical phone before the demo.

### 8.2 Hour-0 smoke gates (all `[P0 — Stage Critical]`, results written to `docs/DECISIONS.md` before Wave 1 ends)

| Gate | Owner | Pass condition | If it fails |
|---|---|---|---|
| G1 Expo Go | Agent 1 | A blank SDK 58 app opens in store Expo Go on one iPhone and one Android phone over the venue network. | Use tunnel mode; if one platform fails, demo on the other. Do not downgrade the SDK. |
| G2 Recorder | Agent 1 | A 3-second `expo-audio` clip is recorded on both phones and the `.m4a` file is handed to Agent 2. | Voice becomes P1; mic hidden via `voice_enabled`. |
| G3 Gemini text | Agent 2 | `smoke_gemini.py` gets a valid intent JSON for both chips' texts from both model IDs; latency printed. | Swap the env IDs to whichever passes; if both fail, the demo runs on chips + rules parser. |
| G4 Gemini audio | Agent 2 | The clip from G2 is transcribed by at least one model with one of the MIME labels `audio/mp4`, `audio/m4a`, `audio/aac`; the winning model and label are recorded and set in env. | `voice_enabled = false`; voice is cut. |
| G5 Supabase | Agent 4 | Schema + seed applied; the row counts of §4.4 match. | Fix before anything else. |
| G6 Deploy | Agent 2 | `/api/v1/health` answers from the public HTTPS URL by H2 (skeleton deploy, not H6). | Switch host (Railway ↔ Render) immediately. |

### 8.3 Waves and merge checkpoints

**Wave 0 — H0 to H1: freeze and smoke**

| Owner | Task | Tag |
|---|---|---|
| Lead | Create repo, commit `MAP.md`, create Supabase + hosting projects, distribute env values. | `[P0 — Stage Critical]` |
| Agent 2 | Bootstrap commit on `main`: root scripts, backend skeleton, `contracts.py`, `config.py`, `auth.py`, `errors.py`, `main.py` with all routers, baseline stubs for Agent 3's five modules. Gates G3, G4, G6. | `[P0 — Stage Critical]` |
| Agent 4 | `0001_schema.sql`, `0002_seed_static.sql`, gate G5; `bootstrap.json` and `live_state.json` fixtures; `DECISIONS.md` D-01 (SDK 58), D-02 (template phrasing), D-03 (smoke results). | `[P0 — Stage Critical]` |
| Agent 1 | SDK 58 app scaffold, gates G1 and G2, `tokens.ts`, fonts, `sync-fixtures.mjs`. | `[P0 — Stage Critical]` |
| Agent 3 | Organizer Vite scaffold with the CSS variables; create branch after the bootstrap commit. | `[P0 — Stage Critical]` |

Checkpoint **C0 (H1)**: bootstrap commit and first fixtures are on `main`; every branch is created from it.

**Wave 1 — H1 to H6: vertical skeleton**

| Owner | Task | Tag |
|---|---|---|
| Agent 1 | `api.ts` adapter on mocks, storage keys, stores, clock. | `[P0 — Stage Critical]` |
| Agent 1 | Tab shell, persistent header, zone sheet, persona switcher in Settings. | `[P0 — Stage Critical]` |
| Agent 1 | Live screen: Now Playing strip, favorite countdown, offer banner, 2×2 grid. | `[P0 — Stage Critical]` |
| Agent 1 | Map v1: decorative layers, zones, walkways, pins from the pack, pan and zoom, `dijkstra.ts` with parity test. | `[P0 — Stage Critical]` |
| Agent 2 | Festival pack loader, clock service, live cache, real `/bootstrap` and `/live-state`. | `[P0 — Stage Critical]` |
| Agent 2 | Dijkstra, solver, ranker, routed-load service with the tests of §6.4; `/food/search` reproduces `food_search_demo.json`. | `[P0 — Stage Critical]` |
| Agent 2 | `/locations/route`. | `[P1 — Cut at Hour 14 if behind]` |
| Agent 3 | `QueueService` (override → crowd → baseline), `/queues/report` with cooldown. | `[P0 — Stage Critical]` |
| Agent 3 | `OfferService`, `/organizer/surge`, `/organizer/flash-offer`, `/organizer/clock`, `/organizer/reset`. | `[P0 — Stage Critical]` |
| Agent 3 | Organizer page v1: vendor rows with queue pill, surge toggle, offer button, reset. | `[P0 — Stage Critical]` |
| Agent 4 | Remaining fixtures (`live_state_surge`, `food_search_demo`, `ai_chat_demo`, `ai_voice_demo`, `wallet_demo`, `walking_matrix`, `error_envelope`). | `[P0 — Stage Critical]` |
| Agent 4 | `intent_system.md`, `intent_schema.json`, `demo_prompts.json` with pre-parsed intents, `phrasing_ro.json`, `phrasing_en.json`, `safety_guidance.json`, `0003_reset_baseline.sql`. | `[P0 — Stage Critical]` |

Checkpoints **C1 (H3)** and **C2 (H6)**. Milestone **M1 at H6**: the deployed backend serves real `/bootstrap` and `/live-state`; a surge sent with curl changes `/live-state`; the phone app runs on mocks on two real devices.

**Wave 2 — H6 to H12: the live loop and the AI**

| Owner | Task | Tag |
|---|---|---|
| Agent 1 | Flip `bootstrap` and `liveState` to live; polling, `network_down`, banners. | `[P0 — Stage Critical]` |
| Agent 1 | Food Court directory with filters and sorts, vendor menu with allergen badges, Report Queue sheet. | `[P0 — Stage Critical]` |
| Agent 1 | Map pin sheet, queue rings, offer badge, route polyline, current-zone beacon. | `[P0 — Stage Critical]` |
| Agent 1 | AI tab: segmented modes, chips, text input, reply + all card components, constraints chips. | `[P0 — Stage Critical]` |
| Agent 2 | Orchestrator: chip path, rules parser, LLM intent call with hedge and 6 s wall, entity resolution, tools, phrasing, `/ai/chat`. | `[P0 — Stage Critical]` |
| Agent 2 | Recommendation events and routed load visible in `/live-state`; `/ai/voice`. | `[P0 — Stage Critical]` |
| Agent 3 | `/wallet`, `/wallet/expenses`, `NewsService`, `/organizer/broadcast`. | `[P0 — Stage Critical]` |
| Agent 3 | Organizer: AI-routed load bar per vendor, clock control, broadcast form; deploy the panel. | `[P0 — Stage Critical]` |
| Agent 3 | `/plans`, `/plans/current`, `/news`. | `[P1 — Cut at Hour 14 if behind]` |
| Agent 4 | QA pass 1 against the deployed backend (curl checklist in `QA_CHECKLIST.md`); 20 RO/EN utterances through `/ai/chat`, prompt fixes; fixture drift check; `DEMO_RUNBOOK.md` draft. | `[P0 — Stage Critical]` |

Checkpoints **C3 (H9)** and **C4 (H12)**. Milestone **M2 at H12**: on a real phone against the deployed backend — ask, surge, offer, ask again — works end to end with chips.

**Wave 3 — H12 to H18: voice, offline, polish**

| Owner | Task | Tag |
|---|---|---|
| Agent 1 | `VoiceRecorder` per §2.9 wired to `/ai/voice`. | `[P0 — Stage Critical]` |
| Agent 1 | Offline toggle, forced-offline source, Offline Smart Finder, `foodFilter.ts` parity test. | `[P0 — Stage Critical]` |
| Agent 1 | Emergency screen and pinned card, Wallet tab (Budget), haptics. | `[P0 — Stage Critical]` |
| Agent 1 | Transport screen, News screen, Wallet `My Plan`, Settings editing. | `[P1 — Cut at Hour 14 if behind]` |
| Agent 2 | Emergency rules path, error-envelope audit, latency logging per stage, hardening of fallbacks. | `[P0 — Stage Critical]` |
| Agent 2 | Planner (`build_plan`, `plan` card), `simulate_groups`. | `[P1 — Cut at Hour 14 if behind]` |
| Agent 3 | Wallet vouchers, organizer projector polish (large type, 1-second readability). | `[P0 — Stage Critical]` |
| Agent 3 | `Simulate 40 groups asking` button with the distribution readout. | `[P1 — Cut at Hour 14 if behind]` |
| Agent 4 | Full QA matrix on two phones, offline checks, rehearsal 1 at H16, ranked bug list. | `[P0 — Stage Critical]` |

**Cut decision at H14** (Lead, 5 minutes): if M2 was late or any P0 above is not started, cut P1 work in this order — simulate button, Planner, `/news` screen, Settings editing, `My Plan`, Transport screen polish. Never cut: the bootstrap/live loop, solver + ranker, AI chips path, surge + offer + reset, the map with live pins, offline read mode, the Emergency card.

Checkpoints **C5 (H16)** and **C6 (H18) = feature freeze**.

**Wave 4 — H18 to H24: freeze and rehearse**

| Owner | Task | Tag |
|---|---|---|
| All | H18–H20: P0 bug fixes only, from Agent 4's ranked list. | `[P0 — Stage Critical]` |
| Lead | **C7 (H20) code freeze**: after this only the Lead merges, and only fixes for a failed rehearsal step. | `[P0 — Stage Critical]` |
| Agent 2 | H21: final backend deploy; verify `/health`; no deploys afterwards. | `[P0 — Stage Critical]` |
| Agent 4 + Lead | H20–H23: four timed rehearsals with the runbook; record a full screen-capture backup video after the first clean run. | `[P0 — Stage Critical]` |
| Agent 1 | Final Expo Go check on both demo phones; a third phone prepared in mock mode. | `[P0 — Stage Critical]` |
| Lead | H23: phones charged, Do Not Disturb on, brightness max, hotspot tested, Reset pressed. | `[P0 — Stage Critical]` |

### 8.4 Definition of done per checkpoint

A branch is merged only if its fence check prints nothing, its local smoke passes (§3.3), and the deployed `/health` is green ten minutes after the merge.

### 8.5 The 3-minute live stage demo runbook

**Setup (T − 10 min).** Laptop: Organizer panel open. Phone A: StageFlow in Expo Go, persona Andrei, zone Central Plaza, mirrored to the projector. Phone B: identical, spare. Both on the team hotspot, not venue Wi-Fi. Press **Reset Demo State**; confirm the clock reads Sat 01:20 and all queues are baseline. Backup video ready on the laptop.

| Time | Who | Action | What the audience sees |
|---|---|---|---|
| 0:00–0:20 | Speaker | "It's 01:20 on festival night. The network is choking, you have 12 lei and KRONOS 808 starts in 25 minutes." | Live tab: Now Playing strip, hero countdown `25 min` to KRONOS 808, 2 min walk. |
| 0:20–0:45 | Phone | AI tab → tap chip `Am 12 lei, ce pot mânca?` → tap `View on Map`. | Card: Street Burger West, Hot Dog Clasic, `12 RON`, queue `4m`, `2 min walk`, `11 min total`. Lime path on the map. |
| 0:45–1:15 | Organizer | Toggle **Surge** on Street Burger West (25 min). Then **Flash −20%** on Veggie Lab East. | Within about 5 s: the burger pin turns crimson `25m`; a ⚡ badge appears on Veggie Lab; Live tab banner shows the offer. |
| 1:15–1:45 | Phone | Hold the mic and say `Am 12 lei, ce pot mânca?` (if the transcript is wrong after 4 s, tap the chip). | Card: Veggie Lab East, Toast cu Halloumi, `11.20 RON` struck from `14 RON`, queue `2m`, `10 min total`; reply says it skipped Street Burger West. Second card: Langoș Simplu with the amber `Allergens unverified` badge. |
| 1:45–2:15 | Phone | Tap chip `Suntem 4, un vegan, avem 60 lei și 25 minute până la concert, unde mâncăm?` | Card: 3 × Toast cu Halloumi + 1 × Bowl Hummus & Falafel, `46.40 RON`, `10 min total`, at Nibiru Arena with 1 min to spare. This is a near-tie with Wrap & Roll West (4 × Wrap Falafel, `56 RON`, `9 min total`, 2 min to spare), so the minute of the tap decides which card is first (§6.4 step 4); both are correct. Speaker: "Every number here is computed in Python. The model only understood the sentence." |
| 2:15–2:35 | Organizer | Press **Simulate 40 groups asking**. | Load bars fill across Wrap & Roll West, Pizza la Felie East and Veggie Lab East; every stand stays below 15 min; Street Burger West (surging) gets none. Speaker: "We spread the crowd instead of moving the queue." |
| 2:35–2:50 | Phone | Flip the header **Offline** pill; open Map → path to First Aid; open Emergency. | Amber offline banner; path still draws; menu still opens; `Call 112` card is there. |
| 2:50–3:00 | Speaker | "StageFlow. Own the night. Skip the chaos." | Live tab. |

If the simulate button was cut at H14, replace 2:15–2:35 with pointing at the AI-routed load bar next to Veggie Lab East after the two requests.

**Failure ladder (decide in under 5 seconds, keep talking).**

| Symptom | Move |
|---|---|
| Voice transcript wrong or slow | Tap the chip. Chips never call the LLM. |
| AI reply takes more than 3 s | Keep narrating; the 6 s wall guarantees a deterministic answer. |
| Phone shows `No connection` | Switch to Phone B on the hotspot. |
| Organizer action not visible after 8 s | Pull to refresh on the phone (forces a poll); if still nothing, press the action again. |
| Backend down | Third phone in mock mode: long-press the logo to load the surge fixture, continue with chips. |
| Everything down | Play the backup video and narrate over it. |

---

## 9. Agent Boot Prompts (paste one per agent, unchanged)

### 9.1 Agent 1 — Codex (GPT-6.3 Astra) — Mobile & Design System

```text
You are Agent 1 on STAGEFLOW (HACKSTAGE 2026). Before writing anything, read MAP.md at the repo root completely. It is a frozen contract: if your code and MAP.md disagree, MAP.md wins. Do not edit MAP.md.

Your fence: you may create and edit files only under mobile/. Never touch backend/, organizer-web/, supabase/, shared/, docs/ or root files. Work on branch feat/mobile, created from main after the Wave 0 bootstrap commit. Before every merge run the feat/mobile fence check from MAP.md section 3.3 (it must print nothing), plus npx tsc --noEmit and npx expo-doctor.

Stack locks (section 2.8): Expo SDK 58 in store Expo Go, TypeScript strict, Expo Router, Zustand, React Native StyleSheet only, react-native-svg, react-native-reanimated, react-native-gesture-handler, expo-audio, expo-haptics, expo-font, AsyncStorage. Install Expo packages only with npx expo install. No expo-av, no NativeWind, no extra native modules.

Rules you must not break:
- Design tokens, typography, thresholds and card anatomy exactly as section 2. Every dynamic number uses tabular numerals. No purple or blue gradients, no white cards.
- Render zones, vendors and POIs from bootstrap data on the 0..1000 grid of section 4.2. Never hardcode a coordinate except the decorative layers listed there.
- All network and storage access goes through services/api.ts and services/storage.ts as specified in section 7. Screens never call fetch or AsyncStorage directly.
- services/offline/dijkstra.ts and foodFilter.ts must pass the parity tests of section 7.3 against mocks/walking_matrix.json and mocks/food_search_demo.json.
- allergens null is never converted to an empty array; show the amber badge.
- expo-audio is imported only in components/voice/VoiceRecorder.tsx and follows the 10 rules of section 2.9 exactly.
- mobile/mocks is generated by scripts/sync-fixtures.mjs from shared/fixtures. Never hand-edit it.
- types/api.ts mirrors sections 5 and 6.6 field for field.

Start now with Wave 0 and Wave 1 from section 8.3 for Agent 1: scaffold the SDK 58 app, pass gates G1 and G2 from section 8.2 and report the result, then build the api.ts adapter on mocks, the tab shell with the persistent header, the Live screen and Map v1 with local Dijkstra. Commit small, push often, and say exactly which task of section 8.3 each commit completes. If something in MAP.md is impossible or ambiguous, stop and ask; do not invent a contract.
```

### 9.2 Agent 2 — Claude Code (Opus 5.5) — Backend Core, Graph & AI Orchestrator

```text
You are Agent 2 on STAGEFLOW (HACKSTAGE 2026). Before writing anything, read MAP.md at the repo root completely. It is a frozen contract: if your code and MAP.md disagree, MAP.md wins. Do not edit MAP.md.

Your fence (section 3.2): backend/app/main.py, backend/app/core/**, backend/app/modules/{live,lineup,locations,food,transport}/**, backend/app/ai/** except backend/app/ai/prompts/**, backend/scripts/**, backend/tests/test_core_*.py, backend/requirements.txt, backend/Procfile, backend/.env.example. In Wave 0 only, you also create the root package.json (script names from section 8.1), .gitignore, and baseline stubs for Agent 3's five modules. After that bootstrap commit you never edit Agent 3's modules, and you never touch mobile/, organizer-web/, supabase/, shared/, docs/ or ai/prompts/.

Wave 0 is yours first and is the only direct commit to main: backend skeleton, core/contracts.py exactly as section 3.4, config.py with every constant of section 6.1, auth.py, errors.py (envelope of section 5.8), main.py registering all ten module routers and the AI router and assigning contracts.services once, and stub services for Agent 3 that satisfy the protocols by returning baseline data. Then create branch feat/backend-core and work only there. Run gates G3, G4 and G6 from section 8.2 immediately and report the results for docs/DECISIONS.md.

Rules you must not break:
- Python 3.12, FastAPI, Pydantic v2, supabase-py with the service-role key, google-genai. Uvicorn runs with exactly one worker. Each module has router.py, schemas.py, service.py.
- Model IDs appear only in .env, .env.example and core/config.py. Responses expose llm_model_role, never a model ID. ai/llm.py is the only importer of google-genai.
- The LLM produces only the intent object of section 6.5. Every id, price, sum, time, feasibility decision and vendor choice is computed in Python. Reply text comes from the template files in ai/prompts using the keys of section 6.8.
- Implement the solver (6.3) and rank_food_options (6.4) as pure functions and make the worked test cases of section 6.4 pass before building anything on top.
- Two clocks: festival clock for lineup and transport, real UTC for every rolling window.
- Hedged primary/fallback and the 6-second wall exactly as the table in section 6.5. AI endpoints return 200 with deterministic content when the LLM fails.
- /bootstrap, /live-state, /food/search, /ai/chat and /ai/voice responses match section 5 and the fixtures in shared/fixtures field for field.
- Cross-module access only through contracts.services. Handlers using supabase-py are plain def; the two AI handlers are async and use run_in_threadpool.

After Wave 0, continue with your Wave 1 tasks in section 8.3. Before every merge run the feat/backend-core fence check and pytest backend/tests -q. If something in MAP.md is impossible or ambiguous, stop and ask; do not invent a contract.
```

### 9.3 Agent 3 — Codex (GPT-6.3 Astra) — Community Backend & Organizer Web

```text
You are Agent 3 on STAGEFLOW (HACKSTAGE 2026). Before writing anything, read MAP.md at the repo root completely. It is a frozen contract: if your code and MAP.md disagree, MAP.md wins. Do not edit MAP.md.

Your fence (section 3.2): backend/app/modules/{queues,wallet,news,plans,organizer}/**, backend/tests/test_community_*.py and organizer-web/**. You never edit backend/app/main.py, backend/app/core/**, backend/app/ai/**, backend/requirements.txt, mobile/, supabase/, shared/ or docs/. If you need a dependency or a change to contracts.py, ask Agent 2 in team chat. Work on branch feat/organizer, created from main after Agent 2's Wave 0 bootstrap commit, which already contains stub files for your five modules: replace their bodies, keep their class names and import paths (section 3.4 seam rules).

Backend rules:
- Implement QueueReadService (QueueService), OfferReadService (OfferService) and NewsReadService (NewsService) from core/contracts.py. Effective queue priority and confidence exactly as section 6.1.
- Endpoints 8 to 19 of section 5.1 with the payloads of sections 5.7 and 5.9. Auth dependencies are imported from app.core.auth. Errors use the envelope of section 5.8 via app.core.errors.
- Every mutation that changes what /live-state returns ends with contracts.services.live_cache.invalidate().
- The clock endpoint calls contracts.services.clock.set_clock; the simulate endpoint calls contracts.services.routed_load.simulate_groups. You never write demo_clock or ai_recommendation_events yourself, except deleting events in reset.
- Reset performs exactly the steps listed in section 5.9, including the six wallet baseline rows.
- Rolling windows and cooldowns use real server UTC. Money is integer bani.

Organizer web rules: one page, React + Vite + Tailwind + TypeScript, CSS variables of section 2.2, same fonts and number rules as mobile, readable from the back of a room. One row per vendor: name, queue pill, AI-routed load bar, Surge toggle, Flash offer button. Global controls: clock pin/live, broadcast form, Reset Demo State, and (P1) Simulate 40 groups asking. Poll /live-state every VITE_POLL_MS and refetch after each action. All requests send X-Organizer-Key.

Start with your Wave 0 and Wave 1 tasks in section 8.3. Before every merge run the feat/organizer fence check, pytest backend/tests -q and npm run build in organizer-web. If something in MAP.md is impossible or ambiguous, stop and ask; do not invent a contract.
```

### 9.4 Agent 4 — Gemini Pro (Gemini 4 Neon / Carbon) — Data, Fixtures, Prompts, QA & Demo Ops

```text
You are Agent 4 on STAGEFLOW (HACKSTAGE 2026). Before writing anything, read MAP.md at the repo root completely. It is a frozen contract: if your files and MAP.md disagree, MAP.md wins. Do not edit MAP.md.

Your fence (section 3.2): supabase/**, shared/fixtures/**, backend/app/ai/prompts/**, docs/** and README.md. You never touch any other path. Work on branch feat/data, created from main after the Wave 0 bootstrap commit.

Data rules:
- supabase/migrations/0001_schema.sql is the DDL of section 4.1 verbatim.
- supabase/seed/0002_seed_static.sql contains every row of section 4.4: the SQL shown there plus inserts for every table row listed (POIs, artists, performances, favorites, all 39 menu items, routes, all 36 departures, seed news). Departure times are local Europe/Bucharest minus 3 hours, stored as UTC. Row counts must equal the QA line at the end of section 4.4.
- Coordinates, ids, prices, dietary tags, throughput values and persona UUIDs are frozen. Unknown allergens are SQL NULL and JSON null, never an empty array. Every vegan item is also tagged vegetarian.
- supabase/seed/0003_reset_baseline.sql reproduces the reset steps of section 5.9.

Fixture rules: every file listed under shared/fixtures in section 3.1, valid JSON, matching section 5 field for field. bootstrap.json, live_state_surge.json, food_search_demo.json, ai_chat_demo.json and ai_voice_demo.json are exactly the JSON printed in sections 5.2 to 5.6. live_state.json is the live object embedded in bootstrap. walking_matrix.json is the table of section 4.3. Nothing abbreviated, no placeholders.

Prompt rules (backend/app/ai/prompts): intent_system.md instructs the model to output only the intent object of section 6.5, in JSON, never ids or computed numbers, copying budget numbers exactly as spoken, for Romanian or English input; intent_schema.json is that schema; demo_prompts.json holds the 9 chips of bootstrap.demo_prompts each with a pre-parsed intent; phrasing_ro.json and phrasing_en.json contain exactly the keys and texts of the table in section 6.8; safety_guidance.json is bootstrap.safety_guidance. No model IDs anywhere in your files.

Docs and QA: docs/DECISIONS.md (D-01 Expo SDK 58, D-02 template phrasing with a single LLM intent call, D-03 smoke gate results from section 8.2), docs/QA_CHECKLIST.md (per-checkpoint curl and device checks, the four demo steps of section 8.5 with their expected cards), docs/DEMO_RUNBOOK.md (section 8.5 plus rehearsal notes). You own QA passes, rehearsals and the ranked bug list in Waves 2 to 4.

Start with Wave 0: schema, seed, gate G5, then bootstrap.json and live_state.json by H1 so Agent 1 is unblocked. Before every merge run the feat/data fence check and validate every fixture as JSON. If something in MAP.md is impossible or ambiguous, stop and ask; do not invent a contract.
```

---

**End of MAP.md.** Contract changes only through §3.3 rule 6.

