import { QUEUE_BUCKETS, SOS_TOPICS, type AnyEnvelope } from './types.ts';

/** Structural checks on untrusted bodies. Returns a reason string, or null when the body is well formed. */
export function checkBody(env: AnyEnvelope): string | null {
  const b = env.body as unknown as Record<string, unknown>;
  if (!b || typeof b !== 'object' || Array.isArray(b)) return 'body_not_object';
  const str = (k: string, max: number, optional = false): boolean => {
    const v = b[k];
    if (v === undefined) return optional;
    return typeof v === 'string' && v.length > 0 && v.length <= max;
  };
  switch (env.kind) {
    case 'queue':
      if (!str('vendor_id', 64)) return 'bad_vendor_id';
      if (!QUEUE_BUCKETS.includes(b.bucket as never)) return 'bad_bucket';
      return null;
    case 'beacon':
      if (!str('group', 32) || !str('iv', 32) || !str('data', 1024)) return 'bad_beacon';
      return null;
    case 'sos':
      if (!str('zone_id', 64)) return 'bad_zone_id';
      if (!SOS_TOPICS.includes(b.topic as never)) return 'bad_topic';
      if (!str('note', 140, true)) return 'bad_note';
      return null;
    case 'broadcast':
      if (b.level !== 'info' && b.level !== 'emergency') return 'bad_level';
      if (!str('title', 80) || !str('body', 280)) return 'bad_text';
      if (!str('zone_id', 64, true)) return 'bad_zone_id';
      if (b.action !== undefined && b.action !== 'open_emergency') return 'bad_action';
      if (typeof b.expires_at !== 'number' || !Number.isFinite(b.expires_at)) return 'bad_expiry';
      return null;
    default:
      return 'unknown_kind';
  }
}
