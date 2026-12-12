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
export interface CrowdReport { bucket: QueueBucket; at: string }

interface CrowdStore {
  reports: Record<string, CrowdReport[]>;
  loaded: boolean;
  load: () => Promise<void>;
  report: (brandId: string, bucket: QueueBucket) => void;
}

export const useCrowdQueue = create<CrowdStore>((set, get) => ({
  reports: {},
  loaded: false,
  load: async () => {
    if (get().loaded) return;
    const saved = await readCache('crowd_queue');
    set({ reports: saved ?? {}, loaded: true });
  },
  report: (brandId, bucket) => {
    const now = new Date().toISOString();
    const list = [...(get().reports[brandId] ?? []), { bucket, at: now }].slice(-12);
    const reports = { ...get().reports, [brandId]: list };
    set({ reports });
    void writeCache('crowd_queue', reports);
  },
}));

/** Queue estimate from reports in the last 45 minutes (newer reports weigh more). */
export function crowdEstimate(reports: CrowdReport[] | undefined, now = Date.now()) {
  const fresh = (reports ?? []).filter((item) => now - Date.parse(item.at) < 45 * 60_000);
  if (!fresh.length) return null;
  let total = 0, weight = 0;
  for (const item of fresh) {
    const w = 1 / (1 + (now - Date.parse(item.at)) / (10 * 60_000));
    total += BUCKET_MINUTES[item.bucket] * w; weight += w;
  }
  const minutes = Math.round(total / weight);
  const level = minutes <= 6 ? 'short' : minutes <= 14 ? 'moderate' : 'surge';
  return { minutes, level: level as 'short' | 'moderate' | 'surge', count: fresh.length, last: fresh[fresh.length - 1].at };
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
