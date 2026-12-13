import type { MeshStateOptions, QueueEstimate, BroadcastRecord, SosRecord } from '../state.ts';
import type { AnyEnvelope, QueueBucket } from '../types.ts';

/**
 * Bridge between the mesh and the StageFlow app contract (MAP.md).
 *
 * The mesh speaks the same ids as the rest of the app (zone ids, vendor ids,
 * queue buckets) and its output has the same shape as `/live-state`, so the
 * phone can show mesh data with the components it already has.
 */

/** The parts of the festival pack (`GET /bootstrap`, `shared/fixtures/bootstrap.json`) the mesh needs. */
export interface FestivalPackLike {
  pack_version: string;
  zones: { id: string; name: string }[];
  vendors: { id: string; zone_id: string; name: string; is_open: boolean; baseline_queue_minutes: number }[];
  constants: {
    queue_short_max: number;
    queue_moderate_max: number;
    queue_report_cooldown_minutes: number;
    bucket_minutes: Record<QueueBucket, number>;
  };
}

/** Same shape as `live_state.vendors[]` (MAP.md `EffectiveQueue`). */
export interface LiveQueue {
  vendor_id: string;
  estimated_minutes: number | null;
  level: 'short' | 'moderate' | 'surge' | 'unknown';
  source: 'crowd' | 'organizer_override' | 'baseline' | 'unknown';
  sample_size: number;
  confidence: 'high' | 'medium' | 'low' | 'none';
  updated_at: string | null;
  /** Where the value came from on this phone. `server` = `/live-state`, `mesh` = nearby phones. */
  delivered_by: 'server' | 'mesh' | 'pack';
}

export type AppAction =
  | { type: 'open_emergency'; zone_id: string | null; title: string; body: string }
  | { type: 'show_news'; title: string; body: string };

export function meshStateOptionsFromPack(pack: FestivalPackLike): MeshStateOptions {
  const cooldown = pack.constants.queue_report_cooldown_minutes * 60_000;
  return { bucketMinutes: pack.constants.bucket_minutes, queueWindowMs: 2 * cooldown };
}

/** Rejects envelopes that name stands or zones this festival does not have. */
export function createPackValidator(pack: FestivalPackLike): (env: AnyEnvelope) => string | null {
  const zones = new Set(pack.zones.map((z) => z.id));
  const vendors = new Map(pack.vendors.map((v) => [v.id, v]));
  return (env) => {
    switch (env.kind) {
      case 'queue': {
        const vendor = vendors.get(env.body.vendor_id);
        if (!vendor) return 'unknown_vendor';
        if (!vendor.is_open) return 'vendor_closed';
        return null;
      }
      case 'sos':
        return zones.has(env.body.zone_id) ? null : 'unknown_zone';
      case 'broadcast':
        return env.body.zone_id === undefined || zones.has(env.body.zone_id) ? null : 'unknown_zone';
      case 'beacon':
        return null; // encrypted; checked by the group members who can open it
    }
  };
}

export function levelFor(minutes: number, pack: FestivalPackLike): LiveQueue['level'] {
  if (minutes <= pack.constants.queue_short_max) return 'short';
  if (minutes <= pack.constants.queue_moderate_max) return 'moderate';
  return 'surge';
}

export function meshEstimateToLive(e: QueueEstimate, pack: FestivalPackLike): LiveQueue {
  return {
    vendor_id: e.vendor_id,
    estimated_minutes: e.minutes,
    level: levelFor(e.minutes, pack),
    source: 'crowd',
    sample_size: e.sample_size,
    confidence: e.confidence,
    updated_at: new Date(e.newest_at).toISOString(),
    delivered_by: 'mesh',
  };
}

export interface ServerLive {
  vendors: Omit<LiveQueue, 'delivered_by'>[];
  /** When this phone last got `/live-state` successfully (ms). */
  fetched_at: number;
}

/**
 * One queue per stand for the UI, picking the best source:
 * 1. organizer override from the server always wins;
 * 2. fresh server data (< `serverFreshMs`) wins unless nearby phones have newer crowd reports;
 * 3. when the server is stale or unreachable, mesh reports fill in;
 * 4. otherwise the server's last value, then the pack baseline.
 */
export function mergeQueues(
  pack: FestivalPackLike,
  server: ServerLive | null,
  mesh: QueueEstimate[],
  now: number,
  serverFreshMs = 60_000,
): LiveQueue[] {
  const serverById = new Map((server?.vendors ?? []).map((v) => [v.vendor_id, v]));
  const meshById = new Map(mesh.map((m) => [m.vendor_id, m]));
  const serverFresh = server !== null && now - server.fetched_at < serverFreshMs;

  return pack.vendors.map((vendor): LiveQueue => {
    const s = serverById.get(vendor.id);
    const m = meshById.get(vendor.id);
    if (s?.source === 'organizer_override') return { ...s, delivered_by: 'server' };
    if (m) {
      const serverUpdated = s?.updated_at ? Date.parse(s.updated_at) : 0;
      if (!serverFresh || !s || s.source !== 'crowd' || m.newest_at > serverUpdated) return meshEstimateToLive(m, pack);
    }
    if (s) return { ...s, delivered_by: 'server' };
    return {
      vendor_id: vendor.id,
      estimated_minutes: vendor.baseline_queue_minutes,
      level: levelFor(vendor.baseline_queue_minutes, pack),
      source: 'baseline',
      sample_size: 0,
      confidence: 'low',
      updated_at: null,
      delivered_by: 'pack',
    };
  });
}

/** Turns an organizer broadcast into the action the app already knows (`open_emergency`) or a news item. */
export function broadcastToAction(b: BroadcastRecord): AppAction {
  if (b.level === 'emergency' || b.action === 'open_emergency') {
    return { type: 'open_emergency', zone_id: b.zone_id ?? null, title: b.title, body: b.body };
  }
  return { type: 'show_news', title: b.title, body: b.body };
}

/** Human line for an SOS card, using the festival's zone names. */
export function describeSos(s: SosRecord, pack: FestivalPackLike): string {
  const zone = pack.zones.find((z) => z.id === s.zone_id)?.name ?? s.zone_id;
  const topic = { medical: 'Medical help', lost_child: 'Lost child', security: 'Security', fire: 'Fire', other: 'Help' }[s.topic];
  return `${topic} needed at ${zone}${s.note ? `: ${s.note}` : ''} (${s.hops} hop${s.hops === 1 ? '' : 's'} away)`;
}
