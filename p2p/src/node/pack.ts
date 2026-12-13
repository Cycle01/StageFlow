import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { FestivalPackLike } from '../bridge/app.ts';

const here = dirname(fileURLToPath(import.meta.url));

export const FIXTURES_DIR = resolve(here, '../../../shared/fixtures');

export interface FixturePack extends FestivalPackLike {
  zone_edges: { id: string; from_zone_id: string; to_zone_id: string; walking_minutes: number }[];
  pois: { id: string; zone_id: string; name: string; category: string }[];
}

/** Loads the canonical festival pack the app ships with (`shared/fixtures/bootstrap.json`). */
export function loadFixturePack(path = resolve(FIXTURES_DIR, 'bootstrap.json')): FixturePack {
  return JSON.parse(readFileSync(path, 'utf8')) as FixturePack;
}
