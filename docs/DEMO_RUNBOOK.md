# Demo Runbook — STAGEFLOW (3-Minute Stage Script)

> Source of truth: `MAP.md §8.5`. Keep total runtime within 3:00.

## Setup (T − 10 min)
1. **Laptop:** Organizer Web panel open in browser.
2. **Phone A (Primary, mirrored to projector):** StageFlow in Expo Go, persona **Andrei Popa**, zone **Central Plaza**, Do Not Disturb ON, brightness max, connected to team hotspot (not venue Wi-Fi).
3. **Phone B (Spare):** Identical setup on team hotspot.
4. **Phone C (Last-resort offline/mock fallback):** Prepared in mock mode (`EXPO_PUBLIC_USE_MOCKS=true`).
5. **Reset:** Press **Reset Demo State** in Organizer Web (or run `supabase/seed/0003_reset_baseline.sql` if the endpoint fails). Confirm clock reads **Sat 01:20** and all queues are baseline.
6. **Backup:** Screen-capture backup video open and ready on the laptop.

---

## Live Script (3:00)

| Time | Who | Action | What the audience sees |
|---|---|---|---|
| **0:00–0:20** | Speaker | *"It's 01:20 on festival night. The network is choking, you have 12 lei and KRONOS 808 starts in 25 minutes."* | Live tab: Now Playing strip, hero countdown `25 min` to KRONOS 808, `2 min` walk. |
| **0:20–0:45** | Phone | AI tab → tap chip `Am 12 lei, ce pot mânca?` → tap `View on Map`. | Card: **Street Burger West**, Hot Dog Clasic, `12 RON`, queue `4m`, `2 min walk`, `11 min total`. Lime path on the map. |
| **0:45–1:15** | Organizer | Toggle **Surge** on **Street Burger West** (25 min). Then **Flash −20%** on **Veggie Lab East**. | Within ~5 s: burger pin turns crimson `25m`; `⚡` badge appears on Veggie Lab; Live tab banner shows the offer. |
| **1:15–1:45** | Phone | Hold the mic and say `Am 12 lei, ce pot mânca?` *(if transcript is wrong after 4 s, tap the chip)*. | Card 1: **Veggie Lab East**, Toast cu Halloumi, `11.20 RON` struck from `14 RON`, queue `2m`, `10 min total`; reply says it skipped Street Burger West. Card 2: **Langoș Simplu** with amber `Allergens unverified` badge. |
| **1:45–2:15** | Phone | Tap chip `Suntem 4, un vegan, avem 60 lei și 25 minute până la concert, unde mâncăm?` | Card: `3 × Toast cu Halloumi + 1 × Bowl Hummus & Falafel`, `46.40 RON`, `10 min total`, at Nibiru Arena with `1 min` to spare. Near-tie: **Wrap & Roll West** (4 × Wrap Falafel, `56 RON`, `9 min total`, `2 min` to spare) may come first instead, depending on the minute of the tap (`MAP.md §6.4` step 4); both are correct. Speaker: *"Every number here is computed in Python. The model only understood the sentence."* |
| **2:15–2:35** | Organizer | Press **Simulate 40 groups asking**. | Load bars fill across **Wrap & Roll West**, **Pizza la Felie East**, and **Veggie Lab East**; every stand stays below 15 min; Street Burger West gets none. Speaker: *"We spread the crowd instead of moving the queue."* |
| **2:35–2:50** | Phone | Flip header **Offline** pill → open Map → path to First Aid → open Emergency. | Amber offline banner; path still draws; menu still opens; `Call 112` card is there. |
| **2:50–3:00** | Speaker | *"StageFlow. Own the night. Skip the chaos."* | Live tab. |

*(If `Simulate 40 groups` was cut at H14, replace 2:15–2:35 by pointing to the AI-routed load bar next to Veggie Lab East after the two requests.)*

---

## Failure Ladder (Decide in < 5 s, Keep Talking)

| Symptom | Move |
|---|---|
| Voice transcript wrong or slow | Tap the chip immediately. Chips never call the LLM. |
| AI reply takes > 3 s | Keep narrating; the 6 s wall guarantees a deterministic answer. |
| Phone shows `No connection` | Switch immediately to Phone B on the hotspot. |
| Organizer action not visible after 8 s | Pull to refresh on the phone (forces a poll); if still missing, trigger the action again. |
| Backend down | Switch to Phone C in mock mode: long-press the `STAGEFLOW` logo to load `live_state_surge.json`, continue with chips. |
| Everything down | Play the backup video and narrate live over it. |

---

## Rehearsal Log (H20–H23)

| Run # | Time (Local) | Total Duration | Reset Clean? | Notes / Issues Found |
|---|---|---|---|---|
| 1 (H16) | — | — | [ ] | |
| 2 (H20) | — | — | [ ] | |
| 3 (H21) | — | — | [ ] | |
| 4 (H22) | — | — | [ ] | Backup video recorded after clean run |
