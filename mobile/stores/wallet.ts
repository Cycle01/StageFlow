import { create } from 'zustand';
import { addExpense, getWallet } from '../services/api';
import { readCache, writeCache, type PendingExpense, type TopUp } from '../services/storage';
import type { ExpenseInput, Wallet } from '../types/api';
import { useSession } from './session';

export const useWallet = create<{
  wallets: Record<string, Wallet>;
  /** Bracelet top-ups per persona (recorded on this phone). */
  topUps: Record<string, TopUp[]>;
  /** Expenses waiting to be sent, per persona. */
  outbox: Record<string, PendingExpense[]>;
}>(() => ({ wallets: {}, topUps: {}, outbox: {} }));
const requests = new Map<string, Promise<void>>();
let flushing: Promise<void> | null = null;

const localId = () => `local-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;

function saveWallet(personaId: string, wallet: Wallet) {
  useWallet.setState(({ wallets }) => ({ wallets: { ...wallets, [personaId]: wallet } }));
  void writeCache(`wallet:${personaId}`, wallet);
}

function saveOutbox(personaId: string, items: PendingExpense[]) {
  useWallet.setState(({ outbox }) => ({ outbox: { ...outbox, [personaId]: items } }));
  void writeCache(`outbox:${personaId}`, items);
}

function walletContext() {
  const { personaId, offlineForced, networkDown } = useSession.getState();
  return { personaId, offline: offlineForced || networkDown };
}

/** Apply an expense to the cached wallet so the numbers move right away, online or not. */
function applyLocally(personaId: string, expense: PendingExpense) {
  const cached = useWallet.getState().wallets[personaId];
  if (!cached || cached.expenses.some((item) => item.id === expense.id)) return;
  const spent = cached.spent_bani + expense.amount_bani;
  saveWallet(personaId, {
    ...cached, expenses: [expense, ...cached.expenses], spent_bani: spent, remaining_bani: cached.initial_budget_bani - spent,
    by_category: { ...cached.by_category, [expense.category]: (cached.by_category[expense.category] ?? 0) + expense.amount_bani },
  });
}

/** Keep queued offline expenses visible on top of a freshly fetched wallet. */
function withPending(wallet: Wallet, pending: PendingExpense[]): Wallet {
  return pending.reduce<Wallet>((acc, item) => acc.expenses.some((e) => e.id === item.id) ? acc : {
    ...acc, expenses: [item, ...acc.expenses], spent_bani: acc.spent_bani + item.amount_bani,
    remaining_bani: acc.remaining_bani - item.amount_bani,
    by_category: { ...acc.by_category, [item.category]: (acc.by_category[item.category] ?? 0) + item.amount_bani },
  }, wallet);
}

async function loadLocal(personaId: string) {
  const state = useWallet.getState();
  if (!state.outbox[personaId]) saveOutbox(personaId, await readCache(`outbox:${personaId}`) ?? []);
  if (!state.topUps[personaId]) {
    const topUps = await readCache(`bracelet:${personaId}`) ?? [];
    useWallet.setState(({ topUps: all }) => ({ topUps: { ...all, [personaId]: topUps } }));
  }
}

/** Send queued expenses, oldest first. Stops at the first failure and keeps the rest. */
export function flushOutbox() {
  const context = walletContext();
  if (context.offline) return Promise.resolve();
  if (flushing) return flushing;
  flushing = (async () => {
    const { personaId } = context;
    let queue = [...(useWallet.getState().outbox[personaId] ?? [])].reverse();
    while (queue.length) {
      const item = queue[0];
      try {
        await addExpense(context, { amount_bani: item.amount_bani, category: item.category, label: item.label, vendor_id: item.vendor_id });
      } catch { break; }
      queue = queue.slice(1);
      saveOutbox(personaId, [...queue].reverse());
    }
  })().finally(() => { flushing = null; });
  return flushing;
}

export function refreshWallet() {
  const context = walletContext();
  const { personaId } = context;
  const pending = requests.get(personaId);
  if (pending) return pending;
  const complete = (async () => {
    await loadLocal(personaId);
    const cached = useWallet.getState().wallets[personaId] ?? await readCache(`wallet:${personaId}`);
    if (cached) saveWallet(personaId, cached);
    if (!context.offline) await flushOutbox();
    const wallet = await getWallet(context, cached);
    saveWallet(personaId, withPending(wallet, useWallet.getState().outbox[personaId] ?? []));
  })().finally(() => requests.delete(personaId));
  requests.set(personaId, complete);
  return complete;
}

/** Saves online, or queues the expense on the phone when offline (sent on the next refresh). */
export async function submitExpense(input: ExpenseInput): Promise<'saved' | 'queued'> {
  const context = walletContext();
  const { personaId } = context;
  const pending = requests.get(personaId);
  if (pending) await pending.catch(() => {});
  if (context.offline) {
    const item: PendingExpense = { ...input, id: localId(), created_at: new Date().toISOString() };
    saveOutbox(personaId, [item, ...(useWallet.getState().outbox[personaId] ?? [])]);
    applyLocally(personaId, item);
    return 'queued';
  }
  const result = await addExpense(context, input);
  const cached = useWallet.getState().wallets[personaId];
  if (cached && !cached.expenses.some((expense) => expense.id === result.expense.id)) {
    saveWallet(personaId, {
      ...cached, expenses: [result.expense, ...cached.expenses],
      initial_budget_bani: result.initial_budget_bani, spent_bani: result.spent_bani, remaining_bani: result.remaining_bani,
      by_category: { ...cached.by_category, [input.category]: (cached.by_category[input.category] ?? 0) + input.amount_bani },
    });
  }
  return 'saved';
}

export async function recordTopUp(amount_bani: number, method: TopUp['method']) {
  const { personaId } = useSession.getState();
  await loadLocal(personaId);
  const spent_before_bani = useWallet.getState().wallets[personaId]?.spent_bani ?? 0;
  const next = [{ id: localId(), amount_bani, method, at: new Date().toISOString(), spent_before_bani }, ...(useWallet.getState().topUps[personaId] ?? [])];
  useWallet.setState(({ topUps }) => ({ topUps: { ...topUps, [personaId]: next } }));
  await writeCache(`bracelet:${personaId}`, next);
}

/**
 * Bracelet balance estimate: everything loaded minus what was spent since the first top-up.
 * Festivals do not expose the real balance to third-party apps, so this is the user's own ledger.
 */
export function braceletBalance(wallet: Wallet | undefined, topUps: TopUp[] = []) {
  if (!topUps.length) return null;
  const loaded = topUps.reduce((sum, item) => sum + item.amount_bani, 0);
  const firstTopUp = topUps[topUps.length - 1];
  let spent: number;
  if (firstTopUp.spent_before_bani !== undefined) {
    // Counted from the wallet total, not dates: demo expenses use the festival clock, new ones the real clock.
    spent = Math.max(0, (wallet?.spent_bani ?? firstTopUp.spent_before_bani) - firstTopUp.spent_before_bani);
  } else {
    const first = Math.min(...topUps.map((item) => Date.parse(item.at)));
    spent = (wallet?.expenses ?? []).filter((item) => Date.parse(item.created_at) >= first).reduce((sum, item) => sum + item.amount_bani, 0);
  }
  return { loaded, spent, balance: loaded - spent, last: topUps[0] };
}
