import bootstrapFixture from '../mocks/bootstrap.json';
import groupDemo from '../mocks/ai_chat_demo.json';
import soloDemo from '../mocks/ai_voice_demo.json';
import type { AiResponse, ChatInput, SavedPlan } from '../types/ai';
import surgeFixture from '../mocks/live_state_surge.json';
import walletFixture from '../mocks/wallet_demo.json';
import type {
  Bootstrap, ExpenseCreated, ExpenseInput, LiveState, NewsItem, QueueBucket, QueueReport,
  SocialPost, VendorState, Wallet,
} from '../types/api';
import { ApiError, request } from './http';

type Endpoint = 'bootstrap' | 'liveState' | 'aiChat' | 'aiVoice' | 'queuesReport'
  | 'wallet' | 'walletExpenses' | 'plans' | 'news';

export const ENDPOINT_SOURCE: Record<Endpoint, 'mock' | 'live'> = {
  bootstrap: 'live',
  liveState: 'live',
  aiChat: 'live',
  aiVoice: 'live',
  queuesReport: 'live',
  wallet: 'live',
  walletExpenses: 'live',
  plans: 'live',
  news: 'live',
};

interface ApiContext {
  personaId: string;
  offline?: boolean;
}

export const bundledPack = bootstrapFixture as Bootstrap;
const unavailable = () => new ApiError('offline_unavailable', "You're offline — this needs a connection.");
const delay = () => new Promise<void>((resolve) => setTimeout(resolve, 400));
export const mockMode = (endpoint: Endpoint) =>
  process.env.EXPO_PUBLIC_USE_MOCKS === 'true' || (!process.env.EXPO_PUBLIC_API_URL && process.env.EXPO_PUBLIC_USE_MOCKS !== 'false')
    || ENDPOINT_SOURCE[endpoint] === 'mock';

export async function aiChat(context: ApiContext, body: ChatInput): Promise<AiResponse> {
  if (context.offline) throw unavailable();
  if (!mockMode('aiChat')) {
    return request('/ai/chat', context.personaId, { method: 'POST', body: JSON.stringify(body) }, 9000);
  }
  await delay();
  const sample = body.demo_prompt_id === 'copilot_group_vegan' ? groupDemo : soloDemo;
  return { ...sample, transcript: null } as AiResponse;
}

export async function aiVoice(context: ApiContext, input: ChatInput, uri: string): Promise<AiResponse> {
  if (context.offline || input.mode === 'emergency') throw unavailable();
  if (mockMode('aiVoice')) throw new ApiError('mock', 'Voice needs a live API connection.');
  const form = new FormData();
  form.append('audio', { uri, name: 'clip.m4a', type: 'audio/mp4' } as unknown as Blob);
  form.append('mode', input.mode);
  form.append('zone_id', input.zone_id);
  form.append('wallet_access', String(input.wallet_access));
  form.append('language_hint', input.language_hint);
  return request('/ai/voice', context.personaId, { method: 'POST', body: form }, 15000);
}

export async function savePlan(context: ApiContext, plan: SavedPlan) {
  if (context.offline) throw unavailable();
  if (mockMode('plans')) return plan;
  const response = await request<{ plan: SavedPlan }>('/plans', context.personaId,
    { method: 'POST', body: JSON.stringify({ title: plan.title, items: plan.items }) });
  return response.plan;
}

export async function currentPlan(context: ApiContext) {
  if (context.offline || mockMode('plans')) return null;
  return (await request<{ plan: SavedPlan | null }>('/plans/current', context.personaId)).plan;
}

let fixture = bundledPack.live;
let fixtureStarted = Date.now();
let mockVersion = bundledPack.live.state_version;
const mockReports = new Map<string, VendorState>();
const mockCooldowns = new Map<string, number>();
const mockWallets = new Map<string, Wallet>();

export function toggleMockSurge() {
  fixture = fixture === bundledPack.live ? surgeFixture as LiveState : bundledPack.live;
  fixtureStarted = Date.now();
  mockReports.clear();
  mockVersion += 1;
}

export function currentMockLive(): LiveState {
  const now = Date.now();
  // Keep the relative timestamps in the recorded demo while running it on today's wall clock.
  const shift = fixtureStarted - Date.parse(fixture.clock.server_now);
  const rebase = (time: string) => new Date(Date.parse(time) + shift).toISOString();
  return {
    ...fixture,
    state_version: mockVersion,
    clock: {
      ...fixture.clock,
      festival_now: new Date(Date.parse(fixture.clock.festival_now) + now - fixtureStarted).toISOString(),
      server_now: new Date(now).toISOString(),
    },
    vendors: fixture.vendors.map((vendor) => {
      const report = mockReports.get(vendor.vendor_id);
      if (report && vendor.source !== 'organizer_override') return report;
      return { ...vendor, updated_at: vendor.updated_at && rebase(vendor.updated_at) };
    }),
    offers: fixture.offers.map((offer) => ({ ...offer, starts_at: rebase(offer.starts_at), ends_at: rebase(offer.ends_at) })),
    news: fixture.news.map((item) => ({ ...item, created_at: rebase(item.created_at) })),
  };
}

export async function getBootstrap(context: ApiContext, cached: Bootstrap) {
  if (context.offline) return cached;
  if (!mockMode('bootstrap')) return request<Bootstrap>('/bootstrap', context.personaId);
  await delay();
  return { ...bundledPack, persona_id: context.personaId, live: currentMockLive() };
}

export async function getLiveState(context: ApiContext, cached: LiveState) {
  if (context.offline) return cached;
  if (!mockMode('liveState')) return request<LiveState>('/live-state', context.personaId);
  await delay();
  return currentMockLive();
}

export async function reportQueue(context: ApiContext, vendorId: string, bucket: QueueBucket): Promise<QueueReport> {
  if (context.offline) throw unavailable();
  if (!mockMode('queuesReport')) {
    return request('/queues/report', context.personaId, { method: 'POST', body: JSON.stringify({ vendor_id: vendorId, bucket }) });
  }
  await delay();
  const now = Date.now();
  const cooldownKey = `${context.personaId}:${vendorId}`;
  const retrySeconds = Math.ceil(((mockCooldowns.get(cooldownKey) ?? 0) - now) / 1000);
  if (retrySeconds > 0) throw new ApiError('rate_limited', 'You recently reported this queue.', { retry_after_seconds: retrySeconds });
  const nextAllowed = now + bundledPack.constants.queue_report_cooldown_minutes * 60_000;
  const minutes = bundledPack.constants.bucket_minutes[bucket];
  const { queue_short_max, queue_moderate_max } = bundledPack.constants;
  const level = minutes <= queue_short_max ? 'short' : minutes <= queue_moderate_max ? 'moderate' : 'surge';
  const queue: VendorState = {
    vendor_id: vendorId,
    estimated_minutes: minutes,
    level,
    source: 'crowd',
    sample_size: 1,
    confidence: 'low',
    updated_at: new Date(now).toISOString(),
    routed_people_10min: 0,
    queue_minutes_projected: minutes,
    load_level: level === 'surge' ? 'high' : 'low',
  };
  mockReports.set(vendorId, queue);
  mockCooldowns.set(cooldownKey, nextAllowed);
  mockVersion += 1;
  return {
    is_demo: true,
    report_id: `mock-report-${mockVersion}`,
    accepted: true,
    next_allowed_at: new Date(nextAllowed).toISOString(),
    state_version: mockVersion,
    queue,
  };
}

function seedWallet(personaId: string): Wallet {
  if (personaId === walletFixture.persona_id) return walletFixture as Wallet;
  const budget = bundledPack.personas.find((persona) => persona.id === personaId)?.initial_budget_bani ?? 0;
  return {
    is_demo: true, persona_id: personaId, initial_budget_bani: budget, remaining_bani: budget,
    spent_bani: 0, by_category: { food: 0, drinks: 0, transport: 0, other: 0 }, expenses: [], vouchers: [],
  };
}

export async function getWallet(context: ApiContext, cached: Wallet | null) {
  if (context.offline) return cached ?? seedWallet(context.personaId);
  if (!mockMode('wallet')) return request<Wallet>('/wallet', context.personaId);
  await delay();
  const base = mockWallets.get(context.personaId) ?? cached ?? seedWallet(context.personaId);
  mockWallets.set(context.personaId, base);
  const vouchers = currentMockLive().offers.map((offer) => ({
    offer_id: offer.id, vendor_id: offer.vendor_id, title: offer.title, discount_percent: offer.discount_percent,
    ends_at: offer.ends_at, is_simulated: true,
    vendor_name: bundledPack.vendors.find((vendor) => vendor.id === offer.vendor_id)?.name ?? offer.vendor_id,
  }));
  return { ...base, vouchers };
}

export async function addExpense(context: ApiContext, input: ExpenseInput): Promise<ExpenseCreated> {
  if (context.offline) throw unavailable();
  if (!mockMode('walletExpenses')) {
    return request('/wallet/expenses', context.personaId, { method: 'POST', body: JSON.stringify(input) });
  }
  await delay();
  const wallet = mockWallets.get(context.personaId) ?? seedWallet(context.personaId);
  const expense = { ...input, id: `mock-expense-${Date.now()}-${wallet.expenses.length}`, created_at: new Date().toISOString() };
  const updated = {
    ...wallet,
    expenses: [expense, ...wallet.expenses],
    spent_bani: wallet.spent_bani + expense.amount_bani,
    remaining_bani: wallet.remaining_bani - expense.amount_bani,
    by_category: { ...wallet.by_category, [expense.category]: wallet.by_category[expense.category] + expense.amount_bani },
  };
  mockWallets.set(context.personaId, updated);
  return { is_demo: true, expense, initial_budget_bani: updated.initial_budget_bani,
    spent_bani: updated.spent_bani, remaining_bani: updated.remaining_bani };
}

export async function getNews(context: ApiContext, cached: NewsItem[]): Promise<{ is_demo: boolean; items: NewsItem[]; social?: SocialPost[] | null }> {
  if (context.offline) return { is_demo: true, items: cached };
  if (!mockMode('news')) {
    return request<{ is_demo: boolean; items: NewsItem[]; social?: SocialPost[] | null }>('/news?include=social', context.personaId);
  }
  await delay();
  return { is_demo: true, items: currentMockLive().news, social: [] };
}
