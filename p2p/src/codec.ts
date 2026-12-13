import type { Frame } from './types.ts';

/** Hard cap for one frame on the wire. BLE and UDP both handle this comfortably. */
export const MAX_FRAME_BYTES = 8 * 1024;

const encoder = new TextEncoder();
const decoder = new TextDecoder('utf-8', { fatal: true });

export type Bytes = Uint8Array<ArrayBuffer>;

export const utf8 = (s: string): Bytes => encoder.encode(s);
export const fromUtf8 = (b: Uint8Array): string => decoder.decode(b);

export function toB64url(bytes: Uint8Array): string {
  let bin = '';
  for (const byte of bytes) bin += String.fromCharCode(byte);
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export function fromB64url(s: string): Bytes {
  if (!/^[A-Za-z0-9_-]*$/.test(s)) throw new Error('invalid base64url');
  const b64 = s.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (s.length % 4)) % 4);
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

/**
 * Deterministic JSON: object keys sorted, no whitespace. Two phones that hold the
 * same envelope always produce the same bytes, which is what the signature covers.
 */
export function canonicalJson(value: unknown): string {
  if (value === null || typeof value !== 'object') {
    if (typeof value === 'number' && !Number.isFinite(value)) throw new Error('non-finite number');
    if (value === undefined) throw new Error('undefined is not serialisable');
    return JSON.stringify(value);
  }
  if (Array.isArray(value)) return `[${value.map(canonicalJson).join(',')}]`;
  const entries = Object.entries(value as Record<string, unknown>)
    .filter(([, v]) => v !== undefined)
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
  return `{${entries.map(([k, v]) => `${JSON.stringify(k)}:${canonicalJson(v)}`).join(',')}}`;
}

/** The part of an envelope covered by the author's signature (everything except ttl, hops, sig). */
export interface Signable {
  v: 1;
  kind: string;
  origin: string;
  pub: string;
  seq: number;
  hlc: string;
  body: unknown;
}

export function signedBytes(e: Signable): Bytes {
  const { v, kind, origin, pub, seq, hlc, body } = e;
  return utf8(canonicalJson({ v, kind, origin, pub, seq, hlc, body }));
}

export function encodeFrame(frame: Frame): Bytes {
  const bytes = utf8(canonicalJson(frame));
  if (bytes.byteLength > MAX_FRAME_BYTES) throw new Error(`frame too large: ${bytes.byteLength} bytes`);
  return bytes;
}

/** Parses untrusted bytes. Returns null instead of throwing so a bad peer cannot crash a node. */
export function decodeFrame(bytes: Uint8Array): Frame | null {
  if (bytes.byteLength > MAX_FRAME_BYTES) return null;
  try {
    const parsed: unknown = JSON.parse(fromUtf8(bytes));
    if (!parsed || typeof parsed !== 'object') return null;
    const f = parsed as { t?: unknown };
    if (f.t === 'env' || f.t === 'hello') return parsed as Frame;
    return null;
  } catch {
    return null;
  }
}
