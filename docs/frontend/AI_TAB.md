# AI tab — page spec (Pana)

> Tab 3 of 4 (centre button) · Route `mobile/app/(tabs)/ai.tsx` · Also covers the **Emergency** screen (`app/emergency.tsx`), the **Offline Smart Finder** form, every **result card** component (`components/cards/`) and the **VoiceRecorder** (`components/voice/VoiceRecorder.tsx`).
> Contract: `MAP.md` wins on any disagreement (§2.9 voice, §5.5 / §5.6 chat and voice, §6.6 cards and actions, §6.8 allergen and emergency rules, §7.3 Smart Finder). This file covers data, structure and spacing only. Fonts, colours and the visual style come from your existing mockup.
> Shared rules are in [PANA_frontend.md → "How every page is built"](../tasks/PANA_frontend.md#how-every-page-is-built).
> Updated 12 Dec 2026 for the real NIBIRU venue layout (MAP.md §4): names, coordinates, walking times and demo numbers changed; ids did not.

## 1. Purpose

The festival copilot. The user taps a suggestion chip, types, or holds the mic. The backend returns a short reply plus **typed result cards**, and every number on them comes from Python, never from the model. Three modes: **Copilot** (questions), **Planner** (plan the rest of the night), **Emergency** (no AI, verified guidance only). In the demo this tab carries 0:20–0:45, 1:15–1:45 and 1:45–2:15 (§8.5).

## 2. Layout (top to bottom)

Screen padding `16`, gap `12` between blocks, card padding `16`, max **2 action buttons** of height `48` per card.

| # | Block | Component | Notes |
|---|---|---|---|
| 0 | Persistent header (shared) | | |
| 1 | **Segmented control** Copilot · Planner · Emergency | `components/ui/SegmentedControl.tsx` | full width, `48` tall |
| 2 | Emergency only: **pinned Emergency card** | `components/cards/EmergencyPinnedCard.tsx` | always first in Emergency mode, built locally |
| 3 | **Conversation area** (scroll): for each exchange, the user message, the reply text, constraint chips, then cards | `components/ai/Exchange.tsx` | newest at the bottom, auto-scroll |
| 4 | **3 suggestion chips** for the current mode | `components/ui/Chip.tsx` | wrap to 2 lines max, gap `8` |
| 5 | **Text input** + send button | `components/ai/Composer.tsx` | input height `48`, radius `12` |
| 6 | **Push-to-talk button** | `components/voice/VoiceRecorder.tsx` | circle `88`, centred, `24` above the tab bar. Rendered **only** when the tab is focused, online, and the mode is not Emergency (§2.9 rule 2). |
| — | Tab bar with the centre AI button (circle `56`, raised `12`) | | |

AI layout rules (§2.6): reply text **max 3 sentences** above the cards · **max 2 `food_option` cards** per reply · cards never scroll horizontally.

## 3. Requests

### 3.1 Text or chip → `api.aiChat(body)` → `POST /api/v1/ai/chat` (§5.5)

| Body field | Value on the phone |
|---|---|
| `message` | typed text (1..500 chars, trim; block send when empty) or the chip's `text` |
| `mode` | `copilot` \| `planner` \| `emergency` from the segmented control |
| `zone_id` | `session.zone_id` (header pill) |
| `demo_prompt_id` | the chip's `id` when sent from a chip, else `null`. **Chips skip the LLM**: the demo's safety net. |
| `language_hint` | persona `language` (`ro` / `en`), only used by the server when it cannot detect the language |
| `wallet_access` | `session.settings.wallet_access` (Settings; default from persona `wallet_access_default`) |
| `profile` | `{dietary, favorite_artist_ids}` from `session.settings`, or omit when unchanged from the persona |

Timeout **9 s**. One request in flight; disable chips, send and mic while waiting. Show a typing indicator immediately. If nothing arrives after 3 s, keep the indicator: the server always answers within its 6 s wall.

### 3.2 Voice → `api.aiVoice(form)` → `POST /api/v1/ai/voice` (§5.6)

Multipart: `audio` (file `clip.m4a`, type `audio/mp4`), `mode`, `zone_id`, `wallet_access` (`"true"`/`"false"`), `language_hint`. Timeout **12 s**. The response has the chat shape plus `transcript`: show the transcript as the user's message bubble.

**VoiceRecorder: the 10 rules of §2.9 are mandatory, read them in `MAP.md`.** Short version: the only `expo-audio` importer · mounted only while focused, online and not in Emergency · `useAudioRecorder(RecordingPresets.HIGH_QUALITY)` once at the top · never call the recorder from cleanup or unmount · callbacks in refs · every recorder call through `safeCall` (on throw: reset to `idle`, toast `Voice unavailable — type or tap a prompt.`) · clips < `600 ms` ignored · auto-stop at `15 s` · states `idle → requesting_permission → recording → uploading → idle` (or `error → idle`). Hide the mic entirely when `pack.constants.voice_enabled` is `false`. Haptics: press `impactAsync(Medium)`, release `impactAsync(Light)`.

### 3.3 Chips

`pack.demo_prompts` filtered by `mode`, in file order (3 per mode, 9 total). Copilot: `Am 12 lei, ce pot mânca?` · `Suntem 4, un vegan, avem 60 lei și 25 minute până la concert, unde mâncăm?` · `When is the last shuttle to Constanța?`. Planner and Emergency: see `bootstrap.demo_prompts`. Never hardcode chip texts; they come from the pack.

## 4. Response rendering

### 4.1 Response fields used by the UI

| Field | Use |
|---|---|
| `reply` | reply text (already in the right language, ≤ 3 sentences) |
| `transcript` | voice only: the user bubble text. `null` + `meta.fallback_reason = "stt_failed"` → bubble "(couldn't hear that)" |
| `constraints` | small chips under the reply so the user can spot a misparse: `4 people` · `1 vegan` · `60 RON` (+ `from wallet` when `budget_source = "wallet"`) · `25 min` · `→ Nibiru Arena` (from `destination_zone_id`). `null` for non-food intents → no chips. |
| `results[]` | cards, rendered by `type` (4.2), in array order |
| `skipped_surging[]` | one muted line: `Skipped Street Burger West — 25 min queue` |
| `actions[]` | response-level buttons under the cards (same whitelist) |
| `meta` | not shown. Keep `meta.intent_source` / `llm_model_role` for a hidden debug line (long-press the reply) |
| `language`, `intent`, `request_id` | not shown |

The endpoint is **stateless**. Keep the exchange list in memory only (component state or a small Zustand slice). Clear it on persona switch.

### 4.2 Card components — one file per `type` (§6.6)

All cards share the anatomy of §2.6: **row 1** title left + key number right · **row 2** pills in fixed order · **row 3** detail list · **row 4** warnings · **row 5** max 2 actions (`48` high, primary left).

| `type` | File | Row 1 | Row 2 pills | Rows 3–4 |
|---|---|---|---|---|
| `food_option` | `FoodOptionCard.tsx` | `vendor_name` · price badge `total_bani` (struck `subtotal_bani` when `discount_bani > 0`) | queue (`queue_minutes_projected`, `now {queue_minutes_now}m` caption when different) · walk (`walking_minutes`) · total (`time_to_food_minutes` → `N min total`) · offer (`⚡ -{offer.discount_percent}%`) | picks: `3 × Toast cu Halloumi` + dietary tags · deadline line when `deadline` set: `Eat there · 1 min spare` / `Eat on the way · 7 min spare` · warnings below |
| `route` | `RouteCard.tsx` | `to_name` · `walking_minutes` | — | path as zone names joined with `→` |
| `now_playing` | `NowPlayingCard.tsx` | "Now playing" | — | one line per stage (same component as the Live strip) |
| `performance` | `PerformanceCard.tsx` | `artist_name` · `starts_in_minutes` | stage · walk · status | favourite marker when `is_favorite` |
| `transport_departures` | `TransportCard.tsx` | `route_name` · fare | walk to stop | next departures: local `HH:MM`, `departs_in_minutes`, not catchable → muted, `is_last_of_night` → warning |
| `offer` | `OfferCard.tsx` | `title` · `ends_in_minutes` | queue · walk | badge `Simulated` (`is_simulated`) |
| `queue_status` | `QueueStatusCard.tsx` | `vendor_name` · `estimated_minutes` | level · source label (`from N reports` / `organizer update` / `typical estimate` / `no data yet`) · walk | `updated_at` as `HH:MM` |
| `poi` | `PoiCard.tsx` | `name` · `walking_minutes` | category | path |
| `safety` | `SafetyCard.tsx` | `title` | — | `body` · nearest first aid (name + walk) · **`disclaimer` always shown, never hidden** |
| `wallet_summary` | `WalletSummaryCard.tsx` | "Budget" · `remaining_bani` | spent / initial | — |
| `notice` | `NoticeCard.tsx` | `title` | — | `body` (`tone`: `info`, etc.) |
| `plan` | `PlanCard.tsx` | `title` · `estimated_spend_bani` | item count | timeline of `items[]` (kind, local `HH:MM`–`HH:MM`, title, note) · `skipped[]` lines · `warnings` (`ends_after_last_shuttle`) · action `Save to My Plan` |

**Warning codes → fixed texts (row 4):**

| Code | Text |
|---|---|
| `allergens_unverified` | `Allergens unverified — confirm at stand.` |
| `surging_only_option` | `Surging — only option that fits.` |
| `eat_on_the_way` | `Eat on the way — no time to sit.` |
| `queue_unknown` | `Queue unknown — estimate used.` (wording is a proposal; MAP.md fixes only the code) |
| `offline_cached_queues` | `Queue data from HH:MM — load balancing paused offline.` |

Unknown card `type` → render nothing (forward-compatible).

### 4.3 Action dispatcher — `services/actions.ts` (whitelist, §6.6)

One function `runAction(action)` used by every card. Any `type` not in this table is **ignored**.

| `type` | Extra fields | Behaviour |
|---|---|---|
| `view_on_map` | exactly one of `vendor_id`, `poi_id`, `zone_id` | switch to the Map tab, centre on the pin, open its sheet, draw the route from the current zone |
| `open_menu` | `vendor_id` | push `/food/[vendorId]` |
| `show_path` | `from_zone_id`, `to_zone_id`, `path_zone_ids` | Map tab + route polyline |
| `report_queue` | `vendor_id` | open ReportQueueSheet (user still taps a bucket) |
| `open_transport` | `route_id` | push `/transport` scrolled to that route |
| `save_plan` | none | `api.savePlan({title, items})` with the card's own `title` and `items` → `POST /api/v1/plans`. On success toast "Saved to My Plan" and store `sf:v1:plan:<persona>`. |
| `open_wallet` | none | switch to the Wallet tab |
| `open_emergency` | none | push `/emergency` |
| `call_112` | none | confirm sheet `Call 112?` → only on confirm `Linking.openURL('tel:112')`. **Never auto-dial.** |
| `set_mode` | `mode` | switch the segmented control |

## 5. Modes

| Mode | Online | Offline (forced or network down) |
|---|---|---|
| Copilot | chips + text + mic → `/ai/chat` or `/ai/voice` | **Offline Smart Finder form** replaces chat (5.1). Mic unmounted. |
| Planner | same endpoints, `mode: "planner"`. The response holds a `plan` card | the saved plan read-only (`sf:v1:plan:<persona>`), or "Planner needs a connection" |
| Emergency | pinned card + chips + text → `/ai/chat` with `mode: "emergency"` (rules parser only, never the LLM) → one `safety` card + reply. Mic hidden. | pinned card + the full Emergency screen. Unchanged, needs no network. |

### 5.1 Offline Smart Finder (`services/offline/smartFinder.ts`, §7.3)

A form instead of chat: group-size stepper (default persona `default_group_size`) · budget field (lei → bani) · dietary chips · optional deadline minutes + destination zone picker · `Find food`. It calls `foodFilter.solveGroup()` with: routed load = 0 everywhere, no near-tie hash (plain sort), no recommendation event, every card gets warning `offline_cached_queues` with `HH:MM` = `sf:v1:live_saved_at` in festival-local time. Results render with the same `FoodOptionCard`. Spacing: form rows `48` high, gap `12`.

### 5.2 Emergency pinned card + Emergency screen (`app/emergency.tsx`)

Built **on the phone from the pack**, needs no network (§6.8):

| Element | Source |
|---|---|
| Nearest First Aid | `pack.pois` with `category = 'first_aid'`, smallest `route(zone, poi.zone_id).walking_minutes` |
| Nearest Security | same with `security` |
| Primary action | `Call 112` → confirm sheet, never auto-dial |
| Secondary | `Show path` to the nearest First Aid |
| Text | template `emergency.pinned` (RO/EN by persona language): "For anything life-threatening call 112 now. Nearest First Aid: {name}, a {minutes} min walk." |
| Emergency screen | the pinned card + every entry of `pack.safety_guidance` (title / body in persona language, `source`), + the disclaimer `General guidance, not medical advice. StageFlow does not contact emergency services for you.` |

No diagnosis, no dosage advice, never claim help was dispatched.

## 6. View model

`mobile/selectors/ai.ts`. The screen renders `ExchangeVM[]` and never touches raw JSON:

```ts
export interface ExchangeVM {
  id: string;                       // request_id or a local id
  userText: string;                 // typed text, chip text or transcript
  source: 'text' | 'chip' | 'voice';
  status: 'pending' | 'done' | 'error';
  reply: string | null;
  constraintChips: string[];        // already formatted labels
  cards: CardVM[];                  // discriminated union on `type`, 1:1 with §6.6
  skippedSurgingLine: string | null;
  actions: SafeAction[];
  errorMessage: string | null;      // from the error envelope (§5.8)
}
export type CardVM = FoodOptionVM | RouteVM | NowPlayingVM | PerformanceVM | TransportVM | OfferVM
  | QueueStatusVM | PoiVM | SafetyVM | WalletSummaryVM | NoticeVM | PlanVM;
```

Each `*VM` maps one `results[]` item. Put formatting (money, `HH:MM` in `Europe/Bucharest`, minutes) in the selector, not in components. `formatRon`: `46.40 RON`, whole amounts `12 RON` (§2.4).

## 7. States and errors

| Case | Behaviour |
|---|---|
| Waiting | typing indicator in the conversation, inputs disabled |
| HTTP error | the exchange shows `error.message` from the envelope (§5.8) + `Retry`, plus the error haptic (§2.7) |
| Timeout (9 s / 12 s) | "Taking too long — tap a suggestion" + chips stay usable |
| LLM failure on the server | still `200` with deterministic content. Nothing special on the phone. |
| `results: []` with `near_misses` (food) | the reply explains it. Render near-miss cards with their `near_miss` note (`over by 4 RON` / `late by 3 min`) |
| `400 audio_invalid` | toast `Voice unavailable — type or tap a prompt.` |
| Offline | see §5. Voice and chat throw `offline_unavailable` → toast `You're offline — this needs a connection.` |

## 8. Mock → live

Endpoint keys `aiChat`, `aiVoice`, `plans`. Fixtures: `ai_chat_demo.json` (group chip), `ai_voice_demo.json` (solo, after surge + offer), `food_search_demo.json` (parity for `solveGroup`). Mock mode returns a fixture after 400 ms. Pick by chip id: the group chip gets `ai_chat_demo.json`, any other text gets `ai_voice_demo.json` with its `transcript` replaced by the text. Mock `save_plan` returns `{is_demo: true, plan: {...request, id, persona_id, created_at, updated_at}}`. Build card components against the §6.6 examples first (every card type has one complete example there). **Darius's AI backend is late, so stay on mocks for `aiChat` / `aiVoice` until the Lead says the endpoint is live.**

## 9. Acceptance (demo script §8.5)

- [ ] Copilot chips show the 3 copilot texts from the pack. Switching mode swaps the chips.
- [ ] Chip `Am 12 lei, ce pot mânca?` at baseline → card **Street Burger West**, Hot Dog Clasic, **12 RON**, queue `4m`, `2 min walk`, `11 min total`, `View on Map` draws the path.
- [ ] After surge + offer (fixture `ai_voice_demo.json`) → card 1 **Veggie Lab East**, `11.20 RON` with `14 RON` struck, queue `2m`, `10 min total`. Card 2 Langoș Simplu with the `Allergens unverified` warning. The skipped line mentions Street Burger West at 25 min.
- [ ] Group chip (`ai_chat_demo.json`) → 3 × Toast cu Halloumi + 1 × Bowl Hummus & Falafel, **46.40 RON**, `10 min total`, `Eat there · 1 min spare`. Constraint chips `4 people · 1 vegan · 60 RON · 25 min · → Nibiru Arena`. Live (not the fixture) this is a near-tie with Wrap & Roll West (4 × Wrap Falafel, `56 RON`, `9 min total`, `2 min spare`), so either card may come first (§8.5).
- [ ] Never more than 2 food cards. No horizontal scroll.
- [ ] Mic: hold → record → release → transcript bubble. Tapping < 600 ms does nothing. Leaving the tab mid-recording discards the clip without a crash.
- [ ] Emergency mode: pinned card shows **Medical Tent North-West · 4 min** from Central Plaza, `Call 112` asks for confirmation, mic hidden. Works with Offline on.
- [ ] Offline Copilot shows the Smart Finder form. Results carry `Queue data from HH:MM — load balancing paused offline.`
- [ ] `save_plan` on a plan card → toast. Wallet → My Plan shows it.
