// Builds the walkway navigation grid for the mobile 2D/3D maps from the official NIBIRU 2D map image.
//
//   node map3d/data/build_nav_grid.cjs [--debug out.png]
//
// Needs `sharp` (not a repo dependency): run with NODE_PATH pointing at a folder where `npm i sharp` was done.
// Output: mobile/components/map/navGrid.generated.ts (committed, never hand-edited).
//
// How it works
// 1. Every 8 x 8 px block of the 3840 x 2016 official map is classified as
//      1 = walkway / plaza / road (cream, beige, light grey pixels),
//      2 = lawn inside the festival fence (walkable, but routes avoid it),
//      0 = blocked (stalls, stages, buildings, trees outside the fence, sea, legend panel).
// 2. The grid is run-length encoded into a string the phone decodes once at startup.
// 3. The affine grid (MAP.md 0..1000) <-> image pixel transform is derived from img_affine.json and the
//    frame of nibiru_venue.json, so pins from the pack land on the image and routes come back in grid units.
const fs = require('fs');
const path = require('path');
const sharp = require('sharp');

const root = path.resolve(__dirname, '..', '..');
const IMAGE = path.join(root, 'map3d', 'reference', 'official_2d_full.webp');
const OUT = path.join(root, 'mobile', 'components', 'map', 'navGrid.generated.ts');
const aff = require('./img_affine.json');
const venue = require('./nibiru_venue.json');

const CELL = 8;
const U0 = -400, V0 = -460, S = 0.84;
const TH = Math.atan2(aff.ay[0], aff.ax[0]);
const C = Math.cos(TH), SN = Math.sin(TH);

// image px -> (u, v) metres: linear part L and offset o
function pxToUV(px, py) {
  const e = aff.ax[0] * px + aff.ax[1] * py + aff.ax[2];
  const n = aff.ay[0] * px + aff.ay[1] * py + aff.ay[2];
  return [e * C + n * SN, e * SN - n * C];
}
// Build px -> grid as an affine matrix [a b c; d e f] by sampling three points.
function affineFrom(fn) {
  const [x0, y0] = fn(0, 0), [x1, y1] = fn(1, 0), [x2, y2] = fn(0, 1);
  return [x1 - x0, x2 - x0, x0, y1 - y0, y2 - y0, y0];
}
const pxToGrid = affineFrom((px, py) => { const [u, v] = pxToUV(px, py); return [(u - U0) / S, (v - V0) / S]; });
function invert([a, b, c, d, e, f]) {
  const det = a * e - b * d;
  return [e / det, -b / det, (b * f - c * e) / det, -d / det, a / det, (c * d - a * f) / det];
}
const gridToPx = invert(pxToGrid);
const apply = (m, x, y) => [m[0] * x + m[1] * y + m[2], m[3] * x + m[4] * y + m[5]];
const uvToPx = (u, v) => apply(gridToPx, (u - U0) / S, (v - V0) / S);

function inside(poly, x, y) {
  let hit = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i], [xj, yj] = poly[j];
    if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) hit = !hit;
  }
  return hit;
}

(async () => {
  const { data, info } = await sharp(IMAGE).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const W = info.width, H = info.height;
  const GW = Math.ceil(W / CELL), GH = Math.ceil(H / CELL);
  const fence = venue.osm.venue_outline[0].pts.map(([u, v]) => uvToPx(u, v));
  // Legend panel and the parking lots' car rows are not part of the walkable network.
  const legend = [[150, 590], [1330, 590], [1330, 2000], [150, 2000]];

  const cls = new Uint8Array(GW * GH);
  for (let gy = 0; gy < GH; gy += 1) {
    for (let gx = 0; gx < GW; gx += 1) {
      const cx = gx * CELL + CELL / 2, cy = gy * CELL + CELL / 2;
      if (inside(legend, cx, cy)) continue;
      let pathPx = 0, lawnPx = 0, total = 0;
      for (let y = gy * CELL; y < Math.min(H, gy * CELL + CELL); y += 1) {
        for (let x = gx * CELL; x < Math.min(W, gx * CELL + CELL); x += 1) {
          const i = (y * W + x) * 3, r = data[i], g = data[i + 1], b = data[i + 2];
          total += 1;
          const light = r > 205 && g > 195 && b > 170;
          const neutral = Math.abs(r - g) < 32 && g - b < 70 && b - g < 12;
          if (light && neutral) pathPx += 1;
          else if (g > r + 25 && g > b + 20) lawnPx += 1;
        }
      }
      const inFence = inside(fence, cx, cy);
      if (pathPx / total > 0.4) cls[gy * GW + gx] = inFence ? 1 : 3;
      else if (inFence && lawnPx / total > 0.55) cls[gy * GW + gx] = 2;
    }
  }

  // The railway corridor is only crossable at the level crossing north of the Acces Rapid NW entrance.
  for (let gy = 0; gy < GH; gy += 1) {
    if (gy >= 58 && gy <= 74) continue;
    for (let gx = 173; gx <= 186; gx += 1) cls[gy * GW + gx] = 0;
  }

  // Close one-cell gaps inside walkways (labels, dashed edges) so paths stay continuous.
  const fixed = cls.slice();
  for (let gy = 1; gy < GH - 1; gy += 1) for (let gx = 1; gx < GW - 1; gx += 1) {
    const k = gy * GW + gx;
    if (cls[k] === 1 || cls[k] === 3) continue;
    for (const c of [1, 3]) {
      const h = cls[k - 1] === c && cls[k + 1] === c, v = cls[k - GW] === c && cls[k + GW] === c;
      if (h || v) { fixed[k] = c; break; }
    }
  }

  // Run-length encode: pairs of (class, run length) as base-36 tokens "c<len>" joined.
  let rle = '', prev = fixed[0], run = 0;
  for (let i = 0; i < fixed.length; i += 1) {
    if (fixed[i] === prev && run < 1295) { run += 1; continue; }
    rle += prev + run.toString(36).padStart(2, '0');
    prev = fixed[i]; run = 1;
  }
  rle += prev + run.toString(36).padStart(2, '0');

  const counts = [0, 0, 0, 0];
  for (const c of fixed) counts[c] += 1;
  const r6 = (x) => Math.round(x * 1e6) / 1e6;
  const ts = `// GENERATED by map3d/data/build_nav_grid.cjs from map3d/reference/official_2d_full.webp — do not edit.
// Walkable grid of the official NIBIRU 2D map: 0 blocked, 1 walkway inside the fence, 2 lawn inside the fence, 3 walkway/road outside the fence.
export const NAV_IMAGE = { width: ${W}, height: ${H} } as const;
export const NAV_CELL = ${CELL};
export const NAV_COLS = ${GW};
export const NAV_ROWS = ${GH};
/** MAP.md grid (0..1000) -> official image pixels: [a, b, c, d, e, f] so px = a*x + b*y + c, py = d*x + e*y + f. */
export const GRID_TO_PX = [${gridToPx.map(r6).join(', ')}] as const;
/** Official image pixels -> MAP.md grid. */
export const PX_TO_GRID = [${pxToGrid.map(r6).join(', ')}] as const;
/** Metres per official-image pixel (walking distances). */
export const METRES_PER_PX = ${r6(Math.hypot(aff.ax[0], aff.ay[0]))};
/** Run-length encoded classes: repeated "<class><run in base 36, 2 chars>". ${counts[1]} walkway cells, ${counts[2]} lawn cells. */
export const NAV_RLE = '${rle}';
`;
  fs.writeFileSync(OUT, ts);
  console.log('grid', GW, 'x', GH, 'walk', counts[1], 'lawn', counts[2], 'blocked', counts[0], 'rle chars', rle.length);
  console.log('gridToPx', gridToPx.map(r6), 'm/px', Math.hypot(aff.ax[0], aff.ay[0]));

  const debug = process.argv.indexOf('--debug');
  if (debug > 0) {
    const out = Buffer.alloc(GW * GH * 3);
    const pal = [[40, 20, 40], [250, 240, 220], [90, 170, 90], [200, 190, 240]];
    fixed.forEach((c, i) => out.set(pal[c], i * 3));
    const pack = require(path.join(root, 'shared', 'fixtures', 'bootstrap.json'));
    for (const z of [...pack.zones, ...pack.vendors, ...pack.pois]) {
      const [px, py] = apply(gridToPx, z.x, z.y);
      const gx = Math.round(px / CELL), gy = Math.round(py / CELL);
      for (let dy = -1; dy <= 1; dy += 1) for (let dx = -1; dx <= 1; dx += 1) {
        const k = ((gy + dy) * GW + gx + dx) * 3;
        if (k >= 0 && k < out.length) out.set([230, 30, 140], k);
      }
    }
    await sharp(out, { raw: { width: GW, height: GH, channels: 3 } }).resize(GW * 3, GH * 3, { kernel: 'nearest' }).png().toFile(process.argv[debug + 1]);
  }
})();
