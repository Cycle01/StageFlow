// Generates the MAP.md map-contract values for the real NIBIRU venue: zones, edges (walking minutes along the
// real OSM footpath network at 70 m/min), all-pairs matrix, reference paths, POIs and vendor positions.
// Output: mapmd_spec.json and mapmd_spec.md (tables ready to paste).
const fs = require('fs');
const D = require('./nibiru_venue.json');
const G = D.frame.stageflow_grid;
const toGrid = (u, v) => [Math.round((u - G.U0) / G.metres_per_unit), Math.round((v - G.V0) / G.metres_per_unit)];
const fromGrid = (x, y) => [x * G.metres_per_unit + G.U0, y * G.metres_per_unit + G.V0];
const st = (n) => D.stands.find((s) => s.name === n);
const ip = (id) => D.image_points.find((p) => p.id === id);
const mean = (arr) => [arr.reduce((a, p) => a + p.u, 0) / arr.length, arr.reduce((a, p) => a + p.v, 0) / arr.length];

// ---- zones: StageFlow ids kept, real NIBIRU places ----
const Z = [
  ['main_stage', 'Nibiru Arena', 'stage', [st('Nibiru Arena').u, st('Nibiru Arena').v]],
  ['trap_stage', 'Nibiru Central Stage', 'stage', [st('Nibiru Central Stage').u, st('Nibiru Central Stage').v]],
  ['electronic_tent', 'The Bus Music Spot', 'stage', [ip('music_t').u, ip('music_t').v]],
  ['food_west', 'Food Corner North', 'food_court', mean(['Burgr Factory', 'August Rumenit', 'Nikos Greek Taverna', 'Trenta Pizza', 'La Mici', 'Book Zone'].map(st))],
  ['food_east', 'Food Corner East', 'food_court', mean(['Bulevard Doner', 'Lotto', 'Meat Inc', 'Vafe Obraznice', 'Vitium Burgers', 'La Balci', 'Macaroni', 'Krust'].map(st))],
  ['hydration_central', 'Central Plaza', 'hydration', (() => { const h = D.stands.find((s) => s.name === 'Tuborg'); return [h.u, h.v]; })()],
  ['first_aid_north', 'Medical Tent North-West', 'first_aid', [ip('hospital_nw').u, ip('hospital_nw').v]],
  ['main_entrance', 'Main Entrance (Acces Rapid North-West)', 'entrance', [ip('entrance_nw').u, ip('entrance_nw').v]],
  ['shuttle_hub', 'Bus Station (Statie Autobuz)', 'transport', null],
  ['gate_b', 'Gate B · Beach Entrance (Acces Rapid South-East)', 'transport', [ip('entrance_se').u, ip('entrance_se').v]],
];
// Bus station: official map image point, outside the tiles (full map), converted with the same transform.
{
  const aff = require('./img_affine.json'); const th = D.frame.rotation_deg * Math.PI / 180, c = Math.cos(th), s = Math.sin(th);
  const e = aff.ax[0] * 1032 + aff.ax[1] * 259 + aff.ax[2], n = aff.ay[0] * 1032 + aff.ay[1] * 259 + aff.ay[2];
  Z.find((z) => z[0] === 'shuttle_hub')[3] = [e * c + n * s, e * s - n * c];
}
const zones = Z.map(([id, name, kind, [u, v]], i) => ({ id, name, kind, u, v, grid: toGrid(u, v), sort_order: i + 1 }));

// ---- walking network from OSM footpaths + roads ----
const key = (p) => p[0].toFixed(1) + ',' + p[1].toFixed(1);
const V = new Map(); const adj = new Map();
const addV = (p) => { const k = key(p); if (!V.has(k)) { V.set(k, p); adj.set(k, []); } return k; };
for (const f of [...D.osm.footpaths, ...D.osm.roads]) {
  for (let i = 0; i < f.pts.length - 1; i++) {
    const a = addV(f.pts[i]), b = addV(f.pts[i + 1]); const d = Math.hypot(f.pts[i][0] - f.pts[i + 1][0], f.pts[i][1] - f.pts[i + 1][1]);
    adj.get(a).push([b, d]); adj.get(b).push([a, d]);
  }
}
// Stitch near-touching vertices (paths that meet without a shared node) within 6 m.
const keys = [...V.keys()];
for (let i = 0; i < keys.length; i++) for (let j = i + 1; j < keys.length; j++) {
  const p = V.get(keys[i]), q = V.get(keys[j]); const d = Math.hypot(p[0] - q[0], p[1] - q[1]);
  if (d > 0 && d < 6) { adj.get(keys[i]).push([keys[j], d]); adj.get(keys[j]).push([keys[i], d]); }
}
function nearest(u, v) { let best = null, bd = 1e9; for (const [k, p] of V) { const d = Math.hypot(p[0] - u, p[1] - v); if (d < bd) { bd = d; best = k; } } return [best, bd]; }
function netDist(a, b) {
  const [sa, da] = nearest(a.u, a.v), [sb, db] = nearest(b.u, b.v);
  const dist = new Map([[sa, 0]]); const done = new Set(); const q = [[0, sa]];
  while (q.length) { q.sort((x, y) => x[0] - y[0]); const [d, k] = q.shift(); if (done.has(k)) continue; done.add(k); if (k === sb) break;
    for (const [n, w] of adj.get(k)) { const nd = d + w; if (nd < (dist.get(n) ?? 1e18)) { dist.set(n, nd); q.push([nd, n]); } } }
  const net = (dist.get(sb) ?? 1e9) + da + db; const straight = Math.hypot(a.u - b.u, a.v - b.v);
  return Math.min(net, straight * 1.6); // lawns are walkable: never more than 1.6x the straight line
}
const zid = Object.fromEntries(zones.map((z) => [z.id, z]));
const PAIRS = [
  ['main_entrance', 'shuttle_hub', 'Outside the fence, across the railway crossing'],
  ['food_west', 'main_entrance', 'Through the north-west gate'],
  ['first_aid_north', 'main_entrance', null],
  ['electronic_tent', 'first_aid_north', null],
  ['electronic_tent', 'food_west', null],
  ['electronic_tent', 'hydration_central', null],
  ['electronic_tent', 'main_stage', 'Past the planet lawn'],
  ['food_west', 'hydration_central', null],
  ['food_west', 'trap_stage', 'North stall row'],
  ['food_east', 'food_west', null],
  ['food_east', 'hydration_central', null],
  ['hydration_central', 'main_stage', 'Crowd-slowed approach'],
  ['food_east', 'trap_stage', null],
  ['food_east', 'main_stage', null],
  ['gate_b', 'main_stage', null],
  ['gate_b', 'trap_stage', 'Beach promenade along Strada Emil Costinescu'],
];
const MPM = 70;
const edges = PAIRS.map(([a, b, note], i) => {
  const [x, y] = a < b ? [a, b] : [b, a];
  const metres = netDist(zid[x], zid[y]);
  return { id: 'e' + String(i + 1).padStart(2, '0'), from_zone_id: x, to_zone_id: y, walking_minutes: Math.max(1, Math.round(metres / MPM)), metres: Math.round(metres), note };
});

// ---- all-pairs Dijkstra with the MAP.md tie-break (cost, then hops, then joined ids) ----
const ORDER = ['main_stage', 'trap_stage', 'electronic_tent', 'food_west', 'food_east', 'main_entrance', 'shuttle_hub', 'first_aid_north', 'hydration_central', 'gate_b'];
const g = Object.fromEntries(ORDER.map((z) => [z, []]));
for (const e of edges) { g[e.from_zone_id].push([e.to_zone_id, e.walking_minutes]); g[e.to_zone_id].push([e.from_zone_id, e.walking_minutes]); }
function best(a, b) {
  let bestP = null; const stack = [[a, [a], 0]];
  while (stack.length) { const [n, path, c] = stack.pop(); if (n === b) { const cand = { c, path };
      if (!bestP || c < bestP.c || (c === bestP.c && (path.length < bestP.path.length || (path.length === bestP.path.length && path.join('>') < bestP.path.join('>'))))) bestP = cand; continue; }
    for (const [m, w] of g[n]) if (!path.includes(m)) stack.push([m, [...path, m], c + w]); }
  return bestP;
}
const matrix = ORDER.map((a) => ORDER.map((b) => (a === b ? 0 : best(a, b).c)));
const refPairs = [['trap_stage', 'main_stage'], ['shuttle_hub', 'main_stage'], ['hydration_central', 'gate_b'], ['main_entrance', 'main_stage']];
const refs = refPairs.map(([a, b]) => { const r = best(a, b); return { from: a, to: b, minutes: r.c, path: r.path }; });

// ---- decorative layers in grid units (simplified with Douglas-Peucker, 3 m) ----
function dp(pts, eps) {
  if (pts.length < 3) return pts;
  const [a, b] = [pts[0], pts[pts.length - 1]]; let idx = 0, dmax = 0;
  for (let i = 1; i < pts.length - 1; i++) {
    const p = pts[i]; const L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1e-9;
    const d = Math.abs((b[0] - a[0]) * (a[1] - p[1]) - (a[0] - p[0]) * (b[1] - a[1])) / L;
    if (d > dmax) { dmax = d; idx = i; }
  }
  return dmax > eps ? [...dp(pts.slice(0, idx + 1), eps).slice(0, -1), ...dp(pts.slice(idx), eps)] : [a, b];
}
// Clip (not clamp) to the 0..1000 grid: points outside are cut at the edge, never moved onto it.
const toGridF = (u, v) => [(u - G.U0) / G.metres_per_unit, (v - G.V0) / G.metres_per_unit];
const rnd = (p) => [Math.round(p[0]), Math.round(p[1])];
const dedupe = (pts) => pts.filter((p, i) => i === 0 || p[0] !== pts[i - 1][0] || p[1] !== pts[i - 1][1]);
function clipSeg(a, b) { // Liang-Barsky against [0,1000]^2; returns [a', b'] or null
  let t0 = 0, t1 = 1; const dx = b[0] - a[0], dy = b[1] - a[1];
  for (const [pp, q] of [[-dx, a[0]], [dx, 1000 - a[0]], [-dy, a[1]], [dy, 1000 - a[1]]]) {
    if (pp === 0) { if (q < 0) return null; continue; }
    const r = q / pp; if (pp < 0) { if (r > t1) return null; if (r > t0) t0 = r; } else { if (r < t0) return null; if (r < t1) t1 = r; }
  }
  return [[a[0] + t0 * dx, a[1] + t0 * dy], [a[0] + t1 * dx, a[1] + t1 * dy]];
}
function clipLine(pts) { // returns the inside pieces of a polyline
  const out = []; let cur = [];
  for (let i = 0; i + 1 < pts.length; i++) {
    const s = clipSeg(pts[i], pts[i + 1]);
    if (!s) { if (cur.length) { out.push(cur); cur = []; } continue; }
    if (!cur.length) cur.push(s[0]);
    cur.push(s[1]);
    const exited = s[1][0] !== pts[i + 1][0] || s[1][1] !== pts[i + 1][1];
    if (exited) { out.push(cur); cur = []; }
  }
  if (cur.length) out.push(cur);
  return out.map((l) => dedupe(l.map(rnd))).filter((l) => l.length >= 2);
}
function clipPoly(pts) { // Sutherland-Hodgman against [0,1000]^2
  let poly = pts.slice(0, -1);
  const edges = [[(p) => p[0] >= 0, (a, b) => { const t = (0 - a[0]) / (b[0] - a[0]); return [0, a[1] + t * (b[1] - a[1])]; }],
    [(p) => p[0] <= 1000, (a, b) => { const t = (1000 - a[0]) / (b[0] - a[0]); return [1000, a[1] + t * (b[1] - a[1])]; }],
    [(p) => p[1] >= 0, (a, b) => { const t = (0 - a[1]) / (b[1] - a[1]); return [a[0] + t * (b[0] - a[0]), 0]; }],
    [(p) => p[1] <= 1000, (a, b) => { const t = (1000 - a[1]) / (b[1] - a[1]); return [a[0] + t * (b[0] - a[0]), 1000]; }]];
  for (const [inside, cut] of edges) {
    const res = [];
    for (let i = 0; i < poly.length; i++) {
      const a = poly[(i + poly.length - 1) % poly.length], b = poly[i];
      if (inside(b)) { if (!inside(a)) res.push(cut(a, b)); res.push(b); } else if (inside(a)) res.push(cut(a, b));
    }
    poly = res; if (!poly.length) return null;
  }
  const r = dedupe(poly.map(rnd)); if (r.length < 3) return null;
  let area = 0; for (let i = 0; i < r.length; i++) { const a = r[i], b = r[(i + 1) % r.length]; area += a[0] * b[1] - b[0] * a[1]; }
  if (Math.abs(area) / 2 < 50) return null; // under 50 grid units² is a sliver
  return [...r, r[0]];
}
function dpAny(pts, eps) {
  const closed = pts.length > 3 && Math.hypot(pts[0][0] - pts[pts.length - 1][0], pts[0][1] - pts[pts.length - 1][1]) < 0.5;
  if (!closed) return dp(pts, eps);
  let far = 1, fd = 0;
  for (let i = 1; i < pts.length - 1; i++) { const d = Math.hypot(pts[i][0] - pts[0][0], pts[i][1] - pts[0][1]); if (d > fd) { fd = d; far = i; } }
  return [...dp(pts.slice(0, far + 1), eps).slice(0, -1), ...dp(pts.slice(far), eps)];
}
const gsimp = (pts) => dpAny(pts, 3).map((p) => toGridF(p[0], p[1]));
const polys = (fs_) => fs_.map((f) => clipPoly(gsimp(f.pts))).filter(Boolean);
const lines = (fs_) => fs_.flatMap((f) => clipLine(gsimp(f.pts)));
const coast = D.osm.coastline.flatMap((f) => f.pts).filter((p) => p[1] >= G.V0 - 50 && p[1] <= G.V0 + 1000 * G.metres_per_unit + 50).sort((a, b) => a[1] - b[1]);
const coastF = gsimp(coast);
const seaF = [...coastF, [3000, coastF[coastF.length - 1][1]], [3000, coastF[0][1]], coastF[0]];
const decorative = {
  venue_outline: polys(D.osm.venue_outline),
  camping: polys(D.osm.camping),
  beach: polys(D.osm.beach),
  sea: clipPoly(seaF),
  walkways: lines(D.osm.footpaths),
  railway: lines(D.osm.railway),
};

// ---- POIs (MAP.md ids kept) from the digitized official map (official_points.json) ----
const OP = require('./official_points.json');
const aff2 = require('./img_affine.json'); const th2 = D.frame.rotation_deg * Math.PI / 180;
const pxUV = (px, py) => { const e = aff2.ax[0] * px + aff2.ax[1] * py + aff2.ax[2], n = aff2.ay[0] * px + aff2.ay[1] * py + aff2.ay[2]; return [e * Math.cos(th2) + n * Math.sin(th2), e * Math.sin(th2) - n * Math.cos(th2)]; };
const fac = (label, near) => { const c = OP.filter((m) => m.type === 'facility' && m.label === label).map((m) => ({ m, uv: pxUV(m.px, m.py) }));
  c.sort((a, b) => Math.hypot(a.uv[0] - near[0], a.uv[1] - near[1]) - Math.hypot(b.uv[0] - near[0], b.uv[1] - near[1])); return c[0]; };
const zuv = (id) => [zid[id].u, zid[id].v];
const nearestZone = (u, v) => zones.slice().sort((a, b) => Math.hypot(a.u - u, a.v - v) - Math.hypot(b.u - u, b.v - v))[0].id;
const off = ([u, v], du, dv) => [u + du, v + dv];
const P = [];
const addP = (id, name, category, uv, zone, source) => { P.push({ id, name, category, zone_id: zone || nearestZone(uv[0], uv[1]), grid: toGrid(uv[0], uv[1]), source }); };
addP('water_central', 'Water Point Central Plaza', 'water', off(zuv('hydration_central'), 0, 0), 'hydration_central', 'no public water-point data; placed at the zone anchor');
addP('water_main', 'Water Point Nibiru Arena', 'water', off(zuv('main_stage'), -20, -25), 'main_stage', 'no public water-point data; placed beside the Arena');
addP('water_trap', 'Water Point Central Stage', 'water', off(zuv('trap_stage'), -20, 20), 'trap_stage', 'no public water-point data; placed beside the Central Stage');
const wcNW = fac('toilets', zuv('main_entrance')), wcNE = fac('toilets', zuv('trap_stage')), wcSE = fac('toilets', zuv('main_stage'));
addP('toilets_west', 'Toilets North-West', 'toilets', wcNW.uv, null, 'official map toilet icon');
addP('toilets_north', 'Toilets North-East (Central Stage)', 'toilets', wcNE.uv, null, 'official map toilet icon');
addP('toilets_east', 'Toilets South-East (Arena / VIP)', 'toilets', wcSE.uv, null, 'official map toilet icon');
addP('toilets_gate', 'Toilets Main Entrance', 'toilets', off(wcNW.uv, 0, 10), 'main_entrance', 'official map shows 3 toilet blocks; this POI shares the north-west block');
const hosNW = fac('hospital', zuv('first_aid_north')), hosSE = fac('hospital', zuv('gate_b'));
addP('fa_north_tent', 'Medical Tent North-West', 'first_aid', hosNW.uv, 'first_aid_north', 'official map medical icon');
addP('fa_south_post', 'Medical Post South-East', 'first_aid', hosSE.uv, null, 'official map medical icon');
addP('sec_main_gate', 'Police / Security Main Entrance', 'security', fac('MAI', zuv('main_entrance')).uv, 'main_entrance', 'official map MAI icon');
addP('sec_main_stage', 'Police / Security South-East', 'security', fac('MAI', zuv('main_stage')).uv, null, 'official map MAI icon');
addP('stop_shuttles', 'Bus Station Bays S1 / S2', 'shuttle_stop', zuv('shuttle_hub'), 'shuttle_hub', 'official map STATIE AUTOBUZ');
addP('stop_local_bus', 'Local Bus Stop', 'shuttle_stop', off(zuv('shuttle_hub'), 12, 14), 'shuttle_hub', 'beside the bus station');
addP('rideshare_gate_b', 'Rideshare Pickup Gate B', 'rideshare', off(zuv('gate_b'), 14, 6), 'gate_b', 'street side of the south-east entrance');

// ---- vendor positions: synthetic vendors moved onto real stand positions of matching type ----
const V2 = [
  ['street_burger_west', 'food_west', 'Burgr Factory'], ['wrap_roll_west', 'food_west', 'Nikos Greek Taverna'],
  ['covrig_co_west', 'food_west', 'Trenta Pizza'], ['bar_litoral_west', 'food_west', 'Book Zone'],
  ['veggie_lab_east', 'food_east', 'Vafe Obraznice'], ['langos_mare_east', 'food_east', 'La Balci'],
  ['mici_grill_east', 'food_east', 'Meat Inc'], ['pizza_felie_east', 'food_east', 'Macaroni'],
  ['bar_val_east', 'food_east', 'Ursus Beer Station'], ['gelato_tent', 'electronic_tent', 'American Ice Cream#2'],
  ['espresso_poarta', 'main_entrance', 'BAR_ICON'], ['bar_trap', 'trap_stage', 'BAR_ICON'],
];
const standByKey = (k) => { const [n, i] = k.split('#'); return D.stands.filter((s) => s.name === n)[i ? Number(i) - 1 : 0]; };
const vendors = V2.map(([id, zone, k]) => { const s = k === 'BAR_ICON' ? (() => { const f = fac('bar', zuv(zone)); return { name: 'official map bar icon', u: f.uv[0], v: f.uv[1] }; })() : standByKey(k); return { id, zone_id: zone, grid: toGrid(s.u, s.v), real_position_of: s.name, nearest_zone: nearestZone(s.u, s.v) }; });

const spec = { generated_from: 'map3d/data/nibiru_venue.json (OSM + site stand coordinates + official map image)', grid: G, metres_per_minute: MPM, zones, edges, matrix_order: ORDER, matrix, reference_paths: refs, pois: P, vendors, decorative };
fs.writeFileSync('mapmd_spec.json', JSON.stringify(spec, null, 1));

let md = '## Zones (§4.2)\n\n| id | name | kind | x | y | sort_order |\n|---|---|---|---|---|---|\n';
for (const z of zones) md += `| \`${z.id}\` | ${z.name} | \`${z.kind}\` | ${z.grid[0]} | ${z.grid[1]} | ${z.sort_order} |\n`;
md += '\n## Edges (§4.3)\n\n| id | from_zone_id | to_zone_id | walking_minutes | note | (metres) |\n|---|---|---|---|---|---|\n';
for (const e of edges) md += `| \`${e.id}\` | \`${e.from_zone_id}\` | \`${e.to_zone_id}\` | ${e.walking_minutes} | ${e.note || ''} | ${e.metres} |\n`;
md += '\n## All-pairs matrix\n\n| from \\ to | ' + ORDER.map((z) => '`' + z + '`').join(' | ') + ' |\n|' + '---|'.repeat(ORDER.length + 1) + '\n';
ORDER.forEach((a, i) => { md += `| \`${a}\` | ${matrix[i].join(' | ')} |\n`; });
md += '\n## Reference paths\n\n' + refs.map((r) => `\`${r.from} → ${r.to}\` = \`${r.path.join(' > ')}\` (${r.minutes})`).join('; ') + '\n';
md += '\n## POIs\n\n| id | name | category | zone_id | x | y | source |\n|---|---|---|---|---|---|---|\n';
for (const p of P) md += `| \`${p.id}\` | ${p.name} | \`${p.category}\` | \`${p.zone_id}\` | ${p.grid[0]} | ${p.grid[1]} | ${p.source} |\n`;
md += '\n## Vendors (ids, names, menus unchanged; only x, y move)\n\n| id | zone_id | x | y | placed on the real position of | nearest zone |\n|---|---|---|---|---|---|\n';
for (const v of vendors) md += `| \`${v.id}\` | \`${v.zone_id}\` | ${v.grid[0]} | ${v.grid[1]} | ${v.real_position_of} | \`${v.nearest_zone}\` |\n`;
md += '\n## Decorative layers\n\nIn mapmd_spec.json under "decorative" (grid units): venue_outline (replaces the perimeter fence polyline), camping, beach, sea, walkways (real footpaths, replace the straight edge lines), railway. Colours follow the official 2D map: fields #A3FE8E, lawns #98DE93, paths #F7EDE1, sea #A9D4E7, beach #F3E7CC.\n';
fs.writeFileSync('mapmd_spec.md', md);
console.log(md);
