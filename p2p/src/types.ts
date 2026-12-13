/**
 * Wire types for StageFlow Mesh.
 *
 * Every piece of data that travels between phones is an Envelope: signed once by
 * its author (Ed25519), then relayed hop by hop until its TTL runs out. Relays
 * never re-sign; they only decrement `ttl` and increment `hops`, which are left
 * out of the signature on purpose.
 */

export type PeerId = string;

/** Queue buckets, identical to `POST /api/v1/queues/report` (MAP.md §5.7). */
export type QueueBucket = '0-5' | '5-10' | '10-20' | '20+';

export const QUEUE_BUCKETS: readonly QueueBucket[] = ['0-5', '5-10', '10-20', '20+'];

/** An attendee saw the queue at a stand. Same body as the REST report, plus where it was seen from. */
export interface QueueBody {
  vendor_id: string;
  bucket: QueueBucket;
}

/** Friend location beacon. Encrypted end to end with the group key; relays only see `group`. */
export interface BeaconBody {
  /** Public group tag derived from the group code (not the key). */
  group: string;
  /** base64url AES-GCM nonce. */
  iv: string;
  /** base64url AES-GCM ciphertext of a FriendLocation. */
  data: string;
}

export interface FriendLocation {
  name: string;
  zone_id: string;
  note?: string;
}

export type SosTopic = 'medical' | 'lost_child' | 'security' | 'fire' | 'other';

export const SOS_TOPICS: readonly SosTopic[] = ['medical', 'lost_child', 'security', 'fire', 'other'];

/** An attendee asks for help. Shown to nearby phones and to any steward/medic phone in range. */
export interface SosBody {
  zone_id: string;
  topic: SosTopic;
  note?: string;
}

/**
 * Organizer broadcast. Only accepted when signed by a peer listed in the
 * trusted organizer keys, so nobody in the crowd can fake an evacuation.
 */
export interface BroadcastBody {
  level: 'info' | 'emergency';
  title: string;
  body: string;
  zone_id?: string;
  /** Mirrors the AI action the app already handles (`open_emergency`). */
  action?: 'open_emergency';
  /** Unix ms after which phones stop showing and relaying it. */
  expires_at: number;
}

export interface BodyByKind {
  queue: QueueBody;
  beacon: BeaconBody;
  sos: SosBody;
  broadcast: BroadcastBody;
}

export type Kind = keyof BodyByKind;

export const KINDS: readonly Kind[] = ['queue', 'beacon', 'sos', 'broadcast'];

export interface Envelope<K extends Kind = Kind> {
  v: 1;
  kind: K;
  /** Author peer id = first 16 chars of base64url(SHA-256(pub)). */
  origin: PeerId;
  /** Author public key, raw Ed25519, base64url. */
  pub: string;
  /** Per-author sequence number, starts at 1, never reused. */
  seq: number;
  /** Hybrid logical clock stamp of the author (see clock.ts). */
  hlc: string;
  body: BodyByKind[K];
  /** Remaining hops. Not signed. */
  ttl: number;
  /** Hops travelled so far. Not signed. */
  hops: number;
  /** base64url Ed25519 signature over the canonical signed part. */
  sig: string;
}

export type AnyEnvelope = { [K in Kind]: Envelope<K> }[Kind];

/** Per-author highest sequence number a node holds: used for anti-entropy. */
export type Summary = Record<PeerId, number>;

/** Frames exchanged over a transport link. */
export type Frame =
  | { t: 'env'; e: AnyEnvelope }
  | { t: 'hello'; peer: PeerId; summary: Summary };

export const envelopeId = (e: { origin: PeerId; seq: number }): string => `${e.origin}:${e.seq}`;
