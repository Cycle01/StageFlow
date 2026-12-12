import assert from 'node:assert/strict';
import { test } from 'node:test';
import { aiChat, aiVoice, bundledPack, currentPlan, savePlan } from '../services/api';
import { smartFinder, type Search } from '../services/offline/smartFinder';
import type { ChatInput } from '../types/ai';
import type { LiveState } from '../types/api';
import surge from '../mocks/live_state_surge.json';
import reply from '../mocks/ai_chat_demo.json';

const context = { personaId: bundledPack.personas[0].id };
const input: ChatInput = {
  message: 'Where is the main stage?', mode: 'copilot', zone_id: 'hydration_central',
  demo_prompt_id: null, wallet_access: false, language_hint: 'en',
  profile: { dietary: [], favorite_artist_ids: ['kronos_808'] },
};

function liveApi(t: import('node:test').TestContext, response: unknown, status = 200) {
  const original = { ...process.env };
  process.env.EXPO_PUBLIC_API_URL = 'http://127.0.0.1:8000/';
  process.env.EXPO_PUBLIC_USE_MOCKS = 'false';
  t.after(() => {
    for (const key of ['EXPO_PUBLIC_API_URL', 'EXPO_PUBLIC_USE_MOCKS']) {
      if (original[key] == null) delete process.env[key];
      else process.env[key] = original[key];
    }
  });
  const calls: { url: string; options: RequestInit }[] = [];
  t.mock.method(globalThis, 'fetch', async (url: string, options: RequestInit) => {
    calls.push({ url, options });
    return new Response(JSON.stringify(response), { status });
  });
  return calls;
}

test('live chat sends profile, zone, persona and chip id, and returns server cards', async t => {
  const calls = liveApi(t, reply);
  const chip = { ...input, demo_prompt_id: 'copilot_group_vegan' };
  const data = await aiChat(context, chip);
  assert.deepEqual(data.results, reply.results);
  assert.equal(calls[0].url, 'http://127.0.0.1:8000/api/v1/ai/chat');
  const headers = new Headers(calls[0].options.headers);
  assert.equal(headers.get('X-Demo-Persona'), context.personaId);
  assert.equal(headers.get('Content-Type'), 'application/json');
  assert.deepEqual(JSON.parse(String(calls[0].options.body)), chip);
});

test('native recording uses multipart fields and leaves boundary generation to fetch', async t => {
  const calls = liveApi(t, reply);
  const fields = new Map<string, unknown>();
  t.mock.method(FormData.prototype, 'append', (key: string, value: unknown) => fields.set(key, value));
  await aiVoice(context, input, 'file:///clip.m4a');
  assert.ok(calls[0].url.endsWith('/ai/voice'));
  assert.ok(calls[0].options.body instanceof FormData);
  assert.equal(new Headers(calls[0].options.headers).has('Content-Type'), false);
  assert.deepEqual(fields.get('audio'), { uri: 'file:///clip.m4a', name: 'clip.m4a', type: 'audio/mp4' });
  assert.equal(fields.get('wallet_access'), 'false');
  assert.equal(fields.get('mode'), 'copilot');
  assert.equal(fields.get('zone_id'), input.zone_id);
});

test('offline requests and emergency audio never send data', async t => {
  const calls = liveApi(t, {});
  const offline = { ...context, offline: true };
  await assert.rejects(aiChat(offline, input), { code: 'offline_unavailable' });
  await assert.rejects(aiVoice(context, { ...input, mode: 'emergency' }, 'clip'));
  await assert.rejects(savePlan(offline, { title: 'Plan', items: [] }));
  assert.equal(await currentPlan(offline), null);
  assert.equal(calls.length, 0);
});

test('save only sends title and items and retrieves the current plan', async t => {
  const plan = { title: 'My night', items: [] };
  const calls = liveApi(t, { plan });
  assert.deepEqual(await savePlan(context, plan), plan);
  assert.deepEqual(await currentPlan(context), plan);
  assert.deepEqual(JSON.parse(String(calls[0].options.body)), plan);
  assert.ok(calls[0].url.endsWith('/plans'));
  assert.ok(calls[1].url.endsWith('/plans/current'));
});

test('API errors are surfaced instead of switching to demo answers', async t => {
  liveApi(t, { error: { code: 'validation_error', message: 'Bad zone' } }, 422);
  await assert.rejects(aiChat(context, input), { code: 'validation_error', message: 'Bad zone' });
});

test('offline group search handles discounts, deadlines, unknown allergens and surge', () => {
  const query: Search = { group: 2, dietary: [], zone: input.zone_id, destination: 'main_stage', budget: 2400, deadline: 25 };
  const find = (options = query) => smartFinder(bundledPack, surge as LiveState, Date.parse(surge.clock.server_now), options);
  const cards = find();
  assert.equal(cards[0].vendor_id, 'veggie_lab_east');
  assert.equal(cards[0].total_bani, 2240);
  assert.equal(cards[0].picks[0].quantity, 2);
  assert.equal(cards[0].deadline?.eat_mode, 'sit');
  assert.equal(cards[1].picks[0].allergens, null);
  assert.equal(cards[1].allergens_unverified, true);
  assert.equal(find({ ...query, budget: 1999 }).length, 0);
  assert.equal(find({ ...query, deadline: 1 }).length, 0);
  assert.equal(find({ ...query, dietary: ['vegan'] })[0].vendor_id, 'langos_mare_east');
});
