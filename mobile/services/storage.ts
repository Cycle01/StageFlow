import AsyncStorage from '@react-native-async-storage/async-storage';
import type { SavedPlan } from '../types/ai';
import type { Bootstrap, ExpenseInput, LiveState, SessionSettings, SocialPost, Wallet } from '../types/api';

interface Cache {
  pack: Bootstrap;
  pack_saved_at: string;
  live: LiveState;
  live_saved_at: string;
  clock_offset_ms: number;
  persona_id: string;
  zone_id: string;
  offline_forced: boolean;
  settings: SessionSettings;
  news_last_seen_at: string;
  report_cooldowns: Record<string, string>;
  social: SocialPost[];
  crowd_queue: Record<string, { bucket: '0-5' | '5-10' | '10-20' | '20+'; at: string; note?: string; standId?: string | null }[]>;
  crowd_queue_pending: { brandId: string; bucket: '0-5' | '5-10' | '10-20' | '20+'; at: string; note?: string; standId?: string | null }[];
}
/** Money loaded on the festival bracelet, recorded by the user (no festival API exposes the real balance). */
export interface TopUp { id: string; amount_bani: number; method: 'card' | 'cash'; at: string
  /** Wallet total spent when this top-up was made: the bracelet only pays for what comes after. */
  spent_before_bani?: number;
}
/** Expenses saved while offline, sent when the phone is back online. */
export type PendingExpense = ExpenseInput & { id: string; created_at: string };
export interface OfflinePin { x: number; y: number; at: string }
type CacheKey = keyof Cache | `wallet:${string}` | `plan:${string}` | `bracelet:${string}` | `outbox:${string}` | 'offline_pin';
type CacheValue<Key extends CacheKey> = Key extends keyof Cache ? Cache[Key]
  : Key extends `plan:${string}` ? SavedPlan | null
  : Key extends `bracelet:${string}` ? TopUp[]
  : Key extends `outbox:${string}` ? PendingExpense[]
  : Key extends 'offline_pin' ? OfflinePin | null
  : Wallet;

export async function readCache<Key extends CacheKey>(key: Key): Promise<CacheValue<Key> | null> {
  try {
    const raw = await AsyncStorage.getItem(`sf:v1:${key}`);
    return raw === null ? null : JSON.parse(raw) as CacheValue<Key>;
  } catch {
    return null;
  }
}

export async function writeCache<Key extends CacheKey>(key: Key, value: CacheValue<Key>) {
  try {
    await AsyncStorage.setItem(`sf:v1:${key}`, JSON.stringify(value));
  } catch (error) {
    console.warn(`StageFlow cache write failed for ${key}`, error);
  }
}
