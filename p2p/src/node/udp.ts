import { createSocket, type RemoteInfo, type Socket } from 'node:dgram';
import { randomBytes } from 'node:crypto';
import type { Transport, TransportEvents } from '../transport.ts';

/**
 * Local-network transport: phones or laptops on the same Wi-Fi or hotspot find
 * each other and exchange frames directly, with no internet and no server.
 *
 * - Discovery: every 2 s each node announces itself on a multicast group (and,
 *   as a fallback for hotspots that drop multicast, by UDP broadcast).
 * - Data: frames go unicast to the peer's own data port.
 * - A peer that stays silent for 8 s is considered out of range.
 *
 * Several nodes can run on one machine (each has its own data port).
 */

export interface UdpTransportOptions {
  discoveryPort?: number;
  multicastGroup?: string;
  announceMs?: number;
  peerTimeoutMs?: number;
  /** Also announce by UDP broadcast (255.255.255.255). Default true. */
  broadcastFallback?: boolean;
}

const MAGIC = 'SFM1';

interface PeerAddr {
  ip: string;
  port: number;
  lastSeen: number;
}

export class UdpTransport implements Transport {
  readonly address = randomBytes(6).toString('hex');
  private readonly opts: Required<UdpTransportOptions>;
  private readonly peers = new Map<string, PeerAddr>();
  private discovery: Socket | null = null;
  private data: Socket | null = null;
  private timer: NodeJS.Timeout | null = null;
  private events: TransportEvents | null = null;

  constructor(opts: UdpTransportOptions = {}) {
    this.opts = {
      discoveryPort: 41234,
      multicastGroup: '239.255.42.99',
      announceMs: 2000,
      peerTimeoutMs: 8000,
      broadcastFallback: true,
      ...opts,
    };
  }

  async start(events: TransportEvents): Promise<void> {
    this.events = events;

    this.data = createSocket({ type: 'udp4' });
    this.data.on('message', (msg, rinfo) => this.onData(msg, rinfo));
    await new Promise<void>((resolve) => this.data!.bind(0, resolve));
    this.data.setBroadcast(true);

    this.discovery = createSocket({ type: 'udp4', reuseAddr: true });
    this.discovery.on('message', (msg, rinfo) => this.onAnnounce(msg, rinfo));
    await new Promise<void>((resolve) => this.discovery!.bind(this.opts.discoveryPort, resolve));
    try {
      this.discovery.addMembership(this.opts.multicastGroup);
      this.discovery.setMulticastLoopback(true);
      this.discovery.setMulticastTTL(1);
    } catch {
      // No multicast on this interface: broadcast fallback still works.
    }

    const tick = (): void => {
      this.announce();
      this.prune();
    };
    tick();
    this.timer = setInterval(tick, this.opts.announceMs);
  }

  async stop(): Promise<void> {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
    for (const link of [...this.peers.keys()]) this.drop(link);
    await Promise.all(
      [this.discovery, this.data].map((s) => (s ? new Promise<void>((resolve) => s.close(() => resolve())) : undefined)),
    );
    this.discovery = this.data = null;
    this.events = null;
  }

  links(): string[] {
    return [...this.peers.keys()];
  }

  send(link: string, bytes: Uint8Array): void {
    const peer = this.peers.get(link);
    if (!peer || !this.data) return;
    const id = Buffer.from(this.address, 'utf8');
    const packet = Buffer.concat([Buffer.from([id.length]), id, Buffer.from(bytes)]);
    this.data.send(packet, peer.port, peer.ip);
  }

  private announce(): void {
    if (!this.data) return;
    const msg = Buffer.from(`${MAGIC}|${this.address}|${this.data.address().port}`);
    this.data.send(msg, this.opts.discoveryPort, this.opts.multicastGroup, () => undefined);
    if (this.opts.broadcastFallback) this.data.send(msg, this.opts.discoveryPort, '255.255.255.255', () => undefined);
  }

  private onAnnounce(msg: Buffer, rinfo: RemoteInfo): void {
    const [magic, address, port] = msg.toString('utf8').split('|');
    if (magic !== MAGIC || !address || address === this.address || !/^[0-9a-f]{12}$/.test(address)) return;
    const p = Number(port);
    if (!Number.isInteger(p) || p <= 0 || p > 65535) return;
    this.see(address, rinfo.address, p);
  }

  private onData(msg: Buffer, rinfo: RemoteInfo): void {
    const len = msg[0];
    if (!len || msg.length <= 1 + len) return;
    const from = msg.subarray(1, 1 + len).toString('utf8');
    if (!/^[0-9a-f]{12}$/.test(from) || from === this.address) return;
    this.see(from, rinfo.address, rinfo.port);
    void this.events?.frame(from, new Uint8Array(msg.subarray(1 + len)));
  }

  private see(address: string, ip: string, port: number): void {
    const known = this.peers.get(address);
    this.peers.set(address, { ip, port, lastSeen: Date.now() });
    if (!known) void this.events?.up(address);
  }

  private prune(): void {
    const cutoff = Date.now() - this.opts.peerTimeoutMs;
    for (const [link, peer] of this.peers) if (peer.lastSeen < cutoff) this.drop(link);
  }

  private drop(link: string): void {
    if (this.peers.delete(link)) this.events?.down(link);
  }
}
