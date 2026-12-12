# Map tab — page spec (Pana)

> Tab 2 of 4 · Route `mobile/app/(tabs)/map.tsx` · Also covers the screens and sheets about places and food: **Food Court Directory** (`app/food/index.tsx`), **Vendor Menu** (`app/food/[vendorId].tsx`), **PinSheet**, **ZoneSheet**, **ReportQueueSheet**.
> Contract: `MAP.md` wins on any disagreement (§4.2 coordinates, §4.3 graph, §7.3 engines). This file covers data, structure and spacing only. Fonts, colours and the visual style come from your existing mockup.
> Shared rules are in [PANA_frontend.md → "How every page is built"](../tasks/PANA_frontend.md#how-every-page-is-built).
> Updated 12 Dec 2026 for the real NIBIRU venue layout (MAP.md §4): names, coordinates, walking times and demo numbers changed; ids did not.

## 1. Purpose

An interactive map of the festival grounds: where every stage, stand and facility is, how busy each stand is right now, and the walking path to anything. In the demo the map shows the route path after `View on Map` (0:20–0:45), the burger pin turning to surge after the organizer acts (0:45–1:15), and the offline path to First Aid (2:35–2:50).

Routing, filtering and pins are **computed on the phone** (works offline). The only network write here is the queue report.

## 2. Map canvas

### 2.1 Coordinate system (frozen, §4.2)

- One SVG (`react-native-svg`) with `viewBox="0 0 1000 1000"`. Origin top-left, `y` grows downward. East (sea) is at high `x`.
- **Every zone, vendor and POI is drawn from `pack` data** (`x`, `y`). Never hardcode a coordinate except the decorative layers below.
- Initial viewport: the whole grid fitted to screen width. Pinch zoom `1× … 4×`, pan clamped to the grid (`react-native-gesture-handler` + `reanimated`).

### 2.2 Layers, bottom to top

| # | Layer | Geometry / data | Component |
|---|---|---|---|
| 1 | Sea (decorative) | polygon `sea` | `map/DecorLayers.tsx` |
| 2 | Beach (decorative) | the two polygons of `beach` | same |
| 3 | Camping (decorative) | polygon `camping` (north of the venue) | same |
| 4 | Venue outline (decorative) | closed polyline `venue_outline` (the real festival park boundary, replaces the old rectangular fence), line width `3`. The entrances are the zone anchors `main_entrance` (north-west) and `gate_b` (south-east). | same |
| 5 | Walkways (decorative) | one polyline per entry of `walkways` (21 entries: the real footpaths, not straight lines between zone anchors), line width `6`, round caps | `map/Walkways.tsx` |
| 6 | Railway (decorative) | polylines of `railway`, line width `2` (between the Bus Station and the Main Entrance) | `map/DecorLayers.tsx` |
| 7 | Route highlight | polyline through the zone anchors of `path_zone_ids`, line width `8`, round joins, above walkways and below pins | `map/RoutePolyline.tsx` |
| 8 | Zone nodes | circle at each zone anchor, radius `26`, stages radius `34`, label = `zone.name` | `map/ZoneNode.tsx` |
| 9 | Current-zone beacon | pulsing ring radius `26 → 46` at `session.zone_id` | inside `ZoneNode` |
| 10 | POI pins | `pack.pois` at their `x, y`, icon by `category` | `map/PoiPin.tsx` |
| 11 | Vendor pins | `pack.vendors` at their `x, y` + **queue ring** + **offer badge** | `map/VendorPin.tsx` |

Layers 1–6 are static geometry on the same grid, not data. The exact coordinates are the decorative JSON block in `MAP.md` §4.2 (identical to `decorative` in `map3d/data/mapmd_spec.json`): copy those arrays verbatim, never retype or simplify them. `pack.zone_edges` is used only for routing (§4), not drawn.

**Edges.** The arrays are already clipped to the grid: a point on `x`/`y` = `0` or `1000` is where a shape leaves the map (e.g. the railway, the beach and the sea corner bottom-right). Draw them as they are.

Pin hit areas stay at least `48 × 48` in screen pixels at every zoom level. Scale the hit box inversely to the zoom.

### 2.3 Filter chips (row above the canvas)

Horizontal chip row, padding `16` from screen edges, chip gap `8`, chip height at least `48` touch area. Exactly these chips (§4.4 "Map filter chips → data"):

| Chip | Shows |
|---|---|
| All | everything |
| Stages | zones with `kind = 'stage'` |
| Food | vendors with `category = 'food'` |
| Drinks | vendors with `category = 'drinks'` |
| Water | POIs `water` |
| Toilets | POIs `toilets` |
| Shuttles | POIs `shuttle_stop` and `rideshare` |
| First Aid | POIs `first_aid` and `security` |

Zone nodes and walkways are always visible; filters hide or show only pins and stage emphasis.

### 2.4 Vendor pin data

| Pin element | Value | Source |
|---|---|---|
| Queue ring level | `live.vendors[i].level` (`short` / `moderate` / `surge` / `unknown`) | `/live-state` (§5.3). **Levels come from the server**. Thresholds (§2.5) only for local display of projected values. |
| Minutes label | `estimated_minutes` → `"4m"`, `null` → `"?"` | the effective queue the map shows (§5.3 field rules) |
| Offer badge | vendor has an entry in `live.offers` | |
| Closed | `pack.vendors[i].is_open = false` → dimmed, not tappable for food | |

The pin updates on every poll whose `state_version` changed. The organizer's surge appears within about 5 s.

## 3. Sheets on the map

Bottom sheets (`components/ui/Sheet.tsx`), top corner radius `20`, content padding `16`, max 2 action buttons `48` high per row (card anatomy row 5, §2.6).

### 3.1 PinSheet — vendor (`components/map/PinSheet.tsx`)

| Row | Content | Source |
|---|---|---|
| 1 | Vendor name · category · description | `pack.vendors` |
| 2 pills (fixed order) | queue pill (`estimated_minutes`, the same number as the pin, plus a `projected Ym` caption when `queue_minutes_projected` differs) · walking pill (`N min walk`) · offer pill (`⚡ -20%`) when present | `live`, `route()` |
| 3 | Source line: `from N reports` / `organizer update` / `typical estimate` / `no data yet` + freshness `updated HH:MM` when `updated_at` is set | `live.vendors[i].source`, `sample_size`, `updated_at` (labels = template keys `queue.source.*`, §6.8) |
| 4 | Load hint (optional): routed people in the last 10 min | `routed_people_10min`, `load_level` |
| 5 actions | Primary `Route here` (draws the polyline) · Secondary `Open Menu` (`/food/[vendorId]`) · text button `Report queue` → ReportQueueSheet | |

### 3.2 PinSheet — POI

Name · category · zone name · `N min walk` · action `Route here`. First Aid and Security POIs also show `Emergency guidance` → `/emergency`.

### 3.3 ZoneSheet (`components/sheets/ZoneSheet.tsx`), also opened from the header zone pill

- Tap a zone node on the map: zone name, kind, what's here (vendors + POIs in that `zone_id`), stage zones show now playing / next (reuse `buildNowPlaying` from the Live spec), actions `Route here` and **`I'm here`**.
- From the header pill: list of all 10 zones ordered by `sort_order`. Tap → `session.zone_id = id`, persist `sf:v1:zone_id`, haptic `selectionAsync()` (§2.7), close.
- The current zone drives every walking-minute value in the app and the `zone_id` sent to `/ai/chat`.

### 3.4 ReportQueueSheet (`components/sheets/ReportQueueSheet.tsx`)

| Item | Rule |
|---|---|
| Buttons | exactly 4 buckets: `0-5`, `5-10`, `10-20`, `20+` (two taps total: open the sheet, tap a bucket) |
| Call | `api.reportQueue({vendor_id, bucket})` → `POST /api/v1/queues/report` (§5.7) |
| Success `201` | haptic `notificationAsync(Success)`, toast "Thanks — queue updated", store `sf:v1:report_cooldowns["<persona>:<vendor>"] = next_allowed_at`, refetch `/live-state` immediately (§7.4 extra fetches). The pin may switch to source `crowd`, unless an organizer override is active (the override still wins). |
| Cooldown | if a stored `next_allowed_at` is in the future: buttons disabled, line "You can report again in N min". |
| `429 rate_limited` | show `error.message`, store `now + retry_after_seconds` as the cooldown |
| Offline | buttons disabled, toast `You're offline — this needs a connection.` (`offline_unavailable`, nothing queued) |
| Mock | endpoint key `queuesReport`. Mock returns the §5.7 shape built from the request, with `estimated_minutes` = bucket minutes (3 / 8 / 15 / 25), `source: "crowd"`, `sample_size: 1`. |

## 4. Routing (`services/offline/dijkstra.ts`, §4.3 + §7.3)

- `route(from, to)` → `{ walking_minutes, path_zone_ids }` over `pack.zone_edges` (undirected).
- Tie-break, identical to the backend: equal cost → **fewer hops** → path ids joined with `>` that sort first lexicographically.
- Walking time to a vendor or POI = walking time to its `zone_id` (0 extra inside a zone).
- **Parity test (required):** all 100 pairs equal `mocks/walking_matrix.json`, and the 4 reference paths match: `trap_stage > food_east > main_stage` (7), `shuttle_hub > main_entrance > food_west > hydration_central > main_stage` (11), `hydration_central > main_stage > gate_b` (7), `main_entrance > food_west > hydration_central > main_stage` (8).
- Map route state: `{ fromZoneId, toZoneId, pathZoneIds, walkingMinutes } | null`, set by `Route here`, by the `show_path` action, or by `view_on_map` (route from current zone to the target). A small route bar above the tab bar shows `N min walk to X` with a close button.

## 5. Food Court Directory — `app/food/index.tsx`

Opened from the Live grid tile, the Map, and AI `open_menu` back-navigation. Computed locally by `foodFilter.filterDirectory(filters)` (§7.3).

### 5.1 Layout

Filter bar (chips, padding `16`, gap `8`) → sort selector → list of vendor rows (cards, gap `12`, padding `16`).

### 5.2 Filters and sorts (exact, §7.3)

| Control | Values | Rule |
|---|---|---|
| Budget preset | `≤ 12 RON` (1200) · `≤ 25 RON` (2500) · `≤ 50 RON` (5000) | vendor kept if at least one available item has `unit_price_final_bani ≤ preset` |
| Dietary chips | `vegan`, `vegetarian`, `halal`, `gluten_free` (multi) | item `dietary_tags` contain **all** selected (vegan items also carry vegetarian) |
| Active Offers Only | toggle | vendor has an active offer |
| Short Queue (<10m) | toggle | `queue_minutes_projected < 10` |
| Sort | `Fastest Total Time` (walking + projected queue + prep) · `Lowest Price` (cheapest matching item) · `Shortest Queue` (projected queue) | ties break by `vendor_id` |

Price after offer: `unit_price_final_bani = price_bani * (100 − discount_percent) // 100` (integer, floor). `1400 → 1120`, `1600 → 1280` at 20 %.

### 5.3 Vendor row (card anatomy §2.6, rows 1, 2, 5)

| Row | Content |
|---|---|
| 1 | vendor name left · price badge right = cheapest matching item price, final, with the struck pre-discount price when an offer applies |
| 2 pills | queue pill (`queue_minutes_projected`, `now Xm` caption when it differs from `estimated_minutes`) · walking pill · total pill (`N min total` = walking + projected + prep) · offer pill when present |
| 5 | Primary `View on Map` · Secondary `Open Menu` |

Empty result: "No stand matches these filters" + `Clear filters`.

## 6. Vendor Menu — `app/food/[vendorId].tsx`

| Block | Content | Source |
|---|---|---|
| Header card | name, zone, description, queue pill + walking pill + offer pill, `Report queue`, `View on Map` | `pack`, `live` |
| Item list | `pack.menu_items` for this vendor, `is_available` only, grouped by `category` (`main`, `snack`, `dessert`, `drink`), ordered by `sort_order` | |
| Item row | name · price (final; struck original when an offer applies) · dietary tags (only tags present in data, never inferred) · allergen line | |
| Allergen line | `allergens === null` → badge **`Allergens unverified — confirm at stand.`** · `allergens = []` → **`No declared allergens`** · otherwise the list of allergen names | §6.8 allergen safety rules. **Never convert `null` to `[]`.** |
| `[P1]` Add to wallet | per item: opens `AddExpenseSheet` prefilled `{amount_bani: final price, category: item.category === 'drink' ? 'drinks' : 'food', label: item.name, vendor_id}` | see the Wallet spec |

Unknown `vendorId` → "Stand not found" + back.

## 7. View model

`mobile/selectors/map.ts`, pure functions over `(pack, live, session, filters, routeState)`:

```ts
export interface VendorPinVM { vendorId: string; x: number; y: number; name: string; category: 'food' | 'drinks';
  level: 'short' | 'moderate' | 'surge' | 'unknown'; minutesLabel: string; hasOffer: boolean; isOpen: boolean; visible: boolean }
export interface PoiPinVM { poiId: string; x: number; y: number; name: string; category: string; visible: boolean }
export interface ZoneNodeVM { zoneId: string; x: number; y: number; name: string; isStage: boolean; isCurrent: boolean }
export interface RouteVM { pathPoints: Array<{ x: number; y: number }>; walkingMinutes: number; toName: string }
export interface VendorSheetVM { vendorId: string; name: string; description: string; estimatedMinutes: number | null;
  projectedMinutes: number | null; level: string; sourceLabel: string; updatedAtLocal: string | null;
  walkingMinutes: number; offer: { title: string; discountPercent: number; endsInMinutes: number } | null;
  cooldownMinutesLeft: number | null }
export interface DirectoryRowVM { vendorId: string; name: string; priceFinalBani: number; priceOriginalBani: number | null;
  projectedMinutes: number | null; estimatedMinutes: number | null; walkingMinutes: number; totalMinutes: number; offerPercent: number | null }
export interface MenuItemVM { id: string; name: string; category: string; priceFinalBani: number; priceOriginalBani: number | null;
  dietaryTags: string[]; allergens: string[] | null /* null = unverified, keep it */ }
```

## 8. States

| State | Behaviour |
|---|---|
| Offline / network down | Pins keep the last known levels, with the banner `data from HH:MM`. Routing, filters and menus work. Report queue is disabled. |
| Stale (> 20 s) | small `HH:MM` caption on queue pills |
| Unknown queue (`estimated_minutes: null`) | `?` label, ranking/sorting treats it as `constants.unknown_queue_assumed_minutes` (8) |
| Organizer surge | ring switches to `surge`, sheet source line `organizer update` |

## 9. Mock → live

Reads only `pack` and `live`: live as soon as `bootstrap` and `liveState` are `live`. Write: `queuesReport`. Fixtures: `bootstrap.json`, `live_state.json`, `live_state_surge.json` (long-press the logo), `walking_matrix.json` (parity test), `error_envelope.json` (429 handling).

## 10. Acceptance at the demo pin (Andrei, Central Plaza, after Reset)

- [ ] 10 zone nodes, 21 walkway polylines, 12 vendor pins, 14 POI pins, all at their `pack` coordinates. Beacon on Central Plaza.
- [ ] Baseline levels: Langoș `9m` moderate, Mici `11m` moderate, Pizza `6m` moderate, Bar Trap `7m` moderate, everything else short.
- [ ] Surge fixture / organizer surge: Street Burger West shows `25m` surge, ⚡ on Veggie Lab East.
- [ ] `Route here` on Nibiru Arena from Central Plaza draws `hydration_central > main_stage`, **2 min**.
- [ ] From Bus Station (Statie Autobuz) to Nibiru Arena: `shuttle_hub > main_entrance > food_west > hydration_central > main_stage`, **11 min**.
- [ ] Langoș de la Mare menu: all three items show `Allergens unverified — confirm at stand.`. Cartofi Prăjiți (Street Burger) shows `No declared allergens`.
- [ ] With the −20 % offer: Toast cu Halloumi shows `11.20 RON` with `14 RON` struck.
- [ ] Report `20+` on Street Burger West → 201, then reopening the sheet shows the cooldown. A second report within 10 min is blocked.
- [ ] Offline: path to Medical Tent North-West still draws (`hydration_central > electronic_tent > first_aid_north`, 4 min), menus open, report disabled with the offline toast.

## 11. Optional 3D map `[P1]` (`map3d/beach_map.glb`)

A low-poly 3D model of the same grounds now exists, built for the NIBIRU layout from `map3d/GEMINI_PROMPT.md` (Blender → GLB): `map3d/beach_map.glb` (full) and `map3d/beach_map_lite.glb` (lighter, no people, fewer trees and props: use this one on phones). It is an **optional skin over the same data**. The 2D SVG map above stays the P0 version and the offline fallback.

| Rule | Detail |
|---|---|
| Coordinates | The GLB is in metres (Y-up), not grid units: 1 grid unit = 0.84 m (§4.2), grid origin at `(-400, -460)` m. A grid point `(x, y)` sits at `(0.84 · x − 400, height, 0.84 · y − 460)`. Example: Nibiru Arena `(517, 669)` → `(34.3, height, 102.0)`. Convert pins, rings and the route with this one function. |
| Tappable objects | Named nodes `zone_<id>`, `vendor_<id>`, `poi_<id>`. A tap resolves the id from the node name and opens the same PinSheet / ZoneSheet. The current GLB files do not contain these nodes yet (their nodes are scenery: `v_*`, `stall_*`, `pin_*`), so until they are added make the app-drawn pins and zone markers at the converted coordinates the tap targets. |
| Live overlays | Queue rings, offer badges, beacon and route are drawn **by the app from `live` + `pack`**, never baked into the model, so surge and offers update exactly as in 2D. |
| Toggle | A `2D / 3D` switch on the Map tab, default 2D. Fall back to 2D if the GLB fails to load or the device is slow. |
| Budget | under 120k rendered triangles (instances included) and 50k unique, Draco-compressed, full GLB under 3 MB and lite under 1 MB (`GEMINI_PROMPT.md` phone limits). Load it once and keep it in memory. |
| Implementation | Live in `mobile/components/map3d/` (see `mobile/components/map3d/README.md` & `docs/DECISIONS.md` D-05): plain `three` on web (`beach_map.glb`, cached in memory) and `react-native-webview` on Expo Go (`beach_map_lite.glb` for WASM Draco decoding). Top-down camera with clamped orbit + 600 ms fly-to, holographic floating shop cards, pulsing surge rings, ⚡ offer badges, `YOU ARE HERE` sonar beacon, glowing pink route tube, and 4 s timeout fallback to 2D. |
