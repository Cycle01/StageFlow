import { compareHlc, parseHlc } from './clock.ts';
import {
  envelopeId,
  type AnyEnvelope,
  type BeaconBody,
  type BroadcastBody,
  type PeerId,
  type QueueBucket,
  type SosBody,
} from './types.ts';

/**
 * Replicated festival state. Every phone applies envelopes in whatever order they
 * arrive; the result is the same on every phone that has seen the same set
 * (state-based CRDT: last-writer-wins registers keyed by author, plus grow-only
 * sets with expiry).
 *
 * Queue estimates are the median of the latest report of each distinct author,
 * so one person spamming "20+" moves the estimate by at most one vote.
 */

export interface QueueReportRecord {
  vendor_id: string;
  origin: PeerId;
  bucket: QueueBucket;
  minutes: number;
  hlc: string;
  at: number;
}

export interface QueueEstimate {
  vendor_id: string;
  /** Median minutes of the fresh reports. */
  minutes: number;
  sample_size: number;
  confidence: 'low' | 'medium' | 'high';
  /** Wall time (ms) of the newest fresh report. */
  newest_at: number;
}

export interface SosRecord extends SosBody {
  id: string;
  origin: PeerId;
  at: number;
  hops: number;
}

export interface BroadcastRecord extends BroadcastBody {
  id: string;
  origin: PeerId;
  at: number;
}

export interface BeaconRecord {
  origin: PeerId;
  hlc: string;
  at: number;
  body: BeaconBody;
}

export interface MeshStateOptions {
  /** Bucket → minutes, from `pack.constants.bucket_minutes`. */
  bucketMinutes: Record<QueueBucket, number>;
  /** Reports older than this are ignored. Default 20 min (two report cooldowns). */
  queueWindowMs?: number;
  /** SOS requests stay visible this long. Default 30 min. */
  sosTtlMs?: number;
  /** Friend beacons older than this are hidden. Default 15 min. */
  beaconTtlMs?: number;
  now?: () => number;
}

const wallOf = (hlc: string): number => parseHlc(hlc)?.wall ?? 0;

export class MeshState {
  private readonly queue = new Map<string, QueueReportRecord>();
  private readonly beacons = new Map<PeerId, BeaconRecord>();
  private readonly sos = new Map<string, SosRecord>();
  private readonly broadcasts = new Map<string, BroadcastRecord>();
  private readonly opts: Required<MeshStateOptions>;

  constructor(opts: MeshStateOptions) {
    this.opts = {
      queueWindowMs: 20 * 60_000,
      sosTtlMs: 30 * 60_000,
      beaconTtlMs: 15 * 60_000,
      now: Date.now,
      ...opts,
    };
  }

  /** Applies a verified envelope. Returns true when the visible state changed. */
  apply(env: AnyEnvelope): boolean {
    const at = wallOf(env.hlc);
    switch (env.kind) {
      case 'queue': {
        const key = `${env.body.vendor_id}|${env.origin}`;
        const prev = this.queue.get(key);
        if (prev && compareHlc(prev.hlc, env.hlc) >= 0) return false;
        this.queue.set(key, {
          vendor_id: env.body.vendor_id,
          origin: env.origin,
          bucket: env.body.bucket,
          minutes: this.opts.bucketMinutes[env.body.bucket],
          hlc: env.hlc,
          at,
        });
        return true;
      }
      case 'beacon': {
        const prev = this.beacons.get(env.origin);
        if (prev && compareHlc(prev.hlc, env.hlc) >= 0) return false;
        this.beacons.set(env.origin, { origin: env.origin, hlc: env.hlc, at, body: env.body });
        return true;
      }
      case 'sos': {
        const id = envelopeId(env);
        if (this.sos.has(id)) return false;
        this.sos.set(id, { ...env.body, id, origin: env.origin, at, hops: env.hops });
        return true;
      }
      case 'broadcast': {
        const id = envelopeId(env);
        if (this.broadcasts.has(id)) return false;
        this.broadcasts.set(id, { ...env.body, id, origin: env.origin, at });
        return true;
      }
    }
  }

  /** Latest report time this author already has for this vendor (for rate limiting). */
  lastQueueReport(origin: PeerId, vendorId: string): { at: number; hlc: string } | null {
    const r = this.queue.get(`${vendorId}|${origin}`);
    return r ? { at: r.at, hlc: r.hlc } : null;
  }

  queueEstimates(): QueueEstimate[] {
    const cutoff = this.opts.now() - this.opts.queueWindowMs;
    const byVendor = new Map<string, QueueReportRecord[]>();
    for (const r of this.queue.values()) {
      if (r.at < cutoff) continue;
      const list = byVendor.get(r.vendor_id) ?? [];
      list.push(r);
      byVendor.set(r.vendor_id, list);
    }
    return [...byVendor.entries()]
      .map(([vendor_id, reports]) => {
        const sorted = reports.map((r) => r.minutes).sort((a, b) => a - b);
        const mid = Math.floor(sorted.length / 2);
        const minutes = sorted.length % 2 ? sorted[mid]! : Math.round((sorted[mid - 1]! + sorted[mid]!) / 2);
        const n = reports.length;
        return {
          vendor_id,
          minutes,
          sample_size: n,
          confidence: n >= 4 ? 'high' : n >= 2 ? 'medium' : 'low',
          newest_at: Math.max(...reports.map((r) => r.at)),
        } satisfies QueueEstimate;
      })
      .sort((a, b) => a.vendor_id.localeCompare(b.vendor_id));
  }

  activeSos(): SosRecord[] {
    const cutoff = this.opts.now() - this.opts.sosTtlMs;
    return [...this.sos.values()].filter((s) => s.at >= cutoff).sort((a, b) => b.at - a.at);
  }

  activeBroadcasts(): BroadcastRecord[] {
    const now = this.opts.now();
    return [...this.broadcasts.values()]
      .filter((b) => b.expires_at > now)
      .sort((a, b) => (a.level === b.level ? b.at - a.at : a.level === 'emergency' ? -1 : 1));
  }

  beaconsForGroup(tag: string): BeaconRecord[] {
    const cutoff = this.opts.now() - this.opts.beaconTtlMs;
    return [...this.beacons.values()].filter((b) => b.body.group === tag && b.at >= cutoff);
  }

  /** Order-independent fingerprint of everything replicated. Equal on converged phones. */
  fingerprint(): string {
    const q = [...this.queue.values()].map((r) => `${r.vendor_id}|${r.origin}|${r.hlc}`).sort();
    const b = [...this.beacons.values()].map((r) => `${r.origin}|${r.hlc}`).sort();
    const s = [...this.sos.keys()].sort();
    const c = [...this.broadcasts.keys()].sort();
    return JSON.stringify({ q, b, s, c });
  }
}
