/**
 * Real peer-to-peer over the local network: run it on two or more laptops (or
 * terminals) on the same Wi-Fi or phone hotspot. No internet, no server.
 *
 *   npm run lan -- --name Ana --zone food_west --group NIBIR-U2027
 *   npm run lan -- --name Ion --zone main_stage --group NIBIR-U2027
 *   npm run lan -- --name Steward --organizer          # prints its peer id
 *   npm run lan -- --name Ana --trust <steward peer id> # accept that organizer's alerts
 *
 * Type `help` for commands. Lines can also be piped in (`wait 3` pauses).
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { createInterface } from 'node:readline';
import { parseArgs } from 'node:util';
import { broadcastToAction, createPackValidator, describeSos, meshStateOptionsFromPack, mergeQueues } from '../src/bridge/app.ts';
import { joinGroup, type Group } from '../src/group.ts';
import { createIdentity, loadIdentity, type StoredIdentity } from '../src/identity.ts';
import { MeshNode } from '../src/node.ts';
import { loadFixturePack } from '../src/node/pack.ts';
import { UdpTransport } from '../src/node/udp.ts';
import { QUEUE_BUCKETS, SOS_TOPICS, type QueueBucket, type SosTopic } from '../src/types.ts';

const { values: args } = parseArgs({
  options: {
    name: { type: 'string', default: 'phone' },
    zone: { type: 'string', default: 'hydration_central' },
    group: { type: 'string' },
    organizer: { type: 'boolean', default: false },
    trust: { type: 'string', multiple: true, default: [] },
    identity: { type: 'string' }, // file to keep this phone's key between runs
    port: { type: 'string', default: '41234' },
    linger: { type: 'string', default: '0' }, // seconds to keep running after piped input ends
  },
});

const pack = loadFixturePack();
const zoneName = (id: string) => pack.zones.find((z) => z.id === id)?.name ?? id;
let zone = args.zone!;

async function identity() {
  const file = args.identity;
  if (file && existsSync(file)) return loadIdentity(JSON.parse(readFileSync(file, 'utf8')) as StoredIdentity);
  const created = await createIdentity();
  if (file) writeFileSync(file, JSON.stringify(created.stored), { mode: 0o600 });
  return created.identity;
}

const me = await identity();
const node = new MeshNode({
  identity: me,
  transport: new UdpTransport({ discoveryPort: Number(args.port) }),
  state: meshStateOptionsFromPack(pack),
  validate: createPackValidator(pack),
  trustedBroadcasters: [...args.trust!, ...(args.organizer ? [me.peerId] : [])],
});
const group: Group | null = args.group ? await joinGroup(args.group) : null;

const say = (line: string) => console.log(`[${args.name}] ${line}`);

node.on('peer-up', ({ peer }) => say(`+ phone in range: ${peer}`));
node.on('peer-down', ({ peer }) => say(`- phone out of range: ${peer ?? '?'}`));
node.on('reject', ({ reason }) => say(`! dropped a message: ${reason}`));
node.on('change', async (env) => {
  if (env.origin === node.peerId) return;
  const via = `${env.hops} hop${env.hops === 1 ? '' : 's'}`;
  switch (env.kind) {
    case 'queue': {
      const est = node.state.queueEstimates().find((e) => e.vendor_id === env.body.vendor_id);
      const vendor = pack.vendors.find((v) => v.id === env.body.vendor_id)?.name ?? env.body.vendor_id;
      say(`queue  ${vendor}: ${env.body.bucket} reported (${via}); estimate now ${est?.minutes} min from ${est?.sample_size} person(s)`);
      break;
    }
    case 'sos':
      say(`SOS    ${describeSos(node.state.activeSos().find((s) => s.origin === env.origin)!, pack)}`);
      break;
    case 'broadcast':
      say(`ALERT  ${JSON.stringify(broadcastToAction(node.state.activeBroadcasts()[0]!))}`);
      break;
    case 'beacon': {
      const friend = group ? await group.open(env.body) : null;
      say(friend ? `friend ${friend.name} is at ${zoneName(friend.zone_id)} (${via})` : `relaying a sealed friend beacon (${via})`);
      break;
    }
  }
});

await node.start();
say(`peer id ${node.peerId} at ${zoneName(zone)}${args.organizer ? ' (organizer: others start with --trust ' + node.peerId + ')' : ''}`);
say('type `help` for commands');

const help = `commands:
  q <vendor_id> <0-5|5-10|10-20|20+>   report a queue      e.g. q street_burger_west 20+
  here <zone_id>                       move, and tell your group where you are
  sos <topic> [note]                   ask for help here   topics: ${SOS_TOPICS.join(', ')}
  alert <title> | <body>               organizer only: emergency broadcast for this zone
  state                                what this phone knows
  peers                                phones in range
  vendors | zones                      ids from the festival pack
  wait <seconds>                       pause (for piped scripts)
  quit`;

async function run(line: string): Promise<boolean> {
  const [cmd, ...rest] = line.trim().split(/\s+/);
  try {
    switch (cmd) {
      case undefined:
      case '':
        return true;
      case 'help':
        console.log(help);
        return true;
      case 'q': {
        const [vendor_id, bucket] = rest as [string, QueueBucket];
        if (!QUEUE_BUCKETS.includes(bucket)) throw new Error(`bucket must be one of ${QUEUE_BUCKETS.join(' ')}`);
        await node.publish('queue', { vendor_id, bucket });
        say(`sent queue report to ${node.neighbours().length} phone(s) in range`);
        return true;
      }
      case 'here': {
        if (rest[0]) zone = rest[0];
        if (!pack.zones.some((z) => z.id === zone)) throw new Error(`unknown zone ${zone}`);
        if (group) await node.publish('beacon', await group.seal({ name: args.name!, zone_id: zone }));
        say(`now at ${zoneName(zone)}${group ? ' (group told)' : ''}`);
        return true;
      }
      case 'sos': {
        const [topic, ...note] = rest as [SosTopic, ...string[]];
        if (!SOS_TOPICS.includes(topic)) throw new Error(`topic must be one of ${SOS_TOPICS.join(', ')}`);
        await node.publish('sos', { zone_id: zone, topic, ...(note.length ? { note: note.join(' ').slice(0, 140) } : {}) });
        say('SOS sent');
        return true;
      }
      case 'alert': {
        const [title, body] = rest.join(' ').split('|').map((s) => s.trim());
        await node.publish('broadcast', {
          level: 'emergency',
          title: title || 'Emergency',
          body: body || 'Follow the steward instructions.',
          zone_id: zone,
          action: 'open_emergency',
          expires_at: Date.now() + 60 * 60_000,
        });
        say('emergency broadcast sent');
        return true;
      }
      case 'state': {
        for (const q of mergeQueues(pack, null, node.state.queueEstimates(), Date.now()).filter((q) => q.delivered_by === 'mesh')) {
          console.log(`  queue  ${q.vendor_id}: ${q.estimated_minutes} min ${q.level} (${q.sample_size} report(s), ${q.confidence} confidence)`);
        }
        for (const s of node.state.activeSos()) console.log(`  sos    ${describeSos(s, pack)}`);
        for (const b of node.state.activeBroadcasts()) console.log(`  alert  ${b.title}: ${b.body}`);
        if (group) {
          for (const b of node.state.beaconsForGroup(group.tag)) {
            const f = await group.open(b.body);
            if (f) console.log(`  friend ${f.name} @ ${zoneName(f.zone_id)}`);
          }
        }
        console.log(`  stats  ${JSON.stringify(node.stats)}`);
        return true;
      }
      case 'peers':
        console.log(node.neighbours().map((n) => `  ${n.peer ?? '(handshaking)'} via ${n.link}`).join('\n') || '  nobody in range');
        return true;
      case 'vendors':
        console.log(pack.vendors.map((v) => `  ${v.id}  ${v.name}`).join('\n'));
        return true;
      case 'zones':
        console.log(pack.zones.map((z) => `  ${z.id}  ${z.name}`).join('\n'));
        return true;
      case 'wait':
        await new Promise((r) => setTimeout(r, Number(rest[0] ?? 1) * 1000));
        return true;
      case 'quit':
      case 'exit':
        return false;
      default:
        say(`unknown command: ${cmd} (try help)`);
        return true;
    }
  } catch (err) {
    say(`error: ${(err as Error).message}`);
    return true;
  }
}

const rl = createInterface({ input: process.stdin, terminal: process.stdin.isTTY });
const lines: string[] = [];
let busy = false;
let closed = false;

async function drain(): Promise<void> {
  if (busy) return;
  busy = true;
  while (lines.length) {
    if (!(await run(lines.shift()!))) return shutdown();
  }
  busy = false;
  if (closed) {
    await new Promise((r) => setTimeout(r, Number(args.linger) * 1000));
    await shutdown();
  }
}

async function shutdown(): Promise<void> {
  await node.stop();
  process.exit(0);
}

rl.on('line', (line) => {
  lines.push(line);
  void drain();
});
rl.on('close', () => {
  closed = true;
  if (!process.stdin.isTTY) void drain();
  else void shutdown();
});
process.on('SIGINT', () => void shutdown());
