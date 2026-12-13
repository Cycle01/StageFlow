import { fromB64url, toB64url, utf8, type Bytes } from './codec.ts';
import type { PeerId } from './types.ts';

/**
 * Device identity: an Ed25519 key pair created on the phone, never sent anywhere
 * except its public half. Uses Web Crypto only, so the same code runs in Node,
 * browsers and any React Native runtime that provides `crypto.subtle`.
 */
export interface Identity {
  peerId: PeerId;
  /** Raw public key, base64url. */
  pub: string;
  sign(data: Bytes): Promise<Bytes>;
}

export interface StoredIdentity {
  /** PKCS#8 private key, base64url. Keep it in secure storage on the device. */
  pkcs8: string;
  pub: string;
}

const subtle = (): SubtleCrypto => {
  const s = globalThis.crypto?.subtle;
  if (!s) throw new Error('Web Crypto (crypto.subtle) is not available in this runtime');
  return s;
};

const ED25519 = { name: 'Ed25519' } as const;

export async function peerIdFromPub(pub: string): Promise<PeerId> {
  const digest = new Uint8Array(await subtle().digest('SHA-256', fromB64url(pub)));
  return toB64url(digest).slice(0, 16);
}

function wrap(privateKey: CryptoKey, pub: string, peerId: PeerId): Identity {
  return {
    peerId,
    pub,
    async sign(data) {
      return new Uint8Array(await subtle().sign(ED25519, privateKey, data));
    },
  };
}

export async function createIdentity(): Promise<{ identity: Identity; stored: StoredIdentity }> {
  const pair = (await subtle().generateKey(ED25519, true, ['sign', 'verify'])) as CryptoKeyPair;
  const pub = toB64url(new Uint8Array(await subtle().exportKey('raw', pair.publicKey)));
  const pkcs8 = toB64url(new Uint8Array(await subtle().exportKey('pkcs8', pair.privateKey)));
  const identity = wrap(pair.privateKey, pub, await peerIdFromPub(pub));
  return { identity, stored: { pkcs8, pub } };
}

export async function loadIdentity(stored: StoredIdentity): Promise<Identity> {
  const key = await subtle().importKey('pkcs8', fromB64url(stored.pkcs8), ED25519, false, ['sign']);
  return wrap(key, stored.pub, await peerIdFromPub(stored.pub));
}

const verifyKeys = new Map<string, Promise<CryptoKey>>();

/** Verifies an Ed25519 signature. Imported public keys are cached per author. */
export async function verifySignature(pub: string, data: Bytes, sig: string): Promise<boolean> {
  try {
    let key = verifyKeys.get(pub);
    if (!key) {
      key = subtle().importKey('raw', fromB64url(pub), ED25519, false, ['verify']);
      verifyKeys.set(pub, key);
      if (verifyKeys.size > 10_000) verifyKeys.delete(verifyKeys.keys().next().value as string);
    }
    return await subtle().verify(ED25519, await key, fromB64url(sig), data);
  } catch {
    verifyKeys.delete(pub);
    return false;
  }
}

export async function sha256(text: string): Promise<Bytes> {
  return new Uint8Array(await subtle().digest('SHA-256', utf8(text)));
}
