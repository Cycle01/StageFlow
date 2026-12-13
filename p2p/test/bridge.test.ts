import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { test } from 'node:test';
import { broadcastToAction, describeSos, levelFor, mergeQueues, type ServerLive } from '../src/bridge/app.ts';
import { FIXTURES_DIR } from '../src/node/pack.ts';
import type { QueueEstimate } from '../src/state.ts';
import { pack, START } from './helpers.ts';

const live = JSON.parse(readFileSync(resolve(FIXTURES_DIR, 'live_state.json'), 'utf8')) as { vendors: ServerLive['vendors'] };

test('queue levels use the same thresholds as the fixtures', () => {
  for (const v of live.vendors) {
    if (v.estimated_minutes === null) continue;
    assert.equal(levelFor(v.estimated_minutes, pack), v.level, v.vendor_id);
  }
});

const meshReport = (vendor_id: string, minutes: number, at: number): QueueEstimate => ({
  vendor_id,
  minutes,
  sample_size: 3,
  confidence: 'medium',
  newest_at: at,
});

test('offline: mesh reports fill in when /live-state is stale', () => {
  const server: ServerLive = { vendors: live.vendors, fetched_at: START - 10 * 60_000 };
  const merged = mergeQueues(pack, server, [meshReport('street_burger_west', 25, START - 60_000)], START);
  const burger = merged.find((q) => q.vendor_id === 'street_burger_west')!;
  assert.equal(burger.delivered_by, 'mesh');
  assert.equal(burger.level, 'surge');
  assert.equal(burger.source, 'crowd');
  assert.equal(merged.length, pack.vendors.length);
  assert.equal(merged.find((q) => q.vendor_id === 'wrap_roll_west')!.delivered_by, 'server');
});

test('online: fresh baseline from the server loses to newer crowd reports nearby', () => {
  const server: ServerLive = { vendors: live.vendors, fetched_at: START - 5_000 };
  const merged = mergeQueues(pack, server, [meshReport('street_burger_west', 25, START - 30_000)], START);
  assert.equal(merged.find((q) => q.vendor_id === 'street_burger_west')!.delivered_by, 'mesh');
});

test('online: fresher server crowd data wins over older mesh data', () => {
  const vendors = live.vendors.map((v) =>
    v.vendor_id === 'street_burger_west'
      ? { ...v, source: 'crowd' as const, estimated_minutes: 8, updated_at: new Date(START - 10_000).toISOString() }
      : v,
  );
  const merged = mergeQueues(pack, { vendors, fetched_at: START - 5_000 }, [meshReport('street_burger_west', 25, START - 5 * 60_000)], START);
  const burger = merged.find((q) => q.vendor_id === 'street_burger_west')!;
  assert.equal(burger.delivered_by, 'server');
  assert.equal(burger.estimated_minutes, 8);
});

test('an organizer override always wins', () => {
  const vendors = live.vendors.map((v) =>
    v.vendor_id === 'veggie_lab_east' ? { ...v, source: 'organizer_override' as const, estimated_minutes: 25, level: 'surge' as const } : v,
  );
  const merged = mergeQueues(pack, { vendors, fetched_at: START - 3600_000 }, [meshReport('veggie_lab_east', 3, START)], START);
  assert.equal(merged.find((q) => q.vendor_id === 'veggie_lab_east')!.source, 'organizer_override');
});

test('no server and no mesh: the pack baseline is shown', () => {
  const merged = mergeQueues(pack, null, [], START);
  const first = merged[0]!;
  assert.equal(first.delivered_by, 'pack');
  assert.equal(first.estimated_minutes, pack.vendors[0]!.baseline_queue_minutes);
});

test('emergency broadcasts map to the open_emergency action the app already handles', () => {
  const base = { id: 'x:1', origin: 'x', at: START, title: 'Evacuate', body: 'Use Gate B', expires_at: START + 1 };
  assert.deepEqual(broadcastToAction({ ...base, level: 'emergency', zone_id: 'main_stage' }), {
    type: 'open_emergency',
    zone_id: 'main_stage',
    title: 'Evacuate',
    body: 'Use Gate B',
  });
  assert.equal(broadcastToAction({ ...base, level: 'info' }).type, 'show_news');
});

test('SOS cards use the festival zone names', () => {
  const line = describeSos({ id: 'x:1', origin: 'x', at: START, hops: 2, zone_id: 'main_stage', topic: 'medical' }, pack);
  assert.equal(line, `Medical help needed at ${pack.zones.find((z) => z.id === 'main_stage')!.name} (2 hops away)`);
});
