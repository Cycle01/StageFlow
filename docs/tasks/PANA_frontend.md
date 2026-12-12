# Pana — Frontend (Mobile app)

## 🌙 Night box, 12 Dec 2026 (map rework done, uncommitted)

Done (see `docs/MAP_UPDATE_2026-12-12.md`): walkway routes 2D + 3D, official 2D map offline, full-screen landscape, emergency mode, NIBIRU places layer, readable 3D labels.

- [ ] Commit the map work on `feat/mobile` after Bogdan reviews it (use `git diff -w`: line endings were normalised).
- [ ] Run on a real iPhone + Android in Expo Go: landscape rotation, WebView 3D labels and route, emergency mode.
- [x] Bundle three.js into `webviewHtml.ts` (no CDN) so 3D works offline on phones (`npm run build:three-webview`).
- [x] Wallet: by-category shows all 4 categories in fixed order **with zeros**; expenses show the **vendor name**.
- [x] My Plan timeline in the Wallet (Darius added `currentPlan` / `savePlan` and "Save to My Plan").
- [x] `components/voice/VoiceRecorder.tsx` (Darius). [ ] Still send the G4 clip.
- [x] Night Poster layout in our colours: Line-up page, generated artist art, wallet graphs, departure board, ticker, motion.
- [ ] Social feed (Instagram/TikTok) once Bogdan has an endpoint; real artist photos once David clears rights.
- [ ] Run everything on a real phone.


**MAP.md role:** Agent 1 — Mobile & Design System · **Branch:** `feat/mobile`
**Read first:** `MAP.md` §2 (design system, stack, voice rules), §3.1 (mobile tree), §5 (API), §6.6 (cards), §7 (offline/adapter), §8.1.1 (Android emulator preview in VS Code), §8.3, boot prompt §9.1. Overview: [ARCHITECTURE.md §2.1](../ARCHITECTURE.md#21-mobile-app-pana--mobile).

## 🆕 Evening update — 12 Dec 2026 (read first)

1. **Real venue (NIBIRU, Costinești).** `MAP.md` §4 changed: zone/POI **names**, all **coordinates**, the 16 **edges**, walking minutes, the matrix, the reference paths and every demo number. **Ids did not change.** For example `hydration_central` is now "Central Plaza" and `main_stage` "Nibiru Arena"; the full list is in `NEED.md`.
   - Your 4 page specs in `docs/frontend/` are **updated** to the new names and numbers. Re-read their Acceptance sections.
   - **Re-copy the fixtures** into `mobile/mocks/` (`scripts/sync-fixtures.mjs`); they changed today. Your Dijkstra parity test must pass against the new `walking_matrix.json`.
   - **Map drawing:** the old rectangle fence, beach strip and straight walkways are gone. Draw the layers of `MAP.md` §4.2: sea polygon, beach polygons, camping polygon, venue outline (closed polyline), real walkways (polylines), railway. Coordinates are in the §4.2 JSON block and `map3d/data/mapmd_spec.json`. Same 0..1000 grid.
   - Optional 3D skin: `map3d/beach_map_lite.glb` (see `MAP_TAB.md` §11). Keep 2D as the default.
2. **Live backend now:** set `EXPO_PUBLIC_API_URL=https://stageflow-production-82afcae4.up.railway.app` and switch `bootstrap`, `liveState`, `queuesReport`, `wallet`, `walletExpenses`, `plans`, `news` to `live`. `aiChat` / `aiVoice` stay on mocks until Bogdan says the AI is merged.
   - **Temporary difference:** the live DB still has the **old** names/coordinates until David re-seeds (today/tomorrow). Everything else (queues, offers, wallet, ids) already matches. Don't "fix" the app for the old names.
3. **Send Bogdan a 3–5 s `.m4a` clip** recorded on the phone (gate G4, voice).
4. Branch: `feat/mobile` from the latest `main`; `git fetch && git rebase origin/main` before each push; tell Bogdan to merge.

## ⚠️ Update — 12 Dec 2026: page specs + backend status

**Darius was offline.** Bogdan built the whole backend core and now owns the deploy. Darius works only on the AI (see [DARIUS_backend_core.md](DARIUS_backend_core.md)). For you this means:

- **Backend URL (live):** `EXPO_PUBLIC_API_URL=https://stageflow-production-82afcae4.up.railway.app`. Before that you used mocks (`EXPO_PUBLIC_USE_MOCKS=true`) or his local backend: `npm run dev:backend` on the same machine, reached from the Android emulator at `http://10.0.2.2:8000` (§8.1.1).
- **Ready now, tested on the real database:** `bootstrap`, `liveState`, `queuesReport`, `wallet`, `walletExpenses`, `plans`, `news`, plus `GET /locations/route` (parity check for your Dijkstra). Flip these to `live` as soon as you have a URL.
- **Still on mocks:** `aiChat`, `aiVoice` (they answer `503 upstream_unavailable` until Darius's AI lands). `GET /food/search` is also 503; you don't call it (the Food Court is computed on the phone).
- **Fixtures exist now** in `shared/fixtures/` (copied byte-for-byte from MAP.md): `bootstrap.json`, `live_state.json`, `live_state_surge.json`, `food_search_demo.json`, `ai_chat_demo.json`, `ai_voice_demo.json`, `wallet_demo.json`, `error_envelope.json`, and `walking_matrix.json` (`{zone_ids, minutes[from][to], reference_paths}`) for your Dijkstra parity test. Copy them into `mobile/mocks/` with `scripts/sync-fixtures.mjs` (§3), never hand-edit the copies.
- **Real `/bootstrap` = `bootstrap.json`.** The static part is identical field for field (after David's NIBIRU re-seed), so a screen that works on the mock works on live data.

### Page specs — one per tab (build mockups from these, then plug in real data)

| Tab | Spec | Also covers |
|---|---|---|
| Live | [docs/frontend/LIVE_TAB.md](../frontend/LIVE_TAB.md) | News screen, Transport screen |
| Map | [docs/frontend/MAP_TAB.md](../frontend/MAP_TAB.md) | Food Court Directory, Vendor Menu, PinSheet, ZoneSheet, ReportQueueSheet, Dijkstra |
| AI | [docs/frontend/AI_TAB.md](../frontend/AI_TAB.md) | every result card, action dispatcher, VoiceRecorder, Smart Finder, Emergency screen |
| Wallet | [docs/frontend/WALLET_TAB.md](../frontend/WALLET_TAB.md) | AddExpenseSheet, My Plan, Settings |

Each spec lists, per block: the exact data fields, where they come from (pack, live store, endpoint, or local computation), refresh rules, empty, offline and error states, a TypeScript view model, the mock fixture, and acceptance values at the demo pin. The specs say nothing about fonts or colours: **keep the visual design of your current mockup** and apply only the spacing and sizes from `MAP.md` §2.3 that the specs repeat.

## How every page is built

The same five rules apply to all four tabs, so that a page built on mocks switches to real data without touching the screen code.

1. **Screens → selectors → stores → `api.ts`.** A screen calls one hook, e.g. `useLiveTabVM()`, which runs a **pure selector** in `mobile/selectors/<tab>.ts` over `(pack, live, session, festivalNow)` and returns a view model. Screens never read raw API JSON, never call `fetch` or AsyncStorage (§7.2).
2. **Three data sources, one switch.** `services/api.ts` resolves each call as **Offline → Mock → Live** (§7.2). `ENDPOINT_SOURCE = { bootstrap, liveState, aiChat, aiVoice, queuesReport, wallet, walletExpenses, plans, news }`, each `'mock' | 'live'`. Flipping an endpoint is a one-word change. `EXPO_PUBLIC_USE_MOCKS=true` forces all to mock.
3. **Local first.** Now Playing, countdowns, Transport, the Food Court directory and map routing are always computed on the phone from the pack + live store + festival clock (identical online and offline). Only the AI uses the server solver.
4. **Two clocks.** Festival time = `Date.now() + clock_offset_ms` (from `live.clock.festival_now`, §7.5) for lineup, countdowns and transport. Real time (`Date.now()`) for offer/voucher expiry and report cooldowns. Display in `Europe/Bucharest`.
5. **Unit-test the selectors** against the mock fixtures at the demo pin (each spec's §"Acceptance" lists the expected values).

### Shared shell (all tabs)

| Element | Size / spacing (§2.3) | Data and behaviour |
|---|---|---|
| **Header** (`components/ui/Header.tsx`) | height `52` + safe-area top, horizontal padding `16` | Logo (long-press in mock mode swaps `live_state.json` ↔ `live_state_surge.json`) · **zone pill** = `pack.zones[session.zone_id].name` → opens ZoneSheet (emoji allowed in this pill) · **Offline pill** toggles `sf:v1:offline_forced` (haptic `impactAsync(Heavy)`) · settings button → `/settings` (persona switcher). Header shows the current persona. |
| **Tab bar** | height `64` + safe-area bottom. Centre AI button: circle `56`, raised `12` | Live · Map · AI (centre) · Wallet |
| **Offline banner** (`components/ui/OfflineBanner.tsx`) | full width under the header, padding `12` / `16` | forced: `Offline Festival Mode — data from HH:MM` + `Go live` · network: `No connection — showing data from HH:MM` (§7.4) |
| **Toasts** (`components/ui/Toast.tsx`) | bottom, above the tab bar | `error.message` from the envelope (§5.8) · offline mutation: `You're offline — this needs a connection.` · voice failure: `Voice unavailable — type or tap a prompt.` |
| **Polling** | — | `/live-state` every 5 s in the foreground, one request in flight, 3 s timeout, `network_down` after 2 failures, extra fetch on focus, foreground and after every mutation (§7.4) |
| **Spacing defaults** | screen padding `16` · card padding `16` · gap between cards `12` · touch target ≥ `48 × 48` · radius badges `8`, cards/inputs `12`, sheets/hero `20`, pills `999` · space scale `4, 8, 12, 16, 20, 24, 32, 40` | |
| **Card anatomy** (§2.6, structure only) | row 1 title + key number · row 2 pills in fixed order · row 3 detail list · row 4 warnings · row 5 max 2 actions, `48` high | used by every card, row and sheet |

### Order of work from now

1. Shell + data layer on mocks (if not done): `types/api.ts`, `api.ts` with `ENDPOINT_SOURCE`, stores, `clock.ts`, `storage.ts`, header, tab bar, banner.
2. **Live tab** and **Map tab** fully on mocks (P0 for the demo opening and the surge moment).
3. **AI tab** cards on the §6.6 examples + chips path on `ai_chat_demo.json` / `ai_voice_demo.json`.
4. **Wallet tab** Budget → flip `wallet`, `walletExpenses` to live first (backend ready).
5. Offline Smart Finder, Emergency screen, VoiceRecorder, then P1 screens (News, Transport, My Plan, Settings editing).

## Your fence

- ✅ You may edit: `mobile/**` only.
- ❌ Never edit: `backend/**`, `organizer-web/**`, `supabase/**`, `shared/**`, `docs/**`, root files.
- Fence check before every merge (must print nothing):
  ```bash
  git diff --name-only origin/main...HEAD | grep -v '^mobile/'
  ```
- Local smoke: `npx tsc --noEmit` and `npx expo-doctor` in `mobile/`.

## Already started? Get onto the repo

`main` now has `MAP.md` and these docs. If you've been building locally:

1. Make sure everything lives under `mobile/`.
2. `git clone` the repo, `git checkout -b feat/mobile`, move your work into `mobile/`, commit, push.
3. When the Wave 0 bootstrap commit lands on `main` (now made by Bogdan), `git fetch && git rebase origin/main`. You won't conflict because you only touch `mobile/`.

## Depends on

| What | From | When | Until then |
|---|---|---|---|
| `shared/fixtures/bootstrap.json`, `live_state.json` | David | ~H1 | Build shell, tokens, fonts, components |
| `food_search_demo.json`, `ai_chat_demo.json`, `ai_voice_demo.json`, `walking_matrix.json`, `live_state_surge.json`, `wallet_demo.json`, `error_envelope.json` | David | H1–H6 | Shapes are printed in MAP §5.2–§5.9 |
| Deployed backend URL (`EXPO_PUBLIC_API_URL`) | **Bogdan** (took over from Darius) | as soon as the bootstrap is deployed | `EXPO_PUBLIC_USE_MOCKS=true`, or a local backend at `http://10.0.2.2:8000` from the emulator (§8.1.1) |
| `/ai/chat`, `/ai/voice` live | Darius (via Bogdan's handover) | later | stay on `ai_chat_demo.json` / `ai_voice_demo.json` mocks |

## Wave 0 — H0–H1 `[P0]`

- [ ] Set up the Android emulator preview beside VS Code per §8.1.1 (Android Studio + Pixel AVD, optional EmbeDroid extension); press `a` in the Expo terminal to open the app.
- [ ] Create the app with `npx create-expo-app@latest`; confirm `expo` major is **58** in `package.json`.
- [ ] **Gate G1:** blank app opens in store Expo Go on one iPhone and one Android over the venue network (tunnel mode if needed; never downgrade SDK).
- [ ] **Gate G2:** record a 3-second `expo-audio` clip on both phones; send the `.m4a` to Bogdan (for the G4 audio test).
- [ ] `theme/tokens.ts` — colors, spacing, radius, typography exactly as §2.2–§2.4.
- [ ] Fonts via `expo-font` with `@expo-google-fonts/barlow-condensed` and `@expo-google-fonts/inter`.
- [ ] `scripts/sync-fixtures.mjs` — copies `../shared/fixtures/*.json` into `mobile/mocks/`.
- [ ] `mobile/.env.example` exactly as §2.10.
- [ ] Report G1/G2 results in team chat (David records them in `docs/DECISIONS.md`).

## Wave 1 — H1–H6 `[P0]`

- [ ] `types/api.ts` — TypeScript mirror of §5 and §6.6, field for field.
- [ ] `services/http.ts` (timeouts, `X-Demo-Persona`, error envelope), `services/storage.ts` (keys of §7.1), `services/clock.ts` (§7.5).
- [ ] `services/api.ts` adapter on mocks with the `ENDPOINT_SOURCE` map (§7.2); long-press the logo in mock mode to swap in `live_state_surge.json`.
- [ ] Zustand stores: `session`, `festival`, `live`, `wallet`.
- [ ] Launch order: saved pack → bundled `mocks/bootstrap.json` → render → background `/bootstrap`.
- [ ] Tab shell (Live, Map, AI centre button, Wallet), persistent header, zone sheet, persona switcher in Settings.
- [ ] Live screen: Now Playing strip, favourite countdown, offer banner, 2×2 grid.
- [ ] Map v1: decorative layers, zones, walkways, pins from the pack on the 0..1000 grid (§4.2), pan + zoom.
- [ ] `services/offline/dijkstra.ts` + parity test: all 100 pairs equal `mocks/walking_matrix.json`, the 4 reference paths of §4.3 match.

**M1 (H6):** app runs on mocks on two real devices.

## Wave 2 — H6–H12 `[P0]`

- [ ] Flip `bootstrap` and `liveState` to `live`; polling every 5 s, one request in flight, `network_down` after 2 failures, banners (§7.4).
- [ ] Food Court directory with filters and sorts (`foodFilter.filterDirectory`), vendor menu with allergen badges (`null` → amber "unverified"), Report Queue sheet.
- [ ] Map pin sheet, queue rings, offer badge, route polyline, current-zone beacon.
- [ ] AI tab: Copilot / Planner / Emergency segmented control, 3 chips per mode, text input, reply text + every card component of §6.6, constraint chips.
- [ ] Flip `aiChat`, `queuesReport`, `wallet`, `walletExpenses` to live as backends land. Target: everything live, `EXPO_PUBLIC_USE_MOCKS=false` by H12.

**M2 (H12):** ask → organizer surge + offer → ask again, end to end on a real phone with chips.

## Wave 3 — H12–H18

- [ ] `[P0]` `components/voice/VoiceRecorder.tsx` per the 10 rules of §2.9, wired to `/ai/voice`.
- [ ] `[P0]` Header Offline toggle, forced-offline source, `foodFilter.solveGroup` + parity test vs `food_search_demo.json`, Offline Smart Finder (§7.3).
- [ ] `[P0]` Emergency screen and pinned card, Wallet tab (Budget), haptics (§2.7).
- [ ] `[P1]` Transport screen, News screen, Wallet "My Plan", Settings editing.

## Wave 4 — H18–H24

- [ ] P0 bug fixes from David's ranked list only.
- [ ] Final Expo Go check on both demo phones (the emulator is for development only; mic, haptics and offline must be verified on physical phones, §8.1.1); a third phone prepared in mock mode as the stage fallback.

## Must-not-break rules

- Every dynamic number uses Inter with tabular numerals. No purple/blue gradients, no white cards, no glassmorphism.
- Never hardcode a coordinate except the decorative map layers listed in §4.2.
- Screens never call `fetch` or `AsyncStorage` directly — only via `api.ts` / `storage.ts`.
- `expo-audio` is imported only in `VoiceRecorder.tsx`. No `expo-av`, no NativeWind, no NetInfo.
- `mobile/mocks/` is generated by `sync-fixtures.mjs` — never hand-edit it. Run the sync after every pull.
