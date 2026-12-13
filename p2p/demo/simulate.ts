/**
 * Festival simulation: Wi-Fi and mobile data are down at NIBIRU, phones only talk
 * to the phones near them. People walk between zones along the real walkways
 * (`zone_edges` from the festival pack), which is how news crosses the park.
 *
 *   npm run simulate                      # 60 phones, 30 minutes
 *   npm run simulate -- --phones 120 --minutes 45 --seed 9 --range 3
 */
import { parseArgs } from 'node:util';
import { broadcastToAction, createPackValidator, describeSos, meshStateOptionsFromPack, mergeQueues } from '../src/bridge/app.ts';
import { joinGroup } from '../src/group.ts';
import { createIdentity } from '../src/identity.ts';
import { MeshNode } from '../src/node.ts';
import { loadFixturePack } from '../src/node/pack.ts';
import { MemoryNetwork, seededRandom } from '../src/transports/memory.ts';
import { envelopeId } from '../src/types.ts';

const { values: args } = parseArgs({
  options: {
    phones: { type: 'string', default: '60' },
    minutes: { type: 'string', default: '30' },
    seed: { type: 'string', default: '2027' },
    range: { type: 'string', default: '3' }, // phones in range of each phone inside a zone
    move: { type: 'string', default: '0.12' }, // chance per minute that someone starts walking
  },
});
const PHONES = Number(args.phones);
const MINUTES = Number(args.minutes);
const RANGE = Number(args.range);
const MOVE = Number(args.move);
const random = seededRandom(Number(args.seed));
const pick = <T>(xs: readonly T[]): T => xs[Math.floor(random() * xs.length)]!;

const pack = loadFixturePack();
const zoneName = new Map(pack.zones.map((z) => [z.id, z.name]));
const adjacency = new Map<string, { to: string; minutes: number; edge: string }[]>();
for (const e of pack.zone_edges) {
  adjacency.set(e.from_zone_id, [...(adjacency.get(e.from_zone_id) ?? []), { to: e.to_zone_id, minutes: e.walking_minutes, edge: e.id }]);
  adjacency.set(e.to_zone_id, [...(adjacency.get(e.to_zone_id) ?? []), { to: e.from_zone_id, minutes: e.walking_minutes, edge: e.id }]);
}

// ------------------------------------------------------------------ setup

let t = Date.parse('2027-07-10T22:00:00Z');
const now = () => t;
const net = new MemoryNetwork({ loss: 0.05, seed: Number(args.seed) });

interface Phone {
  name: string;
  node: MeshNode;
  zone: string | null;
  walk: { edge: string; to: string; left: number } | null;
}

const organizer = await createIdentity();
const phones: Phone[] = [];
for (let i = 0; i < PHONES; i++) {
  const isSteward = i === 0;
  const { identity } = isSteward ? organizer : await createIdentity();
  const name = isSteward ? 'steward' : `phone${String(i).padStart(3, '0')}`;
  const node = new MeshNode({
    identity,
    transport: net.transport(name),
    state: meshStateOptionsFromPack(pack),
    validate: createPackValidator(pack),
    trustedBroadcasters: [organizer.identity.peerId],
    now,
  });
  await node.start();
  const zone = isSteward ? 'first_aid_north' : pick(pack.zones.filter((z) => z.id !== 'shuttle_hub')).id;
  phones.push({ name, node, zone, walk: null });
}

// ------------------------------------------------------------------ radio

/** Who is in range of whom this minute: a few phones in the same zone, and people on the same walkway. */
function desiredLinks(): Set<string> {
  const groups = new Map<string, Phone[]>();
  for (const p of phones) {
    const where = p.zone ?? `edge:${p.walk!.edge}`;
    groups.set(where, [...(groups.get(where) ?? []), p]);
  }
  const links = new Set<string>();
  const key = (a: string, b: string) => (a < b ? `${a}|${b}` : `${b}|${a}`);
  for (const members of groups.values()) {
    const shuffled = [...members].sort(() => random() - 0.5);
    for (let i = 0; i < shuffled.length; i++) {
      for (let k = 1; k <= Math.ceil(RANGE / 2) && i + k < shuffled.length; k++) {
        links.add(key(shuffled[i]!.name, shuffled[i + k]!.name));
      }
    }
  }
  return links;
}

let current = new Set<string>();
function rewire(): void {
  const next = desiredLinks();
  for (const l of current) if (!next.has(l)) net.disconnect(...(l.split('|') as [string, string]));
  for (const l of next) if (!current.has(l)) net.connect(...(l.split('|') as [string, string]));
  current = next;
}

function walk(): void {
  for (const p of phones) {
    if (p.walk) {
      if (--p.walk.left <= 0) {
        p.zone = p.walk.to;
        p.walk = null;
      }
    } else if (p.name !== 'steward' && random() < MOVE) {
      const route = pick(adjacency.get(p.zone!) ?? []);
      if (route) {
        p.walk = { edge: route.edge, to: route.to, left: route.minutes };
        p.zone = null;
      }
    }
  }
}

// ------------------------------------------------------------------ scenario

interface Tracked {
  label: string;
  id: string;
  at: number;
  reached: Map<number, number>;
}
const tracked: Tracked[] = [];
const track = (label: string, env: { origin: string; seq: number }, minute: number) =>
  tracked.push({ label, id: envelopeId(env), at: minute, reached: new Map() });

const holders = (id: string) => phones.filter((p) => p.node.holds(id)).length;

const friends = await joinGroup('NIBIR-U2027');
const friendPhones = [phones[5]!, phones[17]!, phones[33 % PHONES]!];
const friendNames = ['Ana', 'Ion', 'Maria'];

/** Someone standing at the west food court reports the burger queue (a different person each time). */
const reporters = new Set<string>();
async function reportBurger(minute: number, bucket: '20+' | '10-20'): Promise<void> {
  const p =
    phones.find((x) => x.zone === 'food_west' && x.name !== 'steward' && !reporters.has(x.name)) ??
    phones.find((x) => x.name !== 'steward' && !reporters.has(x.name))!;
  reporters.add(p.name);
  const env = await p.node.publish('queue', { vendor_id: 'street_burger_west', bucket });
  track(`Queue report #${reporters.size}: Street Burger West ${bucket} (from ${zoneName.get(p.zone ?? '') ?? 'a walkway'})`, env, minute);
}

const scenario: Partial<Record<number, () => Promise<void>>> = {
  1: () => reportBurger(1, '20+'),
  14: () => reportBurger(14, '20+'),
  22: () => reportBurger(22, '10-20'),
  3: async () => {
    const env = await phones[0]!.node.publish('broadcast', {
      level: 'emergency',
      title: 'Crowd crush risk at Nibiru Arena',
      body: 'Do not go to the Arena. Use Gate B or the Main Entrance.',
      zone_id: 'main_stage',
      action: 'open_emergency',
      expires_at: t + 60 * 60_000,
    });
    track('Organizer emergency broadcast (steward phone, Medical Tent)', env, 3);
  },
  5: async () => {
    const p = phones.find((x) => x.zone === 'main_stage') ?? phones[2]!;
    const env = await p.node.publish('sos', { zone_id: p.zone ?? 'main_stage', topic: 'medical', note: 'person down by the barrier' });
    track('SOS medical at Nibiru Arena', env, 5);
  },
};

async function beacons(): Promise<void> {
  for (const [i, p] of friendPhones.entries()) {
    const zone = p.zone ?? adjacency.get(p.walk!.to)?.[0]?.to ?? 'main_stage';
    try {
      await p.node.publish('beacon', await friends.seal({ name: friendNames[i]!, zone_id: p.zone ?? zone }));
    } catch {
      /* rate limits do not apply to beacons; ignore anything else */
    }
  }
}

// ------------------------------------------------------------------ run

console.log(`\nStageFlow Mesh simulation: ${PHONES} phones at NIBIRU (Costinesti), Wi-Fi down, ${MINUTES} minutes, seed ${args.seed}\n`);
console.log('min  links  phones reached per message');

for (let minute = 0; minute <= MINUTES; minute++) {
  t += 60_000;
  walk();
  rewire();
  await net.settle();
  await scenario[minute]?.();
  if (minute % 5 === 0) await beacons();
  await net.settle();

  const counts = tracked.map((m) => {
    const n = holders(m.id);
    for (const pct of [50, 90, 100]) if (!m.reached.has(pct) && n * 100 >= pct * PHONES) m.reached.set(pct, minute);
    return n;
  });
  if (minute <= 12 || minute % 5 === 0) {
    const cells = counts.map((n) => `${String(n).padStart(3)}/${PHONES}`).join('   ');
    console.log(`${String(minute).padStart(3)}  ${String(current.size).padStart(5)}  ${cells}`);
  }
}

console.log('\nTime to reach the crowd (minutes after it was sent):');
for (const m of tracked) {
  const fmt = (pct: number) => (m.reached.has(pct) ? `${m.reached.get(pct)! - m.at} min` : 'not yet');
  console.log(`  ${m.label}\n    50%: ${fmt(50)}   90%: ${fmt(90)}   100%: ${fmt(100)}   holders: ${holders(m.id)}/${PHONES}`);
}

// What one phone at the east food court shows, through the app bridge (no server reachable).
const viewer = phones.find((p) => p.zone === 'food_east') ?? phones[PHONES - 1]!;
const merged = mergeQueues(pack, null, viewer.node.state.queueEstimates(), t);
const burger = merged.find((q) => q.vendor_id === 'street_burger_west')!;
console.log(`\nWhat ${viewer.name} (${zoneName.get(viewer.zone ?? '') ?? 'walking'}) shows with no server:`);
console.log(`  Street Burger West: ${burger.estimated_minutes} min, ${burger.level}, from ${burger.delivered_by} (${burger.sample_size} report(s), ${burger.confidence} confidence)`);
for (const b of viewer.node.state.activeBroadcasts()) console.log(`  Action: ${JSON.stringify(broadcastToAction(b))}`);
for (const s of viewer.node.state.activeSos()) console.log(`  SOS card: ${describeSos(s, pack)}`);
const sealed = viewer.node.state.beaconsForGroup(friends.tag).length;
console.log(`  Carrying ${sealed} sealed friend beacon(s) for a group it is not in (cannot read them)`);

const ana = friendPhones[0]!;
const found = await Promise.all(ana.node.state.beaconsForGroup(friends.tag).map((b) => friends.open(b.body)));
console.log(`\nAna's friends map: ${found.filter(Boolean).map((f) => `${f!.name} @ ${zoneName.get(f!.zone_id) ?? f!.zone_id}`).join(', ')}`);

const total = phones.reduce(
  (acc, p) => ({ relayed: acc.relayed + p.node.stats.relayed, dup: acc.dup + p.node.stats.duplicates, rej: acc.rej + p.node.stats.rejected }),
  { relayed: 0, dup: 0, rej: 0 },
);
console.log(
  `\nRadio: ${net.framesSent} frames, ${(net.bytesSent / 1024).toFixed(0)} KB, ${net.framesLost} lost (5% loss), ` +
    `${total.relayed} relays, ${total.dup} duplicates dropped, ${total.rej} rejected\n`,
);
