// Walkway-accurate routing over the official NIBIRU 2D map (works offline, no network, no native module).
//
// The zone graph (dijkstra.ts) stays the source of truth for walking MINUTES (MAP.md §4.3 parity with the
// backend and the AI). This module only answers "which line do I draw": it runs A* over the walkable grid
// generated from the official map image (navGrid.generated.ts), so the drawn route follows real walkways
// instead of cutting straight across stalls, lawns and stages.
import {
  GRID_TO_PX, METRES_PER_PX, NAV_CELL, NAV_COLS, NAV_RLE, NAV_ROWS, PX_TO_GRID,
} from '../../components/map/navGrid.generated';
import type { Point } from '../../types/api';

export type ImagePoint = { x: number; y: number };
export interface WalkPath {
  /** Smoothed polyline in official-image pixels (for the 2D map). */
  px: ImagePoint[];
  /** Same polyline in MAP.md grid units (for the 3D map and anything keyed on the 0..1000 grid). */
  grid: Point[];
  metres: number;
}

/** Cost per cell class: 0 blocked, 1 walkway, 2 lawn inside the fence, 3 walkway outside the fence. */
const WEIGHT = [Infinity, 1, 4.5, 2.2];
const N = NAV_COLS * NAV_ROWS;
let cells: Uint8Array | null = null;

function grid(): Uint8Array {
  if (cells) return cells;
  const out = new Uint8Array(N);
  let at = 0;
  for (let i = 0; i < NAV_RLE.length; i += 3) {
    const value = NAV_RLE.charCodeAt(i) - 48;
    const run = parseInt(NAV_RLE.slice(i + 1, i + 3), 36);
    out.fill(value, at, at + run);
    at += run;
  }
  // Keep only the largest connected walkable network; stray islands (labels, roofs) become blocked.
  const label = new Int32Array(N).fill(-1);
  const sizes: number[] = [];
  const queue = new Int32Array(N);
  for (let s = 0; s < N; s += 1) {
    if (!out[s] || label[s] !== -1) continue;
    const id = sizes.length;
    let head = 0, tail = 0;
    queue[tail++] = s; label[s] = id;
    while (head < tail) {
      const k = queue[head++];
      const x = k % NAV_COLS, y = (k - x) / NAV_COLS;
      for (let dy = -1; dy <= 1; dy += 1) for (let dx = -1; dx <= 1; dx += 1) {
        const nx = x + dx, ny = y + dy;
        if ((!dx && !dy) || nx < 0 || ny < 0 || nx >= NAV_COLS || ny >= NAV_ROWS) continue;
        const n = ny * NAV_COLS + nx;
        if (!out[n] || label[n] !== -1) continue;
        if (dx && dy && (!out[y * NAV_COLS + nx] || !out[ny * NAV_COLS + x])) continue;
        label[n] = id; queue[tail++] = n;
      }
    }
    sizes.push(tail);
  }
  const main = sizes.indexOf(Math.max(...sizes));
  for (let k = 0; k < N; k += 1) if (label[k] !== main) out[k] = 0;
  cells = out;
  return out;
}

export const gridToPx = (x: number, y: number): ImagePoint => ({
  x: GRID_TO_PX[0] * x + GRID_TO_PX[1] * y + GRID_TO_PX[2],
  y: GRID_TO_PX[3] * x + GRID_TO_PX[4] * y + GRID_TO_PX[5],
});
export const pxToGrid = (x: number, y: number): Point => ({
  x: PX_TO_GRID[0] * x + PX_TO_GRID[1] * y + PX_TO_GRID[2],
  y: PX_TO_GRID[3] * x + PX_TO_GRID[4] * y + PX_TO_GRID[5],
});

const cellOf = (p: ImagePoint) => {
  const cx = Math.max(0, Math.min(NAV_COLS - 1, Math.floor(p.x / NAV_CELL)));
  const cy = Math.max(0, Math.min(NAV_ROWS - 1, Math.floor(p.y / NAV_CELL)));
  return cy * NAV_COLS + cx;
};
const centre = (k: number): ImagePoint => ({
  x: (k % NAV_COLS) * NAV_CELL + NAV_CELL / 2, y: Math.floor(k / NAV_COLS) * NAV_CELL + NAV_CELL / 2,
});

/** Nearest walkway cell (prefers walkways inside the fence, then outside, then lawn) within ~60 m. */
function snap(k: number): number | null {
  const g = grid();
  if (g[k] === 1) return k;
  const kx = k % NAV_COLS, ky = Math.floor(k / NAV_COLS);
  let best: number | null = null, bestScore = Infinity;
  for (let r = 1; r <= 26; r += 1) {
    for (let dy = -r; dy <= r; dy += 1) {
      for (let dx = -r; dx <= r; dx += 1) {
        if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
        const x = kx + dx, y = ky + dy;
        if (x < 0 || y < 0 || x >= NAV_COLS || y >= NAV_ROWS) continue;
        const c = g[y * NAV_COLS + x];
        if (!c) continue;
        const score = Math.hypot(dx, dy) * (c === 1 ? 1 : c === 3 ? 1.6 : 2.4);
        if (score < bestScore) { bestScore = score; best = y * NAV_COLS + x; }
      }
    }
    if (best !== null && bestScore <= r) return best;
  }
  return best;
}

// Minimal binary heap keyed by f-score.
class Heap {
  private keys: number[] = [];
  private prio: number[] = [];
  get size() { return this.keys.length; }
  push(key: number, priority: number) {
    const { keys, prio } = this;
    let i = keys.length;
    keys.push(key); prio.push(priority);
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (prio[p] <= priority) break;
      keys[i] = keys[p]; prio[i] = prio[p]; i = p;
    }
    keys[i] = key; prio[i] = priority;
  }
  pop(): number {
    const { keys, prio } = this;
    const top = keys[0];
    const lastKey = keys.pop()!, lastPrio = prio.pop()!;
    if (keys.length) {
      let i = 0;
      for (;;) {
        const l = i * 2 + 1, r = l + 1;
        let m = i, mp = lastPrio;
        if (l < keys.length && prio[l] < mp) { m = l; mp = prio[l]; }
        if (r < keys.length && prio[r] < mp) { m = r; }
        if (m === i) break;
        keys[i] = keys[m]; prio[i] = prio[m]; i = m;
      }
      keys[i] = lastKey; prio[i] = lastPrio;
    }
    return top;
  }
}

const DIRS = [[1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1], [1, 1, Math.SQRT2], [1, -1, Math.SQRT2], [-1, 1, Math.SQRT2], [-1, -1, Math.SQRT2]];

function astar(start: number, goal: number): number[] | null {
  const g = grid();
  const cost = new Float32Array(N).fill(Infinity);
  const from = new Int32Array(N).fill(-1);
  const closed = new Uint8Array(N);
  const gx = goal % NAV_COLS, gy = Math.floor(goal / NAV_COLS);
  const h = (k: number) => {
    const dx = Math.abs(k % NAV_COLS - gx), dy = Math.abs(Math.floor(k / NAV_COLS) - gy);
    return Math.max(dx, dy) + (Math.SQRT2 - 1) * Math.min(dx, dy);
  };
  const open = new Heap();
  cost[start] = 0;
  open.push(start, h(start));
  while (open.size) {
    const k = open.pop();
    if (k === goal) break;
    if (closed[k]) continue;
    closed[k] = 1;
    const x = k % NAV_COLS, y = Math.floor(k / NAV_COLS);
    for (const [dx, dy, d] of DIRS) {
      const nx = x + dx, ny = y + dy;
      if (nx < 0 || ny < 0 || nx >= NAV_COLS || ny >= NAV_ROWS) continue;
      const n = ny * NAV_COLS + nx;
      const w = WEIGHT[g[n]];
      if (w === Infinity || closed[n]) continue;
      // No diagonal squeeze between two blocked cells.
      if (dx && dy && (!g[y * NAV_COLS + nx] || !g[ny * NAV_COLS + x])) continue;
      const next = cost[k] + d * w;
      if (next < cost[n]) {
        cost[n] = next; from[n] = k;
        open.push(n, next + h(n));
      }
    }
  }
  if (from[goal] === -1 && goal !== start) return null;
  const path: number[] = [];
  for (let k = goal; k !== -1; k = from[k]) path.push(k);
  return path.reverse();
}

/** Cells on the segment a→b never get worse than the worst cell class the raw path already used there. */
function clear(a: number, b: number, maxWeight: number) {
  const g = grid();
  let x0 = a % NAV_COLS, y0 = Math.floor(a / NAV_COLS);
  const x1 = b % NAV_COLS, y1 = Math.floor(b / NAV_COLS);
  const dx = Math.abs(x1 - x0), dy = -Math.abs(y1 - y0), sx = x0 < x1 ? 1 : -1, sy = y0 < y1 ? 1 : -1;
  let err = dx + dy;
  for (;;) {
    if (WEIGHT[g[y0 * NAV_COLS + x0]] > maxWeight) return false;
    if (x0 === x1 && y0 === y1) return true;
    const e2 = 2 * err;
    if (e2 >= dy) { err += dy; x0 += sx; }
    if (e2 <= dx) { err += dx; y0 += sy; }
  }
}

function simplify(path: number[]): number[] {
  const g = grid();
  if (path.length < 3) return path;
  const out = [path[0]];
  let anchor = 0;
  while (anchor < path.length - 1) {
    let best = anchor + 1;
    let worst = WEIGHT[g[path[anchor]]];
    for (let j = anchor + 1; j < path.length; j += 1) {
      worst = Math.max(worst, WEIGHT[g[path[j]]]);
      if (j - anchor > 90) break; // keep long straight runs anchored to the walkway they follow
      if (clear(path[anchor], path[j], worst)) best = j;
    }
    out.push(path[best]);
    anchor = best;
  }
  return out;
}

/** Chaikin corner cutting: rounded corners that still hug the walkway. */
function smooth(points: ImagePoint[], rounds = 2): ImagePoint[] {
  let pts = points;
  for (let r = 0; r < rounds && pts.length > 2; r += 1) {
    const next: ImagePoint[] = [pts[0]];
    for (let i = 0; i < pts.length - 1; i += 1) {
      const a = pts[i], b = pts[i + 1];
      next.push({ x: a.x * 0.75 + b.x * 0.25, y: a.y * 0.75 + b.y * 0.25 });
      next.push({ x: a.x * 0.25 + b.x * 0.75, y: a.y * 0.25 + b.y * 0.75 });
    }
    next.push(pts[pts.length - 1]);
    pts = next;
  }
  return pts;
}

const cache = new Map<string, WalkPath | null>();

/** Walkway route between two MAP.md grid points. `null` when either end is nowhere near a walkway. */
export function walkPath(from: Point, to: Point): WalkPath | null {
  const key = `${Math.round(from.x)},${Math.round(from.y)}>${Math.round(to.x)},${Math.round(to.y)}`;
  if (cache.has(key)) return cache.get(key)!;
  const a = gridToPx(from.x, from.y), b = gridToPx(to.x, to.y);
  const start = snap(cellOf(a)), goal = snap(cellOf(b));
  let result: WalkPath | null = null;
  if (start !== null && goal !== null) {
    const raw = astar(start, goal);
    if (raw) {
      const px = smooth([a, ...simplify(raw).map(centre), b]);
      let metres = 0;
      for (let i = 1; i < px.length; i += 1) metres += Math.hypot(px[i].x - px[i - 1].x, px[i].y - px[i - 1].y);
      metres *= METRES_PER_PX;
      result = { px, grid: px.map((p) => pxToGrid(p.x, p.y)), metres: Math.round(metres) };
    }
  }
  if (cache.size > 64) cache.clear();
  cache.set(key, result);
  return result;
}
