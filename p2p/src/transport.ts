/**
 * A transport moves opaque frames between this phone and the phones currently in
 * range. The mesh logic does not care whether a link is Bluetooth LE, Wi-Fi
 * Direct, a local hotspot (UDP) or an in-memory link in a simulation.
 *
 * Implementations in this folder: `transports/memory.ts` (tests, simulator) and
 * `node/udp.ts` (laptops/phones on the same local network, no internet needed).
 */
export interface TransportEvents {
  /** A frame arrived from `link`. */
  frame(link: string, bytes: Uint8Array): void | Promise<void>;
  /** A new phone came into range. */
  up(link: string): void | Promise<void>;
  /** A phone went out of range. */
  down(link: string): void;
}

export interface Transport {
  /** This phone's address on this transport (not the same as its peer id). */
  readonly address: string;
  start(events: TransportEvents): Promise<void>;
  stop(): Promise<void>;
  send(link: string, bytes: Uint8Array): void;
  links(): string[];
}
