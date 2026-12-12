import assert from 'node:assert/strict';
import test from 'node:test';
import pack from '../mocks/bootstrap.json';
import { isBusQuestion, localBusAnswer } from '../services/offline/busAnswer';
import type { Bootstrap } from '../types/api';

const at = (iso: string) => Date.parse(iso);

test('bus questions are recognised, rideshare is not', () => {
  assert.ok(isBusQuestion('When is the next bus back to Neptun?'));
  assert.ok(isBusQuestion('Când pleacă autobuzul spre Eforie Sud?'));
  assert.ok(isBusQuestion('how do I get from Otopeni airport'));
  assert.ok(!isBusQuestion('Where is the rideshare pickup?'));
  assert.ok(!isBusQuestion('What can I eat?'));
});

test('return line to a coastal stop with next departures and a route to the bus station', () => {
  // 22:20 UTC on 9 July = 01:20 in Romania (summer time).
  const answer = localBusAnswer('next bus back to Neptun?', pack as unknown as Bootstrap, 'main_stage', at('2027-07-09T22:20:00Z'));
  const card = answer.results[0];
  assert.equal(card.type, 'bus_line');
  if (card.type !== 'bus_line') return;
  assert.equal(card.line_id, 'coast_return');
  assert.deepEqual(card.next_departures, ['02:00', '03:00']);
  assert.equal(card.departs_in_minutes, 40);
  assert.match(card.stop_name ?? '', /^Neptun 1/);
  assert.deepEqual(card.actions[0], { type: 'show_path', to_zone_id: 'shuttle_hub', from_zone_id: 'main_stage', label: 'Directions to the bus station' });
  assert.match(answer.reply, /Neptun 1 \(Mediteraneo station\)/);
});

test('after 03:00 the return buses run on demand', () => {
  const card = localBusAnswer('last bus home', pack as unknown as Bootstrap, 'main_stage', at('2027-07-10T01:30:00Z')).results[0];
  assert.ok(card.type === 'bus_line' && card.on_demand_now && card.next_departures.length === 0);
});
