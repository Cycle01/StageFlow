import { fromB64url, fromUtf8, toB64url, utf8 } from './codec.ts';
import type { BeaconBody, FriendLocation } from './types.ts';

/**
 * Friend groups. Friends share a short code (QR or typed); every phone derives the
 * same AES-256-GCM key from it. Location beacons are sealed with that key, so the
 * strangers whose phones relay them learn nothing beyond an opaque group tag.
 */

const SALT = utf8('stageflow-mesh/v1/group');
const ITERATIONS = 150_000;
const CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'; // no 0/O, 1/I/L

export interface Group {
  /** Public tag carried in clear inside beacons. */
  tag: string;
  seal(location: FriendLocation): Promise<BeaconBody>;
  /** Returns null when the beacon is not for this group or was tampered with. */
  open(body: BeaconBody): Promise<FriendLocation | null>;
}

export function normalizeGroupCode(code: string): string {
  return code.toUpperCase().replace(/[^A-Z0-9]/g, '');
}

/** 10 characters from a 31-symbol alphabet ≈ 49 bits. Shown to users as XXXXX-XXXXX. */
export function generateGroupCode(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(10));
  const chars = [...bytes].map((b) => CODE_ALPHABET[b % CODE_ALPHABET.length]).join('');
  return `${chars.slice(0, 5)}-${chars.slice(5)}`;
}

export async function joinGroup(code: string): Promise<Group> {
  const normalized = normalizeGroupCode(code);
  if (normalized.length < 8) throw new Error('group code must have at least 8 letters or digits');

  const base = await crypto.subtle.importKey('raw', utf8(normalized), 'PBKDF2', false, ['deriveBits']);
  const bits = new Uint8Array(
    await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: SALT, iterations: ITERATIONS }, base, 512),
  );
  const key = await crypto.subtle.importKey('raw', bits.slice(0, 32), 'AES-GCM', false, ['encrypt', 'decrypt']);
  const tag = toB64url(bits.slice(32, 41));
  const aad = utf8(`stageflow-mesh/v1/beacon/${tag}`);

  return {
    tag,
    async seal(location) {
      const iv = crypto.getRandomValues(new Uint8Array(12));
      const plain = utf8(JSON.stringify(location));
      const data = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: aad }, key, plain));
      return { group: tag, iv: toB64url(iv), data: toB64url(data) };
    },
    async open(body) {
      if (body.group !== tag) return null;
      try {
        const plain = await crypto.subtle.decrypt(
          { name: 'AES-GCM', iv: fromB64url(body.iv), additionalData: aad },
          key,
          fromB64url(body.data),
        );
        const parsed = JSON.parse(fromUtf8(new Uint8Array(plain))) as FriendLocation;
        if (typeof parsed.name !== 'string' || typeof parsed.zone_id !== 'string') return null;
        return parsed;
      } catch {
        return null;
      }
    },
  };
}
