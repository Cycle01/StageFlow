// Real NIBIRU food, coffee and bar brands (data/food_directory.generated.json, built from shared/data by
// scripts/build-food-directory.mjs). Positions are official-map pixels; menus are press-reported prices, or, for
// brands the press never priced, the brand's own restaurant prices on delivery apps (approx, shown with "~").
import { create } from 'zustand';
import directory from '../data/food_directory.generated.json';
import type { Bootstrap, Point } from '../types/api';
import { readCache, writeCache } from './storage';
import { gridToPx, pxToGrid } from './offline/walkRoute';

export type FoodCategory = keyof typeof directory.categories;
export interface FoodBrand {
  id: string;
  name: string;
  kind: string;
  category: FoodCategory;
  badge: string;
  palette: [string, string];
  positions: { id: string; px: number; py: number }[];
  /** approx: a delivery-app restaurant price, not a NIBIRU stand price. */
  menu: { id: string; name: string; category: string; price_bani: number; approx?: boolean }[];
  menu_confidence: string | null;
  /** press = reported for NIBIRU 2026 (source of truth); web = restaurant prices from delivery apps. */
  menu_source: 'press' | 'web' | null;
  menu_source_url?: string;
  price_min: number | null;
  price_max: number | null;
}

export const FOOD_CATEGORIES = directory.categories as Record<FoodCategory, { label: string; emoji: string; palette: [string, string] }>;
export const FOOD_BRANDS = directory.brands as FoodBrand[];
export const FOOD_SOURCES_NOTE = directory.note;
export const FOOD_WEB_NOTE = directory.web_note;

const byId = new Map(FOOD_BRANDS.map((brand) => [brand.id, brand]));
const byPlace = new Map(FOOD_BRANDS.flatMap((brand) => brand.positions.map((p) => [p.id, brand] as const)));
export const brandById = (id: string) => byId.get(id) ?? null;
/** The brand behind an official map place id (a stand id such as `burgerini_2`). */
export const brandForPlace = (placeId: string) => byPlace.get(placeId) ?? byId.get(placeId) ?? null;

const METRES_PER_PX = 0.289;
const WALK_M_PER_MIN = 70;

/** Nearest stand of a brand to the user's zone, with straight-line distance and a walking estimate. */
export function nearestStand(brand: FoodBrand, pack: Bootstrap, zoneId: string) {
  const zone = pack.zones.find((item) => item.id === zoneId);
  if (!zone || !brand.positions.length) return null;
  const here = gridToPx(zone.x, zone.y);
  const best = brand.positions.map((p) => ({ ...p, d: Math.hypot(p.px - here.x, p.py - here.y) }))
    .sort((a, b) => a.d - b.d)[0];
  // Walkways are not straight: 1.3 × the straight line is close to the drawn routes on this map.
  const metres = Math.round(best.d * METRES_PER_PX * 1.3);
  return { id: best.id, px: best.px, py: best.py, grid: pxToGrid(best.px, best.py) as Point, metres, minutes: Math.max(1, Math.round(metres / WALK_M_PER_MIN)) };
}

export const MENU_ORDER = ['main', 'snack', 'dessert', 'drink'];
export const MENU_LABEL: Record<string, string> = { main: 'Mains', snack: 'Sides & snacks', dessert: 'Desserts', drink: 'Drinks' };

// ---- Crowd queue reports for brands the live backend does not track yet --------------------------------
export type QueueBucket = '0-5' | '5-10' | '10-20' | '20+';
const BUCKET_MINUTES: Record<QueueBucket, number> = { '0-5': 3, '5-10': 8, '10-20': 15, '20+': 25 };
export interface CrowdReport { bucket: QueueBucket; at: string; note?: string; standId?: string | null }
/** The shared estimate from the backend (every phone's reports, GET /queues/brands). */
export interface RemoteEstimate { minutes: number; level: 'short' | 'moderate' | 'surge'; count: number; last_at: string }
export interface PendingReport { brandId: string; bucket: QueueBucket; at: string; note?: string; standId?: string | null }

interface CrowdStore {
  reports: Record<string, CrowdReport[]>;
  remote: Record<string, RemoteEstimate>;
  /** Reports made offline, sent by services/queueSync.ts when the phone is back online. */
  pending: PendingReport[];
  remoteAt: string | null;
  loaded: boolean;
  load: () => Promise<void>;
  report: (brandId: string, bucket: QueueBucket, extra?: { note?: string; standId?: string | null }) => void;
}

export const useCrowdQueue = create<CrowdStore>((set, get) => ({
  reports: {},
  remote: {},
  pending: [],
  remoteAt: null,
  loaded: false,
  load: async () => {
    if (get().loaded) return;
    const [saved, pending] = await Promise.all([readCache('crowd_queue'), readCache('crowd_queue_pending')]);
    set({ reports: saved ?? {}, pending: pending ?? [], loaded: true });
  },
  report: (brandId, bucket, extra = {}) => {
    const now = new Date().toISOString();
    const list = [...(get().reports[brandId] ?? []), { bucket, at: now, ...extra }].slice(-12);
    const reports = { ...get().reports, [brandId]: list };
    const pending = [...get().pending, { brandId, bucket, at: now, ...extra }].slice(-50);
    set({ reports, pending });
    void writeCache('crowd_queue', reports);
    void writeCache('crowd_queue_pending', pending);
  },
}));

/**
 * Queue estimate for a brand: the shared backend estimate when it has at least as many reports as
 * this phone, otherwise this phone's reports from the last 45 minutes (newer reports weigh more).
 */
export function crowdEstimate(reports: CrowdReport[] | undefined, now = Date.now(), remote?: RemoteEstimate | null) {
  const fresh = (reports ?? []).filter((item) => now - Date.parse(item.at) < 45 * 60_000);
  const remoteFresh = remote && now - Date.parse(remote.last_at) < 45 * 60_000 ? remote : null;
  if (remoteFresh && remoteFresh.count >= fresh.length) {
    return { minutes: remoteFresh.minutes, level: remoteFresh.level, count: remoteFresh.count, last: remoteFresh.last_at, shared: true };
  }
  if (!fresh.length) return null;
  let total = 0, weight = 0;
  for (const item of fresh) {
    const w = 1 / (1 + (now - Date.parse(item.at)) / (10 * 60_000));
    total += BUCKET_MINUTES[item.bucket] * w; weight += w;
  }
  const minutes = Math.round(total / weight);
  const level = minutes <= 6 ? 'short' : minutes <= 14 ? 'moderate' : 'surge';
  return { minutes, level: level as 'short' | 'moderate' | 'surge', count: fresh.length, last: fresh[fresh.length - 1].at, shared: false };
}

/** Hook: the estimate for one brand, local and shared reports combined. */
export function useBrandQueue(brandId: string) {
  const reports = useCrowdQueue((state) => state.reports[brandId]);
  const remote = useCrowdQueue((state) => state.remote[brandId]);
  return crowdEstimate(reports, Date.now(), remote);
}

export function lastReportAt(reports: CrowdReport[] | undefined) {
  return reports?.length ? reports[reports.length - 1].at : null;
}

/** A single stand as an official map place (for map pins and routes). */
export function findStand(id: string) {
  const brand = byPlace.get(id);
  const p = brand?.positions.find((item) => item.id === id);
  return brand && p ? { id, name: brand.name, kind: brand.kind, px: p.px, py: p.py } : undefined;
}
