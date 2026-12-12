import assert from 'node:assert/strict';
import { test } from 'node:test';
import bootstrap from '../mocks/bootstrap.json';
import baseline from '../mocks/live_state.json';
import surge from '../mocks/live_state_surge.json';
import matrix from '../mocks/walking_matrix.json';
import { selectLiveTab } from '../selectors/live';
import { selectMap, selectRoute } from '../selectors/map';
import { currentMockLive, reportQueue, toggleMockSurge } from '../services/api';
import { getRouteLocal } from '../services/offline/dijkstra';
import { DEFAULT_FOOD_FILTERS, filterDirectory, vendorMenu } from '../services/offline/foodFilter';
import type { Bootstrap, LiveState } from '../types/api';

const pack = bootstrap as Bootstrap;
const live = baseline as LiveState;
const surgeLive = surge as LiveState;
const festivalNow = Date.parse(live.clock.festival_now);
const realNow = Date.parse(live.clock.server_now);
const andrei = pack.personas[0];
const sam = pack.personas[2];
const input = {
  pack, live, festivalNow, realNow, zoneId: andrei.home_zone_id,
  favorites: andrei.favorite_artist_ids, newsSeenAt: null,
};

test('walking engine matches all 100 zone pairs and the four reference paths', () => {
  const minutes = matrix.minutes as Record<string, Record<string, number>>;
  for (const from of matrix.zone_ids) {
    for (const to of matrix.zone_ids) {
      assert.equal(getRouteLocal(pack.zone_edges, from, to)?.walking_minutes, minutes[from][to], `${from} → ${to}`);
    }
  }
  for (const reference of matrix.reference_paths) {
    assert.deepEqual(getRouteLocal(pack.zone_edges, reference.from, reference.to), {
      walking_minutes: reference.walking_minutes, path_zone_ids: reference.path_zone_ids,
    });
  }
});

test('equal-time paths prefer fewer hops, then the lexicographically first path', () => {
  const pairs: [string, string, number][] = [['s', 'b', 1], ['b', 't', 2], ['s', 'a', 1], ['a', 't', 2]];
  const edges = pairs.map(([from_zone_id, to_zone_id, walking_minutes], index) => ({
    id: String(index), from_zone_id, to_zone_id, walking_minutes, note: '',
  }));
  assert.deepEqual(getRouteLocal(edges, 's', 't')?.path_zone_ids, ['s', 'a', 't']);
  const direct = { id: 'direct', from_zone_id: 's', to_zone_id: 't', walking_minutes: 3, note: '' };
  assert.deepEqual(getRouteLocal([...edges, direct], 's', 't')?.path_zone_ids, ['s', 't']);
  assert.equal(getRouteLocal(edges, 's', 'unreachable'), null);
});

test('Live derives the pinned countdown, three current sets and next catchable shuttle', () => {
  const vm = selectLiveTab(input);
  assert.equal(vm.hero.kind, 'performance');
  if (vm.hero.kind !== 'performance') return;
  assert.equal(vm.hero.artistName, 'Alex Velea');
  assert.equal(vm.hero.stageName, 'Nibiru Arena');
  assert.equal(vm.hero.minutes, 25);
  assert.equal(vm.hero.walkingMinutes, 2);
  assert.deepEqual(vm.stages.map((stage) => stage.current?.progressPercent), [78, 40, 62]);
  assert.equal(vm.offer, null);
  assert.equal(vm.transport?.route_id, 's1_constanta');
  assert.equal(vm.transport.time, '01:30');
  assert.equal(vm.emergency?.walkingMinutes, 4);
});

test('Sam sees a live favourite ahead of an upcoming favourite', () => {
  const { hero } = selectLiveTab({ ...input, zoneId: sam.home_zone_id, favorites: sam.favorite_artist_ids });
  assert.equal(hero.kind, 'performance');
  if (hero.kind !== 'performance') return;
  assert.equal(hero.artistName, 'Alex Botea');
  assert.equal(hero.endsAt, '02:00');
  assert.equal(hero.walkingMinutes, 5);
  assert.equal(hero.live, true);
});

test('Map keeps canonical pins, updates queue rings on surge, and routes locally', () => {
  const now = Date.parse(surgeLive.clock.server_now);
  const all = selectMap(pack, surgeLive, 'All', now);
  assert.deepEqual([all.zones.length, all.vendors.length, all.pois.length], [10, 12, 14]);
  const burger = all.vendors.find((item) => item.id === 'street_burger_west');
  assert.equal(burger?.queue?.level, 'surge');
  assert.equal(burger.queue.estimated_minutes, 25);
  assert.equal(all.vendors.find((item) => item.id === 'veggie_lab_east')?.hasOffer, true);
  const water = selectMap(pack, surgeLive, 'Water', now);
  assert.equal(water.vendors.length, 0);
  assert.ok(water.pois.every((item) => item.category === 'water'));
  const route = selectRoute(pack, andrei.home_zone_id, { kind: 'zone', id: 'main_stage' });
  assert.equal(route?.walking_minutes, 2);
  assert.deepEqual(route.path_zone_ids, ['hydration_central', 'main_stage']);
});

test('Offers expire on real time and food records preserve exact prices and allergens', () => {
  const now = Date.parse(surgeLive.clock.server_now);
  const vm = selectLiveTab({ ...input, live: surgeLive, realNow: now });
  assert.equal(vm.offer?.endsInMinutes, 30);
  assert.equal(selectLiveTab({ ...input, live: surgeLive, realNow: now + 31 * 60_000 }).offer, null);
  const rows = filterDirectory(pack, surgeLive, andrei.home_zone_id, now, { ...DEFAULT_FOOD_FILTERS, offersOnly: true, budget: 1200 });
  assert.equal(rows[0]?.vendor.id, 'veggie_lab_east');
  assert.equal(rows[0].cheapest.priceFinal, 1120);
  assert.ok(vendorMenu(pack.menu_items, 'langos_mare_east', 0).every((item) => item.allergens === null));
  assert.deepEqual(vendorMenu(pack.menu_items, 'street_burger_west', 0).find((item) => item.name === 'Cartofi Prăjiți')?.allergens, []);
});

test('Mock reports enforce cooldowns and cannot override an organizer surge', async () => {
  const mockFlag = process.env.EXPO_PUBLIC_USE_MOCKS;
  process.env.EXPO_PUBLIC_USE_MOCKS = 'true';
  const context = { personaId: andrei.id };
  const vendorId = 'street_burger_west';
  const baselineVersion = currentMockLive().state_version;
  try {
    toggleMockSurge();
    const surgeVersion = currentMockLive().state_version;
    assert.ok(surgeVersion > baselineVersion);
    const report = await reportQueue(context, vendorId, '0-5');
    assert.equal(report.queue.estimated_minutes, 3);
    assert.equal(currentMockLive().vendors.find((item) => item.vendor_id === vendorId)?.estimated_minutes, 25);
    await assert.rejects(() => reportQueue(context, vendorId, '20+'), { code: 'rate_limited' });
    await assert.rejects(() => reportQueue({ ...context, offline: true }, vendorId, '20+'), { code: 'offline_unavailable' });
  } finally {
    toggleMockSurge();
    if (mockFlag === undefined) delete process.env.EXPO_PUBLIC_USE_MOCKS;
    else process.env.EXPO_PUBLIC_USE_MOCKS = mockFlag;
  }
});
