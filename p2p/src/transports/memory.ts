import type { Transport, TransportEvents } from '../transport.ts';

/** Small deterministic PRNG (mulberry32) so simulations and tests are reproducible. */
export function seededRandom(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export interface MemoryNetworkOptions {
  /** Probability that a single frame is lost on a link (0..1). */
  loss?: number;
  seed?: number;
}

/**
 * In-process radio. Links are explicit (`connect`/`disconnect`), frames are
 * delivered asynchronously, and `settle()` waits until no frame is in flight.
 */
export class MemoryNetwork {
  private readonly transports = new Map<string, MemoryTransport>();
  private readonly edges = new Set<string>();
  private readonly inflight = new Set<Promise<void>>();
  private readonly random: () => number;
  private readonly loss: number;
  framesSent = 0;
  framesLost = 0;
  bytesSent = 0;

  constructor(opts: MemoryNetworkOptions = {}) {
    this.loss = opts.loss ?? 0;
    this.random = seededRandom(opts.seed ?? 1);
  }

  transport(address: string): MemoryTransport {
    if (this.transports.has(address)) throw new Error(`address in use: ${address}`);
    const t = new MemoryTransport(address, this);
    this.transports.set(address, t);
    return t;
  }

  private key(a: string, b: string): string {
    return a < b ? `${a}|${b}` : `${b}|${a}`;
  }

  isLinked(a: string, b: string): boolean {
    return this.edges.has(this.key(a, b));
  }

  connect(a: string, b: string): void {
    if (a === b || this.isLinked(a, b)) return;
    const ta = this.transports.get(a);
    const tb = this.transports.get(b);
    if (!ta?.events || !tb?.events) return;
    this.edges.add(this.key(a, b));
    this.track(ta.events.up(b));
    this.track(tb.events.up(a));
  }

  disconnect(a: string, b: string): void {
    if (!this.edges.delete(this.key(a, b))) return;
    this.transports.get(a)?.events?.down(b);
    this.transports.get(b)?.events?.down(a);
  }

  disconnectAll(address: string): void {
    for (const other of this.neighbours(address)) this.disconnect(address, other);
  }

  neighbours(address: string): string[] {
    const out: string[] = [];
    for (const edge of this.edges) {
      const [a, b] = edge.split('|') as [string, string];
      if (a === address) out.push(b);
      else if (b === address) out.push(a);
    }
    return out;
  }

  deliver(from: string, to: string, bytes: Uint8Array): void {
    if (!this.isLinked(from, to)) return;
    this.framesSent++;
    this.bytesSent += bytes.byteLength;
    if (this.loss > 0 && this.random() < this.loss) {
      this.framesLost++;
      return;
    }
    const target = this.transports.get(to);
    if (!target?.events) return;
    const copy = bytes.slice();
    this.track(Promise.resolve().then(() => target.events!.frame(from, copy)));
  }

  private track(result: void | Promise<void>): void {
    if (!result) return;
    const p = Promise.resolve(result).catch(() => undefined);
    this.inflight.add(p);
    void p.finally(() => this.inflight.delete(p));
  }

  /** Resolves once every frame (and every frame those frames caused) has been handled. */
  async settle(): Promise<void> {
    while (this.inflight.size > 0) await Promise.all([...this.inflight]);
  }
}

export class MemoryTransport implements Transport {
  events: TransportEvents | null = null;

  constructor(
    readonly address: string,
    private readonly network: MemoryNetwork,
  ) {}

  async start(events: TransportEvents): Promise<void> {
    this.events = events;
  }

  async stop(): Promise<void> {
    this.network.disconnectAll(this.address);
    this.events = null;
  }

  send(link: string, bytes: Uint8Array): void {
    this.network.deliver(this.address, link, bytes);
  }

  links(): string[] {
    return this.network.neighbours(this.address);
  }
}
