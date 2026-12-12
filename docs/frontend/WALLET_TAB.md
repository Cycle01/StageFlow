# Wallet tab — page spec (Pana)

> Tab 4 of 4 · Route `mobile/app/(tabs)/wallet.tsx` with a **Budget / My Plan** segmented control · Also covers **AddExpenseSheet** (`components/sheets/AddExpenseSheet.tsx`) and the **Settings** screen (`app/settings.tsx`), because the wallet-access permission and the persona switcher live there.
> Contract: `MAP.md` wins on any disagreement (§5.9 wallet and plans payloads, §7.1 storage keys). This file covers data, structure and spacing only. Fonts, colours and the visual style come from your existing mockup.
> Shared rules are in [PANA_frontend.md → "How every page is built"](../tasks/PANA_frontend.md#how-every-page-is-built).
> Updated 12 Dec 2026 for the real NIBIRU venue layout (MAP.md §4): names, coordinates, walking times and demo numbers changed; ids did not.

## 1. Purpose

**Budget:** how much festival money is left, where it went, and the (simulated) vouchers from live flash offers. The AI uses the remaining balance as the default budget when wallet access is on. **My Plan:** the night plan saved from the AI Planner, as a timeline.

The backend for both is done and tested on the real database (Bogdan): `GET /wallet`, `POST /wallet/expenses`, `POST /plans`, `GET /plans/current`. These can go **live first**.

## 2. Layout

Screen padding `16`, gap `12`, card padding `16`, radius `12` (hero `20`), buttons `48` high.

| # | Block | Component |
|---|---|---|
| 0 | Persistent header (shared) | |
| 1 | Segmented control `Budget` · `My Plan` (full width, `48`) | `components/ui/SegmentedControl.tsx` |
| 2 | Offline / stale banner when applicable | shared |
| 3 | Segment content (below) | `components/wallet/BudgetView.tsx`, `components/wallet/PlanView.tsx` |

## 3. Budget segment

### 3.1 Data — `api.getWallet()` → `GET /api/v1/wallet` (persona header, §5.9)

```json
{
  "is_demo": true,
  "persona_id": "a1111111-1111-4111-8111-111111111111",
  "initial_budget_bani": 15000,
  "spent_bani": 4000,
  "remaining_bani": 11000,
  "by_category": {"food": 0, "drinks": 1500, "transport": 2500, "other": 0},
  "expenses": [
    {"id": "…", "amount_bani": 1500, "category": "drinks", "label": "Bere Draft 400 ml", "vendor_id": "bar_trap", "created_at": "2026-12-13T09:20:00Z"},
    {"id": "…", "amount_bani": 2500, "category": "transport", "label": "Shuttle S1", "vendor_id": null, "created_at": "2026-12-13T08:30:00Z"}
  ],
  "vouchers": [
    {"offer_id": "…", "vendor_id": "veggie_lab_east", "vendor_name": "Veggie Lab East", "title": "-20% at Veggie Lab East", "discount_percent": 20, "ends_at": "2026-12-13T10:30:30Z", "is_simulated": true}
  ]
}
```

All money is **integer bani**. Never use floats. Format with `formatRon(bani)`: `110 RON`, `46.40 RON` (§2.4).

### 3.2 Blocks, top to bottom

| Block | Content | Rule |
|---|---|---|
| **Remaining hero** | `remaining_bani` big, `of {initial_budget_bani}` small, progress = `spent / initial` | `remaining_bani` **may be negative**: show the minus sign and the over-budget state (style from your mockup). Overspending is allowed. |
| **By category** | 4 rows or segments: Food, Drinks, Transport, Other with `by_category.*` | fixed order: food, drinks, transport, other. Show 0 values too. |
| **Vouchers** (only when non-empty) | per voucher: `title`, `vendor_name`, `ends in N min` (real UTC, like offers), badge **`Simulated`** (always) | tap → `/food/[vendorId]`. Hide a voucher locally once `ends_at` has passed. |
| **Expenses** | newest first: `label` · category · vendor name (from `pack.vendors` by `vendor_id`, none when `null`) · local `HH:MM` of `created_at` · `amount_bani` | empty → "No expenses yet" |
| **Add expense** button | primary, full width, `48` | opens AddExpenseSheet. Disabled offline. |

### 3.3 AddExpenseSheet — `POST /api/v1/wallet/expenses`

| Field | Input | Validation (same as server, §5.9) |
|---|---|---|
| Amount | numeric keypad in **lei** with up to 2 decimals → `amount_bani = round(lei × 100)` as an integer | `> 0` |
| Category | 4 chips: `food`, `drinks`, `transport`, `other` | required |
| Label | text | 1..60 chars |
| Vendor | optional picker from `pack.vendors` (name), sends `vendor_id` or `null` | must be a known id |

Request: `{"amount_bani": 1120, "category": "food", "label": "Toast cu Halloumi", "vendor_id": "veggie_lab_east"}` → `201`:

```json
{"is_demo": true, "expense": {"id": "…", "amount_bani": 1120, "category": "food", "label": "Toast cu Halloumi", "vendor_id": "veggie_lab_east", "created_at": "…"},
 "initial_budget_bani": 15000, "spent_bani": 5120, "remaining_bani": 9880}
```

On success: close the sheet, update the hero from the response totals at once, then refetch `/wallet` (for `by_category` and the list), save `sf:v1:wallet:<persona>`. On `422`: highlight `error.field`. Prefill entry points: the Vendor Menu `[P1] Add to wallet` (see the Map spec) passes `{amount_bani, category, label, vendor_id}`.

### 3.4 Refresh

Fetch on tab focus, after an expense, and on pull-to-refresh. Not polled. Vouchers mirror live offers, so also refetch when `live.offers` changes (new `state_version` with different offer ids).

## 4. My Plan segment `[P1]`

### 4.1 Data — `api.getCurrentPlan()` → `GET /api/v1/plans/current`

`{"is_demo": true, "plan": null}` when nothing is saved, otherwise:

```json
{"is_demo": true, "plan": {"id": "…", "persona_id": "a111…", "title": "Andrei's night",
  "items": [{"kind": "performance", "starts_at": "2027-07-09T22:45:00Z", "ends_at": "2027-07-10T00:00:00Z",
             "title": "KRONOS 808", "zone_id": "main_stage", "ref_id": "p_main_4", "note": null}],
  "created_at": "…", "updated_at": "…"}}
```

Saving happens **only** from the AI `plan` card's `Save to My Plan` action (`POST /plans` with the card's `title` + `items`; saving again replaces the plan). There is no editor in this tab.

### 4.2 Timeline

| Element | Rule |
|---|---|
| Header | `plan.title`, `updated HH:MM` |
| Item rows (sorted by `starts_at`) | local `HH:MM – HH:MM` (festival clock, `Europe/Bucharest`) · `kind` marker (`performance`, `meal`, `walk`, `note`) · `title` · `note` |
| Now marker | a "now" line between items at `festivalNow`. Items with `ends_at < festivalNow` are shown as done |
| Tap | `performance` / `meal` with `zone_id` → Map tab centred on that zone (`view_on_map` with `zone_id`) · `walk` → route from the current zone to `zone_id` |
| Empty | "No plan yet" + button `Plan my night` → AI tab in Planner mode (`set_mode: planner`) |

Store `sf:v1:plan:<persona>` after every fetch and save. Offline → read-only from storage.

## 5. Settings screen — `app/settings.tsx` (opened from the header)

| Setting | Storage | Effect |
|---|---|---|
| Persona switcher (3 personas from `pack.personas`: display name + tagline) | `sf:v1:persona_id` | changes the `X-Demo-Persona` header for every call, refetches wallet and plan, resets AI exchanges, sets the zone to the persona's `home_zone_id` |
| Dietary (`vegan`, `vegetarian`, `halal`, `gluten_free`) `[P1 edit]` | `sf:v1:settings.dietary` | sent as `profile.dietary` to `/ai/chat`. Default Food Court chips. |
| Favourite artists (multi-select from `pack.artists`, ordered = priority) `[P1 edit]` | `sf:v1:settings.favorite_artist_ids` | Live hero, `profile.favorite_artist_ids` |
| **Wallet access** toggle | `sf:v1:settings.wallet_access` (default persona `wallet_access_default`) | sent as `wallet_access`. When on and a message has no budget, the AI uses the remaining balance (`constraints.budget_source = "wallet"`). |
| Festival info | `pack.festival.name`, `venue_label`, the disclaimer (always visible, "Synthetic demo data…") | |

Rows `48` high, padding `16`, section gap `24`.

## 6. View model

`mobile/selectors/wallet.ts`:

```ts
export interface BudgetVM {
  remainingBani: number; initialBani: number; spentBani: number; isOver: boolean; spentRatio: number; // 0..1+, clamp only for the bar
  byCategory: Array<{ key: 'food' | 'drinks' | 'transport' | 'other'; bani: number }>;
  vouchers: Array<{ offerId: string; vendorId: string; vendorName: string; title: string; discountPercent: number; endsInMinutes: number }>;
  expenses: Array<{ id: string; label: string; category: string; vendorName: string | null; timeLocal: string; amountBani: number }>;
  canAdd: boolean;                 // false when offline
  dataFromLocal: string | null;    // when served from cache
}
export interface PlanVM {
  title: string; updatedLocal: string;
  items: Array<{ kind: 'performance' | 'meal' | 'walk' | 'note'; timeRange: string; title: string; note: string | null;
                 zoneId: string | null; state: 'done' | 'now' | 'next' }>;
}
```

## 7. States

| State | Behaviour |
|---|---|
| Loading first time | skeleton rows. If `sf:v1:wallet:<persona>` exists, show it immediately and refresh in the background. |
| Offline | cached wallet + `data from HH:MM`. `Add expense` disabled → toast `You're offline — this needs a connection.` |
| `401 invalid_persona` | should never happen (persona from pack). Show the error toast and reset to the default persona. |
| Persona switch | clear the view, load from that persona's cache key, refetch |

## 8. Mock → live

Endpoint keys `wallet`, `walletExpenses`, `plans`. Fixture `wallet_demo.json` (Andrei after reset with the demo offer active). The mock expense returns the §5.9 `201` shape computed from the request + current mock totals. Mock `plans/current` has no fixture: return `{is_demo: true, plan: null}` until a plan is "saved" in mock memory. **The backend for these endpoints is done and tested: switch them to `live` as soon as the deployed URL is shared.**

## 9. Acceptance (Andrei, after Reset)

- [ ] Hero **110 RON** of 150 RON. Spent 40 RON: drinks 15, transport 25, food 0, other 0.
- [ ] Expenses: `Bere Draft 400 ml` (Bar Trap, drinks, 15 RON) above `Shuttle S1` (transport, 25 RON).
- [ ] After the organizer's flash offer: voucher `-20% at Veggie Lab East`, badge `Simulated`, about 30 min left.
- [ ] Add `Toast cu Halloumi`, 11.20, food, Veggie Lab East → hero **98.80 RON**, spent 51.20, it tops the list.
- [ ] Add 200 RON `other` → hero shows **−101.20 RON** in the over-budget state (`remaining_bani` negative).
- [ ] Ioana: 400 RON initial, spent 37 RON (Buddha Bowl 22 + Smoothie 15). Sam: 600 RON, spent 51 RON.
- [ ] My Plan empty → `Plan my night` opens AI Planner. After `Save to My Plan` the timeline shows the items in festival-local times.
- [ ] Offline: last wallet shown with `data from HH:MM`, add disabled with toast.
