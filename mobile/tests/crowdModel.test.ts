import assert from 'node:assert/strict';
import test from 'node:test';
import pack from '../mocks/bootstrap.json';
import { crowdModel, festivalMode, romaniaHour } from '../services/crowdModel';
import type { Bootstrap } from '../types/api';

const festival = pack as unknown as Bootstrap;
const heatOf = (now: string, id: string) => crowdModel(festival, Date.parse(now), {}, {}).find((s) => s.id === id)!.heat;

test('festival local time follows Romanian summer time', () => {
  assert.equal(romaniaHour(Date.parse('2027-07-09T19:30:00Z')), 22.5);
  assert.equal(romaniaHour(Date.parse('2027-01-09T19:30:00Z')), 21.5);
});

test('the arena is packed at night during the festival and empty in the morning', () => {
  assert.equal(festivalMode(festival, Date.parse('2027-07-09T20:00:00Z')), 'festival');
  assert.ok(heatOf('2027-07-09T20:30:00Z', 'arena') > 0.8);
  assert.ok(heatOf('2027-07-09T06:00:00Z', 'arena') < 0.05);
});

test('gates peak at opening, the parking road when people leave', () => {
  assert.ok(heatOf('2027-07-09T14:00:00Z', 'gate_main') > heatOf('2027-07-09T21:00:00Z', 'gate_main'));
  assert.ok(heatOf('2027-07-09T00:00:00Z', 'parking_exit') > heatOf('2027-07-09T19:00:00Z', 'parking_exit'));
});

test('regular season nights are cooler than festival nights at the arena', () => {
  assert.ok(heatOf('2027-08-07T20:30:00Z', 'arena') < heatOf('2027-07-09T20:30:00Z', 'arena'));
});
