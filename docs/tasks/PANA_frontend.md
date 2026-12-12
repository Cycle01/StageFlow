# Pana — Frontend (Mobile app)

**MAP.md role:** Agent 1 — Mobile & Design System · **Branch:** `feat/mobile`
**Read first:** `MAP.md` §2 (design system, stack, voice rules), §3.1 (mobile tree), §5 (API), §6.6 (cards), §7 (offline/adapter), §8.1.1 (Android emulator preview in VS Code), §8.3, boot prompt §9.1. Overview: [ARCHITECTURE.md §2.1](../ARCHITECTURE.md#21-mobile-app-pana--mobile).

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
3. When Darius pushes the Wave 0 bootstrap commit, `git fetch && git rebase origin/main`. You won't conflict because you only touch `mobile/`.

## Depends on

| What | From | When | Until then |
|---|---|---|---|
| `shared/fixtures/bootstrap.json`, `live_state.json` | David | ~H1 | Build shell, tokens, fonts, components |
| `food_search_demo.json`, `ai_chat_demo.json`, `ai_voice_demo.json`, `walking_matrix.json`, `live_state_surge.json`, `wallet_demo.json`, `error_envelope.json` | David | H1–H6 | Shapes are printed in MAP §5.2–§5.9 |
| Deployed backend URL (`EXPO_PUBLIC_API_URL`) | Darius | H2 (health), H6 (real data) | `EXPO_PUBLIC_USE_MOCKS=true`, or a local backend at `http://10.0.2.2:8000` from the emulator (§8.1.1) |

## Wave 0 — H0–H1 `[P0]`

- [ ] Set up the Android emulator preview beside VS Code per §8.1.1 (Android Studio + Pixel AVD, optional EmbeDroid extension); press `a` in the Expo terminal to open the app.
- [ ] Create the app with `npx create-expo-app@latest`; confirm `expo` major is **58** in `package.json`.
- [ ] **Gate G1:** blank app opens in store Expo Go on one iPhone and one Android over the venue network (tunnel mode if needed; never downgrade SDK).
- [ ] **Gate G2:** record a 3-second `expo-audio` clip on both phones; send the `.m4a` to Darius (for his G4 audio test).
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
