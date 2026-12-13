import { compareHlc, HybridClock, MAX_DRIFT_MS, parseHlc } from './clock.ts';
import { decodeFrame, encodeFrame, signedBytes, toB64url } from './codec.ts';
import { peerIdFromPub, verifySignature, type Identity } from './identity.ts';
import { MeshState, type MeshStateOptions } from './state.ts';
import type { Transport } from './transport.ts';
import {
  envelopeId,
  KINDS,
  type AnyEnvelope,
  type BodyByKind,
  type Envelope,
  type Frame,
  type Kind,
  type PeerId,
  type Summary,
} from './types.ts';
import { checkBody } from './validate.ts';

/** How far each kind travels by default (hops). Safety messages go furthest. */
export const DEFAULT_TTL: Record<Kind, number> = { queue: 6, beacon: 8, sos: 10, broadcast: 16 };
export const MAX_TTL = 16;

export type RejectReason =
  | 'malformed'
  | 'bad_signature'
  | 'origin_mismatch'
  | 'bad_clock'
  | 'too_old'
  | 'untrusted_broadcast'
  | 'expired'
  | 'rate_limited'
  | `app:${string}`
  | string;

export interface MeshNodeOptions {
  identity: Identity;
  transport: Transport;
  state: MeshStateOptions;
  /** Peer ids allowed to send `broadcast` (organizer and steward phones). */
  trustedBroadcasters?: Iterable<PeerId>;
  /** Extra check against festival data (see bridge/app.ts). Return a reason to reject. */
  validate?: (env: AnyEnvelope) => string | null;
  /** One queue report per author per vendor per this many ms. Default 10 min (MAP.md §5.7). */
  queueCooldownMs?: number;
  /** At most this many SOS per author per 10 minutes. Default 3. */
  sosBurst?: number;
  /** Envelopes kept for catching up phones that come into range later. Default 4000. */
  logCapacity?: number;
  /** Ids remembered for de-duplication. Default 20000. */
  seenCapacity?: number;
  /** Envelopes older than this are dropped outright. Default 6 h. */
  maxAgeMs?: number;
  /** Continue numbering after a restart (persist `node.seq` on the device). */
  startSeq?: number;
  now?: () => number;
}

export interface MeshStats {
  accepted: number;
  duplicates: number;
  rejected: number;
  relayed: number;
  framesIn: number;
  framesOut: number;
}

type Listener<T> = (value: T) => void;

interface Events {
  accept: AnyEnvelope;
  change: AnyEnvelope;
  reject: { reason: RejectReason; link: string | null; env?: unknown };
  'peer-up': { link: string; peer: PeerId };
  'peer-down': { link: string; peer: PeerId | null };
}

/** Insertion-ordered set with a size cap: the oldest entries fall out first. */
class BoundedSet {
  private readonly items = new Set<string>();
  constructor(private readonly capacity: number) {}
  has(k: string): boolean {
    return this.items.has(k);
  }
  add(k: string): void {
    this.items.add(k);
    if (this.items.size > this.capacity) this.items.delete(this.items.values().next().value as string);
  }
}

/**
 * One phone in the mesh. Verifies, de-duplicates, applies and relays envelopes
 * (flooding with TTL), and catches up phones that come into range with an
 * anti-entropy exchange, so messages also travel by people walking between
 * groups that are never in range at the same time (store-carry-forward).
 */
export class MeshNode {
  readonly peerId: PeerId;
  readonly state: MeshState;
  readonly stats: MeshStats = { accepted: 0, duplicates: 0, rejected: 0, relayed: 0, framesIn: 0, framesOut: 0 };
  seq: number;

  private readonly opts: MeshNodeOptions;
  private readonly clock: HybridClock;
  private readonly now: () => number;
  private readonly trusted: Set<PeerId>;
  private readonly seen: BoundedSet;
  private readonly log = new Map<string, AnyEnvelope>();
  private readonly linkPeers = new Map<string, PeerId | null>();
  private readonly sosTimes = new Map<PeerId, number[]>();
  private readonly listeners = new Map<keyof Events, Set<Listener<never>>>();
  private running = false;

  constructor(opts: MeshNodeOptions) {
    this.opts = opts;
    this.peerId = opts.identity.peerId;
    this.now = opts.now ?? Date.now;
    this.clock = new HybridClock(this.peerId, this.now);
    this.state = new MeshState({ now: this.now, ...opts.state });
    this.trusted = new Set(opts.trustedBroadcasters ?? []);
    this.seen = new BoundedSet(opts.seenCapacity ?? 20_000);
    this.seq = opts.startSeq ?? 0;
  }

  on<E extends keyof Events>(event: E, fn: Listener<Events[E]>): () => void {
    const set = this.listeners.get(event) ?? new Set<Listener<never>>();
    this.listeners.set(event, set);
    set.add(fn as Listener<never>);
    return () => set.delete(fn as Listener<never>);
  }

  private emit<E extends keyof Events>(event: E, value: Events[E]): void {
    for (const fn of this.listeners.get(event) ?? []) (fn as Listener<Events[E]>)(value);
  }

  async start(): Promise<void> {
    if (this.running) return;
    this.running = true;
    await this.opts.transport.start({
      frame: (link, bytes) => this.onFrame(link, bytes),
      up: (link) => this.onLinkUp(link),
      down: (link) => this.onLinkDown(link),
    });
    for (const link of this.opts.transport.links()) this.onLinkUp(link);
  }

  async stop(): Promise<void> {
    this.running = false;
    await this.opts.transport.stop();
    this.linkPeers.clear();
  }

  /** Phones currently in range, by transport link. */
  neighbours(): { link: string; peer: PeerId | null }[] {
    return [...this.linkPeers.entries()].map(([link, peer]) => ({ link, peer }));
  }

  /** True when this phone holds the envelope with this id (`origin:seq`). */
  holds(id: string): boolean {
    return this.log.has(id);
  }

  trust(peer: PeerId): void {
    this.trusted.add(peer);
  }

  // ---------------------------------------------------------------- publishing

  /** Signs and sends a new message from this phone. Throws if local rules refuse it. */
  async publish<K extends Kind>(kind: K, body: BodyByKind[K], ttl = DEFAULT_TTL[kind]): Promise<Envelope<K>> {
    const draft = {
      v: 1 as const,
      kind,
      origin: this.peerId,
      pub: this.opts.identity.pub,
      seq: this.seq + 1,
      hlc: this.clock.tick(),
      body,
    };
    const sig = toB64url(await this.opts.identity.sign(signedBytes(draft)));
    const env = { ...draft, ttl: Math.min(Math.max(1, ttl), MAX_TTL), hops: 0, sig } as Envelope<K>;

    const reason = this.policy(env as AnyEnvelope);
    if (reason) throw new Error(`publish refused: ${reason}`);
    this.seq = draft.seq;
    this.accept(env as AnyEnvelope, null);
    return env;
  }

  // ---------------------------------------------------------------- receiving

  private onLinkUp(link: string): void {
    if (this.linkPeers.has(link)) return;
    this.linkPeers.set(link, null);
    this.sendFrame(link, { t: 'hello', peer: this.peerId, summary: this.summary() });
  }

  private onLinkDown(link: string): void {
    const peer = this.linkPeers.get(link) ?? null;
    if (this.linkPeers.delete(link)) this.emit('peer-down', { link, peer });
  }

  private async onFrame(link: string, bytes: Uint8Array): Promise<void> {
    if (!this.running) return;
    this.stats.framesIn++;
    if (!this.linkPeers.has(link)) this.linkPeers.set(link, null);
    const frame = decodeFrame(bytes);
    if (!frame) return this.reject('malformed', link);
    if (frame.t === 'hello') return this.onHello(link, frame);
    return this.onEnvelope(link, frame.e);
  }

  private onHello(link: string, frame: Extract<Frame, { t: 'hello' }>): void {
    if (typeof frame.peer !== 'string' || !frame.summary || typeof frame.summary !== 'object') {
      return this.reject('malformed', link);
    }
    const known = this.linkPeers.get(link);
    this.linkPeers.set(link, frame.peer);
    if (!known) this.emit('peer-up', { link, peer: frame.peer });
    // Send everything this phone holds that the other phone is missing.
    for (const env of this.log.values()) {
      const theirs = frame.summary[env.origin];
      if (typeof theirs === 'number' && env.seq <= theirs) continue;
      if (this.isExpired(env) || this.isStale(env)) continue;
      // Catch-up copies always arrive, even with no hops left: that is how news
      // crosses between groups of phones that are never in range together.
      const carried = { ...env, ttl: Math.max(1, env.ttl - 1), hops: env.hops + 1 } as AnyEnvelope;
      this.sendFrame(link, { t: 'env', e: carried });
    }
  }

  /** Old enough that nobody would show it any more, so not worth carrying to new phones. */
  private isStale(env: AnyEnvelope): boolean {
    const age = this.now() - (parseHlc(env.hlc)?.wall ?? 0);
    const limit = { queue: 20, beacon: 15, sos: 30, broadcast: Infinity }[env.kind] * 60_000;
    return age > limit;
  }

  private async onEnvelope(link: string, raw: unknown): Promise<void> {
    if (!isEnvelopeShape(raw)) return this.reject('malformed', link, raw);
    const env = raw;
    const id = envelopeId(env);
    if (this.seen.has(id)) {
      this.stats.duplicates++;
      return;
    }
    if ((await peerIdFromPub(env.pub)) !== env.origin) return this.reject('origin_mismatch', link, env);
    if (!(await verifySignature(env.pub, signedBytes(env), env.sig))) return this.reject('bad_signature', link, env);
    // Re-check after the awaits: the same envelope may have arrived on another link meanwhile.
    if (this.seen.has(id)) {
      this.stats.duplicates++;
      return;
    }
    const reason = this.policy(env);
    if (reason) {
      // Only signed-and-verified ids are remembered, so a forged frame cannot block the real one.
      this.seen.add(id);
      return this.reject(reason, link, env);
    }
    this.clock.observe(env.hlc);
    this.accept(env, link);
  }

  /** Rules every envelope must pass, local or remote. */
  private policy(env: AnyEnvelope): RejectReason | null {
    const bodyIssue = checkBody(env);
    if (bodyIssue) return bodyIssue;
    const stamp = parseHlc(env.hlc);
    const now = this.now();
    if (!stamp || stamp.node !== env.origin) return 'bad_clock';
    if (stamp.wall > now + MAX_DRIFT_MS) return 'bad_clock';
    if (stamp.wall < now - (this.opts.maxAgeMs ?? 6 * 3600_000)) return 'too_old';
    if (this.isExpired(env)) return 'expired';

    if (env.kind === 'broadcast' && !this.trusted.has(env.origin)) return 'untrusted_broadcast';
    if (env.kind === 'queue') {
      const prev = this.state.lastQueueReport(env.origin, env.body.vendor_id);
      const cooldown = this.opts.queueCooldownMs ?? 10 * 60_000;
      // A newer report from the same person for the same stand inside the cooldown is refused.
      if (prev && compareHlc(env.hlc, prev.hlc) > 0 && stamp.wall - prev.at < cooldown) return 'rate_limited';
    }
    if (env.kind === 'sos') {
      const recent = (this.sosTimes.get(env.origin) ?? []).filter((t) => Math.abs(stamp.wall - t) < 10 * 60_000);
      if (recent.length >= (this.opts.sosBurst ?? 3)) return 'rate_limited';
    }
    const appIssue = this.opts.validate?.(env);
    if (appIssue) return `app:${appIssue}`;
    return null;
  }

  private accept(env: AnyEnvelope, fromLink: string | null): void {
    const id = envelopeId(env);
    this.seen.add(id);
    this.stats.accepted++;
    if (env.kind === 'sos') {
      const wall = parseHlc(env.hlc)!.wall;
      this.sosTimes.set(env.origin, [...(this.sosTimes.get(env.origin) ?? []), wall].slice(-10));
    }

    // Keep a relay copy for catch-up, with the hop budget it still has.
    this.log.set(id, env);
    const cap = this.opts.logCapacity ?? 4000;
    if (this.log.size > cap) this.log.delete(this.log.keys().next().value as string);

    const changed = this.state.apply(env);
    this.emit('accept', env);
    if (changed) this.emit('change', env);

    // The author sends with the full budget; every relay spends one hop.
    const own = fromLink === null;
    if (own || env.ttl > 1) {
      const next = { ...env, ttl: own ? env.ttl : env.ttl - 1, hops: env.hops + 1 } as AnyEnvelope;
      for (const link of this.linkPeers.keys()) {
        if (link === fromLink) continue;
        this.sendFrame(link, { t: 'env', e: next });
        this.stats.relayed++;
      }
    }
  }

  private isExpired(env: AnyEnvelope): boolean {
    return env.kind === 'broadcast' && env.body.expires_at <= this.now();
  }

  /** Highest contiguous sequence number held per author, starting from 1. */
  summary(): Summary {
    const seqs = new Map<PeerId, Set<number>>();
    for (const env of this.log.values()) {
      const s = seqs.get(env.origin) ?? new Set<number>();
      s.add(env.seq);
      seqs.set(env.origin, s);
    }
    const out: Summary = {};
    for (const [origin, s] of seqs) {
      let n = 0;
      while (s.has(n + 1)) n++;
      out[origin] = n;
    }
    return out;
  }

  private sendFrame(link: string, frame: Frame): void {
    try {
      this.opts.transport.send(link, encodeFrame(frame));
      this.stats.framesOut++;
    } catch (err) {
      this.emit('reject', { reason: `send_failed:${(err as Error).message}`, link });
    }
  }

  private reject(reason: RejectReason, link: string | null, env?: unknown): void {
    this.stats.rejected++;
    this.emit('reject', { reason, link, env });
  }
}

function isEnvelopeShape(e: unknown): e is AnyEnvelope {
  if (!e || typeof e !== 'object') return false;
  const x = e as Record<string, unknown>;
  return (
    x.v === 1 &&
    KINDS.includes(x.kind as Kind) &&
    typeof x.origin === 'string' &&
    typeof x.pub === 'string' &&
    x.pub.length <= 64 &&
    Number.isSafeInteger(x.seq) &&
    (x.seq as number) > 0 &&
    typeof x.hlc === 'string' &&
    typeof x.sig === 'string' &&
    x.sig.length <= 128 &&
    Number.isSafeInteger(x.ttl) &&
    (x.ttl as number) >= 1 &&
    (x.ttl as number) <= MAX_TTL &&
    Number.isSafeInteger(x.hops) &&
    (x.hops as number) >= 0 &&
    typeof x.body === 'object' &&
    x.body !== null
  );
}
