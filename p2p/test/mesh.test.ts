import assert from 'node:assert/strict';
import { test } from 'node:test';
import { encodeFrame } from '../src/codec.ts';
import { MeshState } from '../src/state.ts';
import { MemoryNetwork, seededRandom } from '../src/transports/memory.ts';
import type { AnyEnvelope } from '../src/types.ts';
import { meshStateOptionsFromPack } from '../src/bridge/app.ts';
import { fakeClock, line, makeNode, pack } from './helpers.ts';

const MIN = 60_000;

/** A transport that only listens and lets the test inject raw frames. */
async function rogue(net: MemoryNetwork, address: string) {
  const t = net.transport(address);
  const received: Uint8Array[] = [];
  await t.start({ frame: (_l, b) => void received.push(b), up: () => undefined, down: () => undefined });
  return { t, received };
}

test('a queue report hops across a line of phones', async () => {
  const net = new MemoryNetwork();
  const nodes = await line(net, 5);
  const env = await nodes[0]!.publish('queue', { vendor_id: 'street_burger_west', bucket: '20+' });
  await net.settle();

  for (const node of nodes) {
    const est = node.state.queueEstimates().find((e) => e.vendor_id === 'street_burger_west');
    assert.equal(est?.minutes, pack.constants.bucket_minutes['20+']);
  }
  assert.equal(nodes[4]!.stats.accepted, 1);
  assert.equal(env.hops, 0);
});

test('TTL limits how far a message floods', async () => {
  const net = new MemoryNetwork();
  const nodes = await line(net, 5);
  await nodes[0]!.publish('queue', { vendor_id: 'wrap_roll_west', bucket: '5-10' }, 2);
  await net.settle();
  const got = nodes.map((n) => n.state.queueEstimates().length);
  assert.deepEqual(got, [1, 1, 1, 0, 0]);
});

test('each message is applied once even when it arrives on several links', async () => {
  const net = new MemoryNetwork();
  const [a, b, c, d] = await line(net, 4);
  net.connect('n0', 'n2');
  net.connect('n1', 'n3');
  net.connect('n0', 'n3');
  await net.settle();
  await a!.publish('sos', { zone_id: 'main_stage', topic: 'medical', note: 'person fainted near barrier' });
  await net.settle();
  for (const n of [a, b, c, d]) assert.equal(n!.state.activeSos().length, 1);
  assert.ok(b!.stats.duplicates + c!.stats.duplicates + d!.stats.duplicates > 0);
  assert.equal(d!.stats.accepted, 1);
});

test('forged and tampered messages are dropped, and cannot block the real one', async () => {
  const net = new MemoryNetwork();
  const [author, victim] = await line(net, 2);
  const evil = await rogue(net, 'evil');
  net.connect('evil', 'n1');
  await net.settle();

  // The rogue phone holds the real envelope first (it is in range of the author too).
  net.connect('evil', 'n0');
  net.disconnect('n0', 'n1');
  await net.settle();
  const real = await author!.publish('queue', { vendor_id: 'veggie_lab_east', bucket: '0-5' });
  await net.settle();

  const tampered: AnyEnvelope = { ...real, body: { vendor_id: 'veggie_lab_east', bucket: '20+' } };
  const badSig: AnyEnvelope = { ...real, sig: real.sig.slice(0, -4) + 'AAAA' };
  const stolenId: AnyEnvelope = { ...real, origin: 'aaaaaaaaaaaaaaaa' };
  for (const e of [tampered, badSig, stolenId]) evil.t.send('n1', encodeFrame({ t: 'env', e }));
  await net.settle();
  assert.equal(victim!.state.queueEstimates().length, 0);
  assert.equal(victim!.stats.rejected, 3);

  // The genuine envelope still gets through afterwards.
  evil.t.send('n1', encodeFrame({ t: 'env', e: real }));
  await net.settle();
  assert.equal(victim!.state.queueEstimates()[0]?.minutes, pack.constants.bucket_minutes['0-5']);
});

test('only trusted organizer phones can broadcast', async () => {
  const net = new MemoryNetwork();
  const organizer = await makeNode(net, 'org');
  const attendee = await makeNode(net, 'att', { trustedBroadcasters: [organizer.peerId] });
  const prankster = await makeNode(net, 'prank', { trustedBroadcasters: [organizer.peerId] });
  net.connect('org', 'att');
  net.connect('prank', 'att');
  await net.settle();
  organizer.trust(organizer.peerId);
  prankster.trust(prankster.peerId); // a prankster can trust themself, nobody else does

  const body = { level: 'emergency' as const, title: 'Evacuate Arena', body: 'Use Gate B.', zone_id: 'main_stage', action: 'open_emergency' as const, expires_at: Date.now() + 30 * MIN };
  await prankster.publish('broadcast', { ...body, title: 'Fake evacuation' });
  await organizer.publish('broadcast', body);
  await net.settle();
  const shown = attendee.state.activeBroadcasts();
  assert.equal(shown.length, 1);
  assert.equal(shown[0]!.title, 'Evacuate Arena');
});

test('festival data check: unknown stands and zones are refused', async () => {
  const net = new MemoryNetwork();
  const node = await makeNode(net, 'a');
  await assert.rejects(node.publish('queue', { vendor_id: 'not_a_stand', bucket: '0-5' }), /app:unknown_vendor/);
  await assert.rejects(node.publish('sos', { zone_id: 'atlantis', topic: 'other' }), /app:unknown_zone/);
  await assert.rejects(node.publish('queue', { vendor_id: 'street_burger_west', bucket: '99' as never }), /bad_bucket/);
});

test('one report per stand per 10 minutes, like POST /queues/report', async () => {
  const clock = fakeClock();
  const net = new MemoryNetwork();
  const [a, b] = await line(net, 2, { now: clock.now });
  await a!.publish('queue', { vendor_id: 'mici_grill_east', bucket: '10-20' });
  await assert.rejects(a!.publish('queue', { vendor_id: 'mici_grill_east', bucket: '20+' }), /rate_limited/);
  await a!.publish('queue', { vendor_id: 'pizza_felie_east', bucket: '0-5' }); // another stand is fine
  clock.advance(11 * MIN);
  await a!.publish('queue', { vendor_id: 'mici_grill_east', bucket: '20+' });
  await net.settle();
  const est = b!.state.queueEstimates().find((e) => e.vendor_id === 'mici_grill_east');
  assert.equal(est?.minutes, pack.constants.bucket_minutes['20+']);
  assert.equal(est?.sample_size, 1);
});

test('store-carry-forward: a phone walking between two groups carries the news', async () => {
  const net = new MemoryNetwork();
  const stage = await makeNode(net, 'stage');
  const walker = await makeNode(net, 'walker');
  const food = await makeNode(net, 'food');
  net.connect('stage', 'walker');
  await net.settle();
  await stage.publish('queue', { vendor_id: 'bar_val_east', bucket: '20+' });
  await net.settle();
  assert.equal(food.state.queueEstimates().length, 0);

  net.disconnect('stage', 'walker'); // walks away from the stage...
  net.connect('walker', 'food'); // ...and reaches the food court
  await net.settle();
  assert.equal(food.state.queueEstimates()[0]?.vendor_id, 'bar_val_east');
});

test('a lossy network still converges after phones meet again', async () => {
  const net = new MemoryNetwork({ loss: 0.4, seed: 7 });
  const nodes = await line(net, 4);
  for (let i = 0; i < 4; i++) {
    await nodes[i]!.publish('queue', { vendor_id: pack.vendors[i]!.id, bucket: '5-10' });
  }
  await net.settle();
  for (let round = 0; round < 10; round++) {
    for (let i = 0; i + 1 < 4; i++) {
      net.disconnect(`n${i}`, `n${i + 1}`);
      net.connect(`n${i}`, `n${i + 1}`);
    }
    await net.settle();
  }
  const prints = new Set(nodes.map((n) => n.state.fingerprint()));
  assert.equal(prints.size, 1);
  assert.equal(nodes[0]!.state.queueEstimates().length, 4);
});

test('replicated state is the same whatever order messages arrive in', async () => {
  const clock = fakeClock();
  const net = new MemoryNetwork();
  const authors = await Promise.all([0, 1, 2, 3, 4].map((i) => makeNode(net, `p${i}`, { now: clock.now })));
  const envs: AnyEnvelope[] = [];
  for (const [i, a] of authors.entries()) {
    envs.push(await a.publish('queue', { vendor_id: 'langos_mare_east', bucket: (['0-5', '5-10', '10-20', '20+', '20+'] as const)[i]! }));
    envs.push(await a.publish('sos', { zone_id: 'food_east', topic: 'other' }));
    clock.advance(MIN);
  }
  const random = seededRandom(42);
  const prints = new Set<string>();
  const medians = new Set<number>();
  for (let trial = 0; trial < 20; trial++) {
    const shuffled = [...envs].sort(() => random() - 0.5);
    const state = new MeshState({ ...meshStateOptionsFromPack(pack), now: clock.now });
    for (const e of [...shuffled, ...shuffled]) state.apply(e); // duplicates too
    prints.add(state.fingerprint());
    medians.add(state.queueEstimates()[0]!.minutes);
  }
  assert.equal(prints.size, 1);
  assert.deepEqual([...medians], [pack.constants.bucket_minutes['10-20']]);
});

test('one loud phone cannot move the queue estimate on its own', async () => {
  const clock = fakeClock();
  const net = new MemoryNetwork();
  const honest = await Promise.all([0, 1, 2].map((i) => makeNode(net, `h${i}`, { now: clock.now })));
  const loud = await makeNode(net, 'loud', { now: clock.now });
  const listener = await makeNode(net, 'ear', { now: clock.now });
  for (const n of ['h0', 'h1', 'h2', 'loud']) net.connect(n, 'ear');
  await net.settle();
  for (const h of honest) await h.publish('queue', { vendor_id: 'gelato_tent', bucket: '0-5' });
  await loud.publish('queue', { vendor_id: 'gelato_tent', bucket: '20+' });
  await net.settle();
  const est = listener.state.queueEstimates()[0]!;
  assert.equal(est.sample_size, 4);
  assert.equal(est.minutes, pack.constants.bucket_minutes['0-5']);
  assert.equal(est.confidence, 'high');
});

test('stale queue reports stop counting after the window', async () => {
  const clock = fakeClock();
  const net = new MemoryNetwork();
  const [a, b] = await line(net, 2, { now: clock.now });
  await a!.publish('queue', { vendor_id: 'espresso_poarta', bucket: '10-20' });
  await net.settle();
  assert.equal(b!.state.queueEstimates().length, 1);
  clock.advance(21 * MIN);
  assert.equal(b!.state.queueEstimates().length, 0);
});

test('friend beacons travel through strangers who cannot read them', async () => {
  const { joinGroup } = await import('../src/group.ts');
  const net = new MemoryNetwork();
  const [ana, stranger, ion] = await line(net, 3);
  const group = await joinGroup('NIBIR-U2027');
  await ana!.publish('beacon', await group.seal({ name: 'Ana', zone_id: 'electronic_tent' }));
  await net.settle();

  const atIon = ion!.state.beaconsForGroup(group.tag);
  assert.equal(atIon.length, 1);
  assert.deepEqual(await group.open(atIon[0]!.body), { name: 'Ana', zone_id: 'electronic_tent' });

  const other = await joinGroup('OTHER-GROUP');
  const atStranger = stranger!.state.beaconsForGroup(group.tag);
  assert.equal(await other.open(atStranger[0]!.body), null);
});
