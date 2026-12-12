# Map update: walkway routes, official 2D map, full screen, emergency mode (12 Dec 2026, night)

> **Not committed.** Everything below is in Pana's working copy only. Review, then commit on `feat/mobile`.
> Scope: **the map only.** The rest of the app UI (theme, tabs, Live, Wallet, AI) is unchanged. Two small exceptions, both map entry points: one button on `app/emergency.tsx` and one in the AI emergency card (`app/(tabs)/ai.tsx`), both "Show exits & help on the map".

## 1. What changed for the user

| Before | Now |
|---|---|
| Route drawn as a straight/curved line between **zone centres**, cutting through stalls, lawns and fences ("very off") | Route follows the **real walkways** of the official NIBIRU 2026 map (A* over a walkway grid extracted from the official image). Same line in 2D and 3D. |
| 2D map = hand-drawn decorative layers | 2D map = the **official NIBIRU 2026 map image**, bundled (works offline), with our live layer on top |
| Glowing "holographic" shop cards in 3D, hard to read | Plain opaque labels: queue minutes in a colour block + stand name, constant size at every zoom (one shared design for web and phones: `map3d/labelTextures.ts`) |
| Pink glowing route tube | Blue route with white edge, direction arrows/orbs, destination pin; green in emergency mode |
| No full screen | **Full-screen map**, rotates to **landscape** on phones (`expo-screen-orientation`), back to portrait on close; fills the browser on web |
| No emergency map | **Emergency mode** (⚠ button on the Map tab, Emergency screen, AI emergency card): map dims, green route to the nearest exit, second exit dashed, EXIT signs, medics / police / fire crews / stewards / help desks with distances, Call 112, Nearest medic |
| Only pack vendors on the map | Toggle **"NIBIRU places"**: 126 official stalls, bars, partners and facilities from nibiru.net, tappable and routable |

Walking **minutes** still come from the zone graph (MAP.md §4.3, same numbers as backend and AI; the Dijkstra parity test still passes). The drawn line adds **metres** along the walkway ("179 m · 4 min walk").

## 2. Files

### New
| File | What |
|---|---|
| `map3d/data/build_nav_grid.cjs` | Builds the walkway grid from `map3d/reference/official_2d_full.webp` (8 px cells: walkway / lawn / blocked; legend panel and railway blocked except the level crossing). Writes `mobile/components/map/navGrid.generated.ts`. |
| `mobile/components/map/navGrid.generated.ts` | Generated, RLE-encoded grid + grid↔image transforms. Do not hand-edit. |
| `mobile/services/offline/walkRoute.ts` | A* on the grid (largest connected area only, lawn costs 4.5×, line-of-sight simplify, Chaikin smoothing, cache). `walkPath(from, to)` → `{ px, grid, metres }` in ≤ 16 ms. Fully offline. |
| `mobile/assets/map/nibiru_official_2026.jpg` | Official map, 3200×1680, 610 KB, bundled for the offline 2D map. |
| `mobile/data/emergencyStaff.ts` | Fire crews and stewards (**demo positions**, `demo: true`) + marker styles. Medical tents, police (MAI) and help desks come from the official layer. |
| `mobile/data/nibiru_places.generated.json` | Phone layer of official places/partners/facilities with image positions. Generated. |
| `mobile/stores/mapUi.ts` | Map UI state shared by the Map tab and the full-screen map (filter, pin, route, focus, 2D/3D, places toggle). |
| `mobile/components/map/useMapModel.ts` | All map data for both screens (route, emergency, selected place). |
| `mobile/components/map/MapPanels.tsx` | Route card, place card, emergency panel (used on both screens). |
| `mobile/app/map-fullscreen.tsx` | Full-screen landscape map. |
| `mobile/components/map3d/labelTextures.ts` | One label design for both 3D engines (web three.js and the phone WebView). |
| `map3d/reference/nibiru_site_places.json` | 174 places (name + category) from nibiru.net/harta. |
| `map3d/data/build_official_stores.cjs` | Merges site list + map legend + stand positions + menu research → dataset, phone layer, SQL seed. |
| `shared/data/nibiru_official_stores.json` | 174 places (126 placed), 37 partners, 62 facilities. Generated. |
| `shared/data/nibiru_menu_research.json` | Menu prices with sources and confidence (§4). |
| `supabase/migrations/0005_official_stores.sql` | **NOT APPLIED.** Tables `official_places`, `official_partners`, `official_menu_items`. |
| `supabase/seed/0006_nibiru_official_stores.sql` | **NOT APPLIED.** Generated upserts (places, partners, 86 menu rows, all `verified=false`). |
| `docs/design/mockups/*.html` | 4 design directions (open `index.html`). Mockups only. |

### Changed
| File | Change |
|---|---|
| `mobile/components/map/FestivalMap.tsx` | Rewritten: official image base, pan/pinch/double-tap, readable pins, walkway route, emergency layer, places layer, full-screen button. |
| `mobile/app/(tabs)/map.tsx` | Uses `useMapModel`; ⚠ emergency toggle; "NIBIRU places" toggle; full-screen button. |
| `mobile/selectors/map.ts` | `MapRoute` type; `selectRoute` adds `walk` + `key`; `selectRouteToPoint`; `selectEmergency`; official layer; `findOfficial`. |
| `mobile/stores/session.ts` | `emergency` flag + `setEmergency`; `MapTarget.kind` adds `'official'`. |
| `mobile/services/navigation.ts` | `openEmergencyMap()`. |
| `mobile/components/map3d/coords.ts` | 3D overlay state uses the walkway path, emergency exits/staff, route colour. |
| `mobile/components/map3d/sceneEngine.ts`, `webviewHtml.ts` | New labels, white-edged route, emergency exits; route frames the whole path. |
| `mobile/components/map3d/FestivalMap3D.web.tsx`, `.native.tsx` | `emergency`, `fill`, full-screen props; phones fall back to 2D at once when offline. |
| `mobile/app/_layout.tsx` | Locks portrait at start (native); registers `map-fullscreen`; the full-screen route is not boxed into the 540 px desktop column. |
| `mobile/app.json` | `"orientation": "default"` (needed so the full-screen map can rotate; everything else is locked to portrait in code). |
| `mobile/package.json` | `expo-screen-orientation ~58.0.4` (works in store Expo Go). |
| `mobile/app/emergency.tsx`, `mobile/app/(tabs)/ai.tsx` | One "Show exits & help on the map" button each. |

Line endings: mobile sources were normalised to LF on this machine, so `git status` lists more files as modified than above. `git diff --ignore-all-space` (or `-w`) shows only the real changes.

## 3. Regenerate

```bash
# needs `sharp` (npm i -D sharp somewhere on NODE_PATH)
node map3d/data/build_nav_grid.cjs                 # walkway grid -> mobile/components/map/navGrid.generated.ts
node map3d/data/build_nav_grid.cjs --debug grid.png   # overlay image to check the grid
node map3d/data/build_official_stores.cjs          # dataset + phone layer + supabase/seed/0006 SQL
```

## 4. Official stores, partners, prices

- **Source:** nibiru.net/harta (place list and categories; the site draws the map on a canvas, so positions come from our already-digitised legend markers of the official image), the site's partner logos, and stand positions in `nibiru_venue.json`.
- **48 places have no position yet** (the bars `BAR 01–16`, `Altos`, `BBQ Mafia`, `Gyros`, `VIP Zone`, `WC`, parking, …): listed in `shared/data/nibiru_official_stores.json` with `position: null`.
- **Prices:** no stand publishes a full menu online. `nibiru_menu_research.json` holds:
  - **medium** confidence: prices reported in the press for NIBIRU 2026: water 500 ml 13 lei, soft drink 18 lei, bottled beer 330 ml 18 lei, draft 16–22 lei, burgers 30–70 lei, Turkish ice cream cup 22 lei, rice pudding 30 lei, pancakes up to 50 lei, Promenada minimum spend 25 lei/day ([playtech.ro](https://playtech.ro/2026/cat-costa-o-bere-si-un-burger-la-nibiru-2026-bugetul-real-pentru-o-zi-la-mare/), [bugetul.ro](https://www.bugetul.ro/preturi-nibiru-statiune-litoral-romania-apa-cost-2026/), [zilesinopti.ro](https://zilesinopti.ro/2026/07/03/cat-costa-experienta-completa-la-nibiru/)); Shaormeria Băneasa shawarma 35 lei at Beach, Please! 2025 ([playtech.ro](https://playtech.ro/2025/35-de-lei-o-shaorma-la-beach-please-petrecaretii-lui-selly-trebuie-sa-achite-insa-si-o-taxa-speciala-pe-langa-acest-pret/)).
  - **low** confidence: estimates inside those ranges for 23 stands (`price_basis: "estimate"`).
  - Nothing is verified. In the SQL every row has `verified=false`. Confidence is per stand, so a "medium" stand can still contain an estimated side item: check `price_basis` on each row.

## 5. Checked

- `npx tsc --noEmit`: clean. `npm test` (mobile): 7/7 pass, including Dijkstra parity on all 100 zone pairs.
- Web (`expo start --web`), checked in a browser: 2D official map, route along walkways (Central Plaza → Covrig & Co West 120 m, → Pizza la Felie East 179 m), place card, emergency mode (exit route, staff, Call 112), full screen in 900×420 landscape, 2D↔3D switch with the same route in 3D, closing full screen, Emergency screen button. No console errors.
- Route test on the grid (Node): 6 routes 205–683 m, ≤ 16 ms each, visually checked on an overlay of the official map.

## 6. Not checked / known issues

- **Not run on a real phone.** Landscape rotation (`expo-screen-orientation`) and the WebView 3D labels were checked only on web. Run on Expo Go before the demo.
- **3D on phones is not offline:** the WebView loads three.js from jsDelivr. Offline, it now falls back to the 2D map at once (with a toast). Fix later: bundle three into the WebView HTML.
- The 3D GLB model is the older stylised venue; it does not match the official map building by building. Routes and pins line up with the grid, not with every GLB building.
- Fire crews and stewards are **demo positions** (labelled "Demo position" in the place card). They need a backend source (Bogdan, see `NEED.md`).
- The walkway grid comes from image colours: a few narrow passages may be missing or too open. Check with `--debug` and adjust `build_nav_grid.cjs` blocks if a route looks wrong.

---

# Round 2 (12 Dec 2026, late): Darius's AI merged locally, offline 3D, red emergency route, Night Poster layout

> Still **not committed**. Backup of the pre-merge working copy: the session scratchpad (`backup-1624/`, patch + file copies).

## Integration
- `main` fast-forwarded to `d16e5a3` (Darius's backend: food search, solver, ranker, chat, voice, planner, crowd simulation).
- Darius's **`feat/ai-frontend`** (`863a83c`, not merged on GitHub yet) applied to the working copy file by file: live AI chat + voice (`VoiceRecorder`), planner save/load (`/plans`), offline Smart Finder, `components/ai/*`, `types/ai.ts`, `tests/ai.test.ts`. Map edits re-applied on top (orientation, `expo-screen-orientation`, emergency map buttons).
- AI emergency answers now open the **emergency map**: `open_emergency` action → `openEmergencyMap()`; safety cards get an "Exits & help on the map" button.
- ⚠️ **Railway still runs a pre-merge build**: `POST /api/v1/ai/chat` returns `503 "The AI copilot is not deployed yet."`, a message that no longer exists in `main`. Redeploy Railway, then set `mobile/.env` (`EXPO_PUBLIC_API_URL=<railway>`, `EXPO_PUBLIC_USE_MOCKS=false`). Without `.env` the app stays in mock/preview mode.

## Map
- **3D works offline on phones:** three.js + loaders are bundled into the WebView page (`components/map3d/assets/threeBundle.ts`, generated by `npm run build:three-webview`, ~800 KB). No CDN. Checked in a browser with the generated WebView page: boots, loads the bundled model, draws routes, no network URLs in the page.
- **Emergency route is red** (`#FF2D3D`) in 2D and 3D; EXIT signs stay green.
- **Decluttered labels:** 3D uses a screen-space collision pass (`sfDeclutter` in `labelTextures.ts`): stages, "YOU" and exits are pinned; stands show a full card if it fits, else a minutes chip, else only their ground ring; zoomed out every stand is a chip. Labels fade instead of popping. 2D uses the same rule (card → chip → dot) and a light wash over the busy official image.
- **New label design:** sharp 4 px cards, queue minutes in a solid colour block ("MIN"), queue state text (SHORT QUEUE / BUSY / SURGE), pointer tip on the exact spot, square facility badges.

## App layout: "Night Poster" in the current colours
- Tokens: corners 3–8 px (was 14–32), Anton condensed uppercase for `displayXl` / `displayLg` / `numberHero` (`@expo-google-fonts/anton`).
- Primitives: flat ink cards with a 3 px colour bar, solid accent selected chips/segments, solid or outline uppercase buttons, square icon buttons, flat tab dock with a solid active block.
- New: `app/lineup.tsx` (poster grid, stage filters, ★ favourites, LIVE badge), `components/ui/ArtistArt.tsx` (generated poster art per artist, placeholder for real photos), `components/ui/motion.tsx` (staggered reveal, news ticker, count-up numbers, split-flap minutes, growing bars and meters, live dot, typing dots).
- Live: ticker, poster hero with art and counting-down minutes, now-playing cards with art, Line-up tile, emergency strip.
- Wallet: count-up balance, **4 categories in fixed order with zeros**, spend-by-hour bars, expenses with **vendor names**, **My Plan timeline** from `/plans/current`.
- Transport: "next you can catch" card, departure board with flipping minutes, crowd estimate at pickups (from set end times, labelled as an estimate).
- AI (Darius's screen, logic unchanged): sharp bubbles, answer cards with an accent edge, numbered prompts, typing dots, reveal animations.

## Checked
- `npx tsc --noEmit` clean; `npm test` 13/13 (7 ours + 6 Darius's).
- Web: Live, Line-up, Map 2D/3D, Wallet, Transport (page text), AI tab render; no console errors on those pages.

## Not checked
- Real phones (Expo Go): fonts, reveal/ticker performance, WebView 3D with the inlined bundle, landscape.
- Live AI answers (backend not redeployed, see above).
