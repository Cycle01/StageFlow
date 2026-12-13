# StageFlow Mesh: phone-to-phone sync when the network is gone

At a full festival the cell towers and the Wi-Fi are the first thing to collapse,
usually at the worst moment: headliner, rain, an incident at the barrier.
StageFlow already works offline from its cached festival pack. **StageFlow Mesh
keeps it live**. Phones in range pass messages to each other, and people walking
around the park carry them to the groups they reach next.

What travels between phones:

| Message | Who sends it | What the other phones do with it |
|---|---|---|
| `queue` | anyone, from the queue sheet | update that stand's queue (median of reports, one vote per person) |
| `beacon` | friends in a group | show where your friends are; strangers relay it but **cannot read it** |
| `sos` | anyone | show an SOS card ("Medical help needed at Nibiru Arena, 3 hops away") |
| `broadcast` | **organizer / steward phones only** | switch the phone to the emergency map (`open_emergency`) or show a notice |

No server, no internet and no accounts. It uses the same ids, buckets and
thresholds as the rest of StageFlow (`shared/fixtures/bootstrap.json`, `MAP.md`).

```mermaid
flowchart LR
  subgraph Phone
    UI[StageFlow app] -- publish --> N[MeshNode]
    N -- verified state --> S[MeshState CRDT]
    S -- bridge/app.ts --> UI
  end
  N <-- frames --> T{{Transport}}
  T <-- BLE / Wi-Fi Direct / hotspot UDP --> P1[phone in range]
  P1 <--> P2[phone in range]
  P2 -. walks to food court .-> P3[another group]
```

## Run it

```bash
cd p2p
npm install
npm test            # 28 tests: crypto, CRDT, gossip, TTL, forgery, rate limits, catch-up, app bridge
npm run simulate    # 60 phones walking the real NIBIRU walkways with Wi-Fi down
npm run lan -- --name Ana --zone food_west --group NIBIR-U2027
```

### Real devices on a local network

`npm run lan` is a working peer. Start it on two or more laptops on the same Wi-Fi
or phone hotspot, or in several terminals on one machine. They find each other
automatically (multicast, plus broadcast for hotspots that drop multicast) and
talk directly over UDP. Nothing leaves the local network.

```bash
npm run lan -- --name Steward --organizer --identity steward.identity.json   # prints its peer id
npm run lan -- --name Ana --zone food_west  --group NIBIR-U2027 --trust <steward id>
npm run lan -- --name Ion --zone main_stage --group NIBIR-U2027 --trust <steward id>
```

```
[Ana] sent queue report to 2 phone(s) in range
[Ion] queue  Street Burger West: 20+ reported (1 hop); estimate now 25 min from 1 person(s)
[Ion] friend Ana is at Food Corner North (1 hop)
[Steward] relaying a sealed friend beacon (1 hop)
[Ana] ALERT  {"type":"open_emergency","zone_id":"main_stage","title":"Crowd crush risk at the Arena","body":"Use Gate B"}
```

Commands: `q <vendor_id> <bucket>`, `here <zone_id>`, `sos <topic> [note]`,
`alert <title> | <body>` (organizer), `state`, `peers`, `vendors`, `zones`.

### Festival simulation

`npm run simulate` places phones in the NIBIRU zones. Phones in the same zone are in
range of a few others, people walk along the real walkways (`zone_edges`, with
their walking minutes), and 5% of radio frames are lost. One run (60 phones, seed 2027):

| Message | 50% of phones | 90% of phones | all phones |
|---|---|---|---|
| Organizer emergency broadcast | 10 min | 14 min | 17 min |
| SOS at Nibiru Arena | 11 min | 16 min | 59/60 by min 30 |
| Queue report, west food court | 6–10 min | 13–19 min | 57–59/60 |

Without the mesh, every one of those phones would have shown nothing until the
network came back. Flags: `--phones`, `--minutes`, `--seed`, `--range`, `--move`.

## How it works

**Identity and signatures.** Each phone creates an Ed25519 key pair (Web Crypto). Every
message is signed once by its author. Relays only change `ttl` and `hops`, which are
outside the signature. A phone drops anything with a bad signature, a peer id that
does not match the key, or a body changed on the way.

**Propagation.** Phones flood each new message to everyone in range, with a hop
budget per kind (queue 6, beacon 8, SOS 10, broadcast 16) and de-duplication by
`origin:seq`. When two phones meet they swap a summary (highest contiguous `seq`
per author) and send each other what is missing. So news also crosses between
groups that are never in range at the same time (store-carry-forward).

**Replicated state (CRDT).** `MeshState` gives the same result on every phone that
has seen the same messages, in any order and with duplicates. Queue reports are
last-writer-wins per author and stand. The estimate is the **median of distinct
authors** within 20 minutes, so one person spamming "20+" moves it by one vote.
SOS and broadcasts are grow-only sets with expiry. Ordering uses a **hybrid logical
clock**, so phones with wrong clocks still agree, and a clock far in the future is
clamped.

**Abuse resistance.**

- **Broadcasts.** Only peer ids in the organizer trust list can send them, so nobody in the crowd can fake an evacuation.
- **Rate limits.** One queue report per person per stand per 10 minutes (same rule as `POST /queues/report`), and at most 3 SOS per 10 minutes.
- **Seen-cache protection.** Only verified ids enter the de-duplication cache, so a forged copy cannot block the real message.
- **Malformed frames.** Frames over 8 KB are dropped, and malformed frames never throw.

**Friend privacy.** A group code (e.g. `NIBIR-U2027`, shareable as a QR) derives
an AES-256-GCM key with PBKDF2. Location beacons are sealed with it, and relaying
strangers see only an opaque group tag.

## Connection to the StageFlow app

`src/bridge/app.ts` is the contract between the mesh and the app:

| Mesh | App |
|---|---|
| `createPackValidator(pack)` | accepts only stand and zone ids that exist in the festival pack (`/bootstrap`) |
| `meshStateOptionsFromPack(pack)` | `constants.bucket_minutes`, `queue_report_cooldown_minutes` |
| `mergeQueues(pack, serverLive, mesh, now)` | returns `live_state.vendors[]` shape (`level`, `source`, `confidence`, ...) plus `delivered_by: server \| mesh \| pack` |
| `broadcastToAction(b)` | `{ type: 'open_emergency', zone_id }`, the action the AI tab and `openEmergencyMap()` already use |
| `describeSos(s, pack)` | card text with the festival's zone names |

Merge rules: an organizer override from the server always wins. Fresh server data
wins unless nearby phones have newer crowd reports. When `/live-state` is stale or
unreachable, the mesh fills in. Otherwise the pack baseline is shown.

Plugging it into the phone app touches four places in `mobile/`:

1. `services/queueSync.ts`: when a report is made, also `node.publish('queue', …)`. Reports queued while `networkDown` reach nearby phones at once.
2. `stores/live.ts`: show `mergeQueues(bundledPack, live, node.state.queueEstimates(), Date.now())` instead of the raw `/live-state` vendors.
3. `services/navigation.ts`: on a `broadcast` with `open_emergency`, call `openEmergencyMap()`.
4. A transport for phones. The `Transport` interface (`src/transport.ts`) is five methods. Options are Bluetooth LE (`react-native-ble-plx`), Android Nearby Connections, or Apple Multipeer Connectivity. All three need an Expo dev build rather than Expo Go. The core (`src/` except `src/node/`) uses only Web Crypto, with no Node APIs.

## Layout

```
p2p/
  src/
    types.ts         wire format (Envelope, Frame, message bodies)
    codec.ts         canonical JSON, base64url, frame limits
    identity.ts      Ed25519 device identity (Web Crypto)
    clock.ts         hybrid logical clock
    group.ts         friend groups: code -> AES-GCM key, sealed beacons
    state.ts         replicated state (CRDT) and queue estimates
    validate.ts      structural checks on untrusted bodies
    node.ts          MeshNode: verify, de-duplicate, apply, relay, catch-up
    transport.ts     Transport interface
    transports/memory.ts   in-memory radio (tests, simulator)
    node/udp.ts      local-network transport (multicast discovery + UDP)
    node/pack.ts     loads shared/fixtures/bootstrap.json
    bridge/app.ts    StageFlow contract: validation, live-state merge, actions
  demo/simulate.ts   festival simulation
  demo/lan.ts        interactive peer for real machines
  test/              node:test suites
```
