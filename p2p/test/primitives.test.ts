import assert from 'node:assert/strict';
import { test } from 'node:test';
import { compareHlc, HybridClock, MAX_DRIFT_MS, parseHlc } from '../src/clock.ts';
import { canonicalJson, decodeFrame, encodeFrame, fromB64url, toB64url, utf8 } from '../src/codec.ts';
import { generateGroupCode, joinGroup } from '../src/group.ts';
import { createIdentity, loadIdentity, verifySignature } from '../src/identity.ts';
import { fakeClock } from './helpers.ts';

test('canonical JSON sorts keys at every level and drops undefined', () => {
  assert.equal(canonicalJson({ b: 1, a: { d: [2, { y: 1, x: 0 }], c: undefined } }), '{"a":{"d":[2,{"x":0,"y":1}]},"b":1}');
  assert.throws(() => canonicalJson({ a: Number.NaN }));
});

test('base64url round-trips every byte value', () => {
  const bytes = Uint8Array.from({ length: 256 }, (_, i) => i);
  assert.deepEqual(fromB64url(toB64url(bytes)), bytes);
  assert.throws(() => fromB64url('not/base64url+'));
});

test('frames: garbage is ignored, oversize frames are refused', () => {
  assert.equal(decodeFrame(utf8('{nope')), null);
  assert.equal(decodeFrame(utf8('{"t":"other"}')), null);
  assert.equal(decodeFrame(new Uint8Array([0xff, 0xfe])), null);
  assert.throws(() => encodeFrame({ t: 'hello', peer: 'x', summary: { pad: 'x'.repeat(9000) as unknown as number } }));
});

test('Ed25519 identity signs, verifies, detects tampering and survives a restart', async () => {
  const { identity, stored } = await createIdentity();
  const msg = utf8('queue street_burger_west 20+');
  const sig = toB64url(await identity.sign(msg));
  assert.equal(await verifySignature(identity.pub, msg, sig), true);
  assert.equal(await verifySignature(identity.pub, utf8('queue street_burger_west 0-5'), sig), false);

  const reloaded = await loadIdentity(stored);
  assert.equal(reloaded.peerId, identity.peerId);
  assert.equal(await verifySignature(identity.pub, msg, toB64url(await reloaded.sign(msg))), true);
});

test('hybrid clock is monotonic with a frozen wall clock and orders as strings', () => {
  const clock = new HybridClock('nodeA', () => 1_000);
  const a = clock.tick();
  const b = clock.tick();
  assert.ok(compareHlc(a, b) < 0);
  assert.deepEqual(parseHlc(b), { wall: 1000, counter: 1, node: 'nodeA' });
});

test('hybrid clock follows a phone that is ahead, but clamps absurd clocks', () => {
  const t = fakeClock(10_000_000);
  const clock = new HybridClock('me', t.now);
  clock.observe(`${String(10_060_000).padStart(13, '0')}.0003.other`);
  assert.deepEqual(parseHlc(clock.tick())!.wall, 10_060_000);

  const far = new HybridClock('me', t.now);
  far.observe(`${String(10_000_000 + 24 * 3600_000).padStart(13, '0')}.0000.liar`);
  assert.equal(parseHlc(far.tick())!.wall, 10_000_000 + MAX_DRIFT_MS);
});

test('friend groups: same code opens, other codes and tampering do not', async () => {
  const code = generateGroupCode();
  assert.match(code, /^[A-Z2-9]{5}-[A-Z2-9]{5}$/);
  const ana = await joinGroup(code);
  const ion = await joinGroup(code.toLowerCase().replace('-', ' '));
  const stranger = await joinGroup(generateGroupCode());
  assert.equal(ana.tag, ion.tag);

  const sealed = await ana.seal({ name: 'Ana', zone_id: 'main_stage', note: 'left of the sound desk' });
  assert.deepEqual(await ion.open(sealed), { name: 'Ana', zone_id: 'main_stage', note: 'left of the sound desk' });
  assert.equal(await stranger.open(sealed), null);
  assert.equal(await stranger.open({ ...sealed, group: stranger.tag }), null);

  const flipped = fromB64url(sealed.data);
  flipped[0]! ^= 1;
  assert.equal(await ion.open({ ...sealed, data: toB64url(flipped) }), null);
  await assert.rejects(joinGroup('abc'));
});
