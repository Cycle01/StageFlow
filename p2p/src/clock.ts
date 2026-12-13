/**
 * Hybrid logical clock (Kulkarni et al., 2014).
 *
 * Phone clocks at a festival drift and some are set by hand. An HLC stays close to
 * wall time but still orders causally related events correctly: a report written
 * after reading another one always sorts after it, even if the author's clock is
 * behind. Stamps are fixed-width strings, so plain string comparison orders them.
 *
 * Format: `<wall ms, 13 digits>.<counter, 4 digits>.<node id>`
 */

const WALL_DIGITS = 13;
const COUNTER_DIGITS = 4;
/** Remote stamps further than this in the future are clamped, so one bad clock cannot drag everyone forward. */
export const MAX_DRIFT_MS = 5 * 60_000;

export interface HlcParts {
  wall: number;
  counter: number;
  node: string;
}

export function formatHlc({ wall, counter, node }: HlcParts): string {
  return `${String(wall).padStart(WALL_DIGITS, '0')}.${String(counter).padStart(COUNTER_DIGITS, '0')}.${node}`;
}

export function parseHlc(stamp: string): HlcParts | null {
  const m = /^(\d{13})\.(\d{4})\.([A-Za-z0-9_-]{1,32})$/.exec(stamp);
  if (!m) return null;
  return { wall: Number(m[1]), counter: Number(m[2]), node: m[3]! };
}

export const compareHlc = (a: string, b: string): number => (a < b ? -1 : a > b ? 1 : 0);

export class HybridClock {
  private wall = 0;
  private counter = 0;

  constructor(
    private readonly node: string,
    private readonly now: () => number = Date.now,
  ) {}

  /** Stamp for a local event (sending a message). */
  tick(): string {
    const pt = this.now();
    if (pt > this.wall) {
      this.wall = pt;
      this.counter = 0;
    } else {
      this.counter++;
    }
    return this.stamp();
  }

  /** Merge a stamp received from another phone. Returns false if the stamp is unusable. */
  observe(remote: string): boolean {
    const r = parseHlc(remote);
    if (!r) return false;
    const pt = this.now();
    const rWall = Math.min(r.wall, pt + MAX_DRIFT_MS);
    const maxWall = Math.max(this.wall, rWall, pt);
    if (maxWall === this.wall && maxWall === rWall) this.counter = Math.max(this.counter, r.counter) + 1;
    else if (maxWall === this.wall) this.counter++;
    else if (maxWall === rWall) this.counter = r.counter + 1;
    else this.counter = 0;
    this.wall = maxWall;
    return true;
  }

  private stamp(): string {
    if (this.counter > 9999) {
      // Counter overflow: borrow one millisecond instead of breaking the fixed width.
      this.wall++;
      this.counter = 0;
    }
    return formatHlc({ wall: this.wall, counter: this.counter, node: this.node });
  }
}
