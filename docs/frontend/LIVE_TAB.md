# Live tab — page spec (Pana)

> Tab 1 of 4 · Route `mobile/app/(tabs)/live.tsx` · Also covers the stack screens opened from it: **Transport** (`app/transport.tsx`) and **News** (`app/news.tsx`).
> Contract: `MAP.md` wins on any disagreement. This file covers data, structure and spacing only. Fonts, colours and the visual style come from your existing mockup.
> Shared rules (header, tab bar, data layer, offline banner, modular pattern) are in [PANA_frontend.md → "How every page is built"](../tasks/PANA_frontend.md#how-every-page-is-built).
> Updated 12 Dec 2026 for the real NIBIRU venue layout (MAP.md §4): names, coordinates, walking times and demo numbers changed; ids did not.

## 1. Purpose

The home screen. In one glance at festival time it answers: who is playing now, how long until my favourite artist, is there a deal right now, and where do I go next. In the stage demo it is the first screen (`MAP.md` §8.5, 0:00–0:20) and the last one.

**Everything on this tab is computed on the phone** from the festival pack, the live store and the festival clock. It works identically online, offline and on mocks. No screen-specific endpoint.

## 2. Layout (top to bottom)

Screen horizontal padding `16`. Gap between blocks `12`. Card padding `16`. Card radius `12` (`radius.md`), hero card `20` (`radius.lg`). Touch targets at least `48 × 48`.

| # | Block | Component file | Height / size |
|---|---|---|---|
| 0 | Persistent header (shared, see Pana file) | `components/ui/Header.tsx` | `52` + safe-area top |
| 1 | Offline / stale banner (only when applicable) | `components/ui/OfflineBanner.tsx` | content height |
| 2 | **Favourite countdown hero** | `components/live/FavoriteHero.tsx` | hero card |
| 3 | **Now Playing strip**: one item per stage (3), horizontal row of equal-width items, no horizontal scroll | `components/live/NowPlayingStrip.tsx` | card |
| 4 | **Offer banner** (only when `live.offers` is non-empty) | `components/live/OfferBanner.tsx` | card, min `48` tall |
| 5 | **2 × 2 shortcut grid** | `components/live/ShortcutGrid.tsx` + `ShortcutTile.tsx` | 2 columns, gap `12`, tiles square-ish |
| — | Bottom tab bar (shared) | | `64` + safe-area bottom |

The whole screen is a vertical `ScrollView` with **pull-to-refresh** (forces an immediate `/live-state` poll; it's the demo failure-ladder move "pull to refresh", §8.5).

## 3. Data per block

Notation: `pack` = festival store (the `/bootstrap` payload, §5.2) · `live` = live store (latest `/live-state`, §5.3) · `session` = persona, zone, settings · `festivalNow` = `services/clock.ts` (§7.5) · `route(a, b)` = `services/offline/dijkstra.ts`.

### 3.1 Favourite countdown hero

| UI element | Value | Source / rule |
|---|---|---|
| Artist name | `pack.artists[artist_id].name` | |
| Stage name | `pack.zones[stage_zone_id].name` | |
| Big number | minutes until start: `ceil((starts_at − festivalNow) / 60 000)` | Recompute every 15 s. |
| Status line | `Starts in N min` · `Live now · until HH:MM` · `Played tonight` | `upcoming` / `live` / `finished`, the same statuses as the `performance` card (§6.6). |
| Walk pill | `route(session.zone_id, stage_zone_id).walking_minutes` + ` min walk` | |
| "Leave by" hint (optional) | `starts_at − walking_minutes`, shown as `HH:MM` | Only when upcoming. |
| Tap | Map tab centred on the stage + its sheet (`view_on_map` with `zone_id`) | |

**Which performance:** favourites = `session.settings.favorite_artist_ids` (fallback: persona `favorite_artist_ids` from `pack.personas`), in priority order. Take every performance of those artists that has not ended at `festivalNow`. Pick the one that is **live now**, else the one that **starts soonest**; ties → higher priority (lower index).

**Empty states:**
- No favourites: "Pick favourite artists in Settings" with a button to `/settings`.
- All favourites played: "Your favourites have played tonight". Show the next performance on any stage instead.
- Clock before the festival (`festivalNow < pack.festival.starts_at`, happens in clock mode `live` before July 2027, §5.9): "Festival starts in N days". Now Playing strips are empty.

### 3.2 Now Playing strip

One item per stage zone (`pack.zones` with `kind = 'stage'`, ordered by `sort_order`). Same data shape as the `now_playing` card's `stages[]` (§6.6). Build it with **one shared function** `buildNowPlaying(pack, festivalNow)` that the AI `now_playing` card can reuse.

| UI element | Value | Rule |
|---|---|---|
| Stage name | `zone.name` | |
| Current artist | performance where `starts_at ≤ festivalNow < ends_at` | none → "Between sets" |
| Progress bar | `progress_percent = round((festivalNow − starts_at) / (ends_at − starts_at) × 100)` | 0..100 |
| Next | next performance on that stage after `festivalNow`: artist name + `starts_in_minutes` | none → "Last set tonight" |
| Favourite marker | when the current or next artist is in favourites | |
| Tap | Map tab centred on the stage | |

Recompute every **15 s** (§7.5), not on every render.

### 3.3 Offer banner

| UI element | Value | Source |
|---|---|---|
| Title | `offer.title` (e.g. `-20% at Veggie Lab East`) | `live.offers[]` |
| Discount | `offer.discount_percent` | |
| Ends in | `ceil((ends_at − realNow) / 60 000)` min | Offers use **real UTC**, not the festival clock (§4.1 "Active offer"). `realNow` = `Date.now()`. |
| Queue + walk (secondary line) | `live.vendors[vendor_id].queue_minutes_projected`, `route(zone, vendor.zone_id).walking_minutes` | |
| Several offers | Show the one ending soonest, plus a "+N more" pill that opens the News screen | |
| Tap | `/food/[vendorId]` (`open_menu`) | |

Hide the block when `live.offers` is empty (no empty card). Hide an offer locally once `ends_at` has passed, even before the next poll.

### 3.4 2 × 2 shortcut grid

> `MAP.md` names a "2×2 grid" but does not list its tiles. **Proposal** below, built only from the stack screens that exist (§3.1 tree). If your mockup already defines the four tiles, keep yours and only reuse the data rules.

| Tile | Opens | Live line on the tile | Rule |
|---|---|---|---|
| **Food Court** | `/food` | `Shortest queue: <vendor> · Nm` | `min(queue_minutes_projected)` over open food vendors; ties → `vendor_id`. |
| **Transport** | `/transport` | `S1 Constanța · HH:MM` | Next **catchable** departure of any timetabled route (see 4.2). Add a warning marker when it is `is_last_of_night`. |
| **News** | `/news` | latest title + unread dot | Unread = items with `created_at > sf:v1:news_last_seen_at`. |
| **Emergency** | `/emergency` | `First Aid · N min` | Nearest POI of category `first_aid` by `route()`. Works offline. |

Tile size: two columns with gap `12` inside the `16` screen padding, inner padding `16`, whole tile tappable.

## 4. Stack screens opened from this tab

### 4.1 News — `app/news.tsx` · `[P1]`

| Item | Rule |
|---|---|
| Data | `api.getNews()` → `GET /api/v1/news` (`{is_demo, items[]}`, newest first, max 50, §5.9). Offline or before the first load: `live.news` (latest 5) or `pack.news` (latest 10). |
| Row | kind badge (`announcement`, `schedule_change`, `flash_offer`, `safety`) · title (emoji allowed here only) · body · `HH:MM` festival-local of `created_at` |
| Flash-offer rows | `vendor_id` set → tap opens `/food/[vendorId]` |
| On open | write `sf:v1:news_last_seen_at = now` (clears the unread dot) |
| Mock | Endpoint key `news`. Fixture: none exists yet. Build the mock from `bootstrap.news` (`{is_demo: true, items: pack.news}`). |
| Spacing | list rows padding `16`, separators hairline, gap `12` between cards if you use cards |

### 4.2 Transport — `app/transport.tsx` · `[P1]` (its tile and the AI card are P0 data)

Computed locally from `pack.transport_routes` + `pack.transport_departures` + `festivalNow`. Same shape as the `transport_departures` card (§6.6): write one function `buildDepartures(pack, routeId, fromZone, festivalNow, limit = 3)` and reuse it in the AI card.

| Item | Rule |
|---|---|
| One section per route | `name`, `destination`, `kind`, `fare_bani` (null → "no fixed fare"), `provenance` label "Static schedule" |
| Walk to pickup | `route(session.zone_id, route.pickup_zone_id).walking_minutes` |
| Next 3 departures | `departs_at > festivalNow`, ascending. Per row: local `HH:MM`, `departs_in_minutes`, `catchable = departs_in_minutes ≥ walking_minutes`, last-of-night warning when `is_last_of_night` |
| Rideshare | Route without departures: "Pickup at {pickup zone name} · N min walk · order from your own app" (the zone is `gate_b`, Gate B · Beach Entrance (Acces Rapid South-East)) |
| Deep link | `open_transport` action passes `route_id` → scroll to that section |
| Refresh | every 15 s with the festival clock |

## 5. View model (keeps the page modular)

Screens never read raw payloads. One pure selector file `mobile/selectors/live.ts` turns `(pack, live, session, festivalNow, realNow)` into view models. The same selector runs on mocks, live data and offline data. Only the stores' data source changes (`api.ts`, §7.2).

```ts
export interface LiveTabVM {
  hero:
    | { kind: 'favorite'; artistName: string; stageName: string; stageZoneId: string;
        status: 'upcoming' | 'live' | 'finished'; minutes: number; walkingMinutes: number; endsAtLocal?: string }
    | { kind: 'no_favorites' } | { kind: 'all_played' } | { kind: 'before_festival'; days: number };
  stages: Array<{ stageZoneId: string; stageName: string;
    current: { artistName: string; progressPercent: number; isFavorite: boolean } | null;
    next: { artistName: string; startsInMinutes: number; isFavorite: boolean } | null }>;
  offer: { offerId: string; vendorId: string; title: string; discountPercent: number;
           endsInMinutes: number; queueMinutesProjected: number | null; walkingMinutes: number; moreCount: number } | null;
  tiles: { food: { vendorName: string; minutes: number } | null;
           transport: { routeName: string; departsLocal: string; isLastOfNight: boolean } | null;
           news: { latestTitle: string | null; unread: number };
           emergency: { poiName: string; walkingMinutes: number } };
  freshness: { mode: 'live' | 'stale' | 'offline_forced' | 'network_down'; dataFromLocal: string | null };
}
export function selectLiveTab(input: SelectorInput): LiveTabVM;
```

Unit-test `selectLiveTab` against `mocks/bootstrap.json` at the demo pin (values in §8).

## 6. States

| State | Behaviour |
|---|---|
| First launch, no network | Bundled `mocks/bootstrap.json` renders immediately (§7.1 launch order). Never a blank screen. |
| Loading the background `/bootstrap` | No spinner over content; swap data in silently. |
| `network_down` / forced offline | Banner `No connection — showing data from HH:MM` / `Offline Festival Mode — data from HH:MM` with `Go live` (§7.4). Everything on this tab still works. |
| Stale (online, last poll > 20 s) | Small `HH:MM` caption next to time-sensitive values (offer, food tile) |
| Organizer changes clock | Next poll updates `clock_offset_ms`; hero and strip recompute at the next 15 s tick (or immediately on poll) |

## 7. Mock → live

No screen-specific endpoint. The tab is live as soon as `ENDPOINT_SOURCE.bootstrap` and `ENDPOINT_SOURCE.liveState` are `live`. Mock fixtures: `bootstrap.json`, `live_state.json`, and `live_state_surge.json` (long-press the logo in mock mode to see the offer banner).

## 8. Acceptance at the demo pin

Persona Andrei, zone Central Plaza, clock pinned to Sat 01:20 (`2027-07-09T22:20:00Z`), after **Reset**:

- [ ] Hero: **KRONOS 808**, Nibiru Arena, **25 min**, **2 min walk**.
- [ ] Strip: Nibiru Arena Vlad Ardeal **78 %** → KRONOS 808 in 25 · Nibiru Central Stage Mara Lux **40 %** → Șapte Valuri in 40 · The Bus Music Spot DJ Sirena **62 %** → Ecou Modular in 40.
- [ ] No offer banner. After the organizer's flash offer (or the surge fixture): `-20% at Veggie Lab East`, about 30 min left.
- [ ] Emergency tile: Medical Tent North-West, **4 min**.
- [ ] Transport tile: the walk to the Bus Station (Statie Autobuz) is 9 min, so Local 01:25 (in 5) is **not** catchable and S1 01:30 (in 10) is. The tile shows **S1 → Constanța · 01:30**.
- [ ] Switch persona to Sam (Settings), zone Main Entrance (Acces Rapid North-West): hero becomes **DJ Sirena · Live now · until 02:00**, The Bus Music Spot, **5 min walk**. A live favourite beats an upcoming one.
- [ ] Flip Offline: banner shows, every value above stays.
