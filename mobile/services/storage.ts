import AsyncStorage from '@react-native-async-storage/async-storage';
import type { SavedPlan } from '../types/ai';
import type { Bootstrap, LiveState, SessionSettings, SocialPost, Wallet } from '../types/api';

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
  crowd_queue: Record<string, { bucket: '0-5' | '5-10' | '10-20' | '20+'; at: string }[]>;
}
type CacheKey = keyof Cache | `wallet:${string}` | `plan:${string}`;
type CacheValue<Key extends CacheKey> = Key extends keyof Cache ? Cache[Key] : Key extends `plan:${string}` ? SavedPlan | null : Wallet;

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
