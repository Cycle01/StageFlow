import { create } from 'zustand';
import { addExpense, getWallet } from '../services/api';
import { readCache, writeCache } from '../services/storage';
import type { ExpenseInput, Wallet } from '../types/api';
import { useSession } from './session';

export const useWallet = create<{ wallets: Record<string, Wallet> }>(() => ({ wallets: {} }));
const requests = new Map<string, Promise<void>>();

function saveWallet(personaId: string, wallet: Wallet) {
  useWallet.setState(({ wallets }) => ({ wallets: { ...wallets, [personaId]: wallet } }));
  void writeCache(`wallet:${personaId}`, wallet);
}

function walletContext() {
  const { personaId, offlineForced, networkDown } = useSession.getState();
  return { personaId, offline: offlineForced || networkDown };
}

export function refreshWallet() {
  const context = walletContext();
  const { personaId } = context;
  const pending = requests.get(personaId);
  if (pending) return pending;
  const complete = (async () => {
    const cached = useWallet.getState().wallets[personaId] ?? await readCache(`wallet:${personaId}`);
    if (cached) saveWallet(personaId, cached);
    const wallet = await getWallet(context, cached);
    saveWallet(personaId, wallet);
  })().finally(() => requests.delete(personaId));
  requests.set(personaId, complete);
  return complete;
}

export async function submitExpense(input: ExpenseInput) {
  const context = walletContext();
  const { personaId } = context;
  const pending = requests.get(personaId);
  if (pending) await pending.catch(() => {});
  const result = await addExpense(context, input);
  const cached = useWallet.getState().wallets[personaId];
  if (cached && !cached.expenses.some((expense) => expense.id === result.expense.id)) {
    saveWallet(personaId, {
      ...cached, expenses: [result.expense, ...cached.expenses],
      initial_budget_bani: result.initial_budget_bani, spent_bani: result.spent_bani, remaining_bani: result.remaining_bani,
      by_category: { ...cached.by_category, [input.category]: cached.by_category[input.category] + input.amount_bani },
    });
  }
}
