// Builds the official NIBIRU store / partner dataset and the (unpublished) Supabase seed from it.
//
//   node map3d/data/build_official_stores.cjs
//
// Inputs (all already in the repo):
//   map3d/reference/nibiru_site_places.json   name + category of every place in the nibiru.net/harta widget
//   map3d/data/official_points.json            legend markers digitised from the 2026 official map image (px)
//   map3d/data/nibiru_venue.json               stands with the site's own lat/lng
//   shared/data/nibiru_menu_research.json      researched menus and prices (see its own notes)
// Outputs:
//   shared/data/nibiru_official_stores.json    merged dataset (source of truth for the seed)
//   mobile/data/nibiru_places.generated.json   compact map layer for the phone (image px + grid)
//   supabase/seed/0006_nibiru_official_stores.sql   INSERTs for the tables of migrations/0005 (NOT run)
const fs = require('fs');
const path = require('path');

const root = path.resolve(__dirname, '..', '..');
const read = (p) => JSON.parse(fs.readFileSync(path.join(root, p), 'utf8'));
const site = read('map3d/reference/nibiru_site_places.json');
const points = read('map3d/data/official_points.json');
const venue = read('map3d/data/nibiru_venue.json');
const research = fs.existsSync(path.join(root, 'shared/data/nibiru_menu_research.json'))
  ? read('shared/data/nibiru_menu_research.json') : { vendors: [] };
const aff = read('map3d/data/img_affine.json');

// Image px <-> MAP.md grid, same maths as build_nav_grid.cjs.
const U0 = -400, V0 = -460, S = 0.84;
const TH = Math.atan2(aff.ay[0], aff.ax[0]), C = Math.cos(TH), SN = Math.sin(TH);
const pxToGrid = (px, py) => {
  const e = aff.ax[0] * px + aff.ax[1] * py + aff.ax[2], n = aff.ay[0] * px + aff.ay[1] * py + aff.ay[2];
  const u = e * C + n * SN, v = e * SN - n * C;
  return [Math.round((u - U0) / S), Math.round((v - V0) / S)];
};
const gridToPxM = (() => {
  const f = (x, y) => pxToGrid(x, y).map(Number);
  // invert numerically from three samples (linear map)
  const [x0, y0] = (() => { const e = aff.ax[2], n = aff.ay[2]; const u = e * C + n * SN, v = e * SN - n * C; return [(u - U0) / S, (v - V0) / S]; })();
  const lin = (px, py) => { const e = aff.ax[0] * px + aff.ax[1] * py, n = aff.ay[0] * px + aff.ay[1] * py; return [(e * C + n * SN) / S, (e * SN - n * C) / S]; };
  const [a, d] = lin(1, 0), [b, e] = lin(0, 1);
  const det = a * e - b * d;
  void f;
  return (gx, gy) => { const x = gx - x0, y = gy - y0; return [Math.round((e * x - b * y) / det), Math.round((-d * x + a * y) / det)]; };
})();

const norm = (s) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')
  .replace(/&/g, ' and ').replace(/['’.]/g, '').replace(/\b(the|by [a-z ]+)$/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
const slug = (s) => norm(s).replace(/ /g, '_').slice(0, 48);
const KIND = {
  'Mâncare': 'food', 'Cafea': 'coffee', 'Nightlife': 'bar', 'Shopping': 'shop', 'Beauty': 'beauty',
  'Activități': 'activity', 'Entertainment': 'entertainment', 'Evenimente': 'venue', 'Medical': 'medical',
  'Toalete': 'toilets', 'Intrări': 'entrance', 'Info & servicii': 'service',
};
const ALIASES = { 'treevi bao house': 'treevi and bao house', 'la balci': 'la balci', 'republica pljeskavica': 'plescavita',
  'pokka': 'pokka churros', 'tacobell': 'taco bell', 'dominos': 'dominos', 'tanz coffee': 'tanz', 'boutique sweets': 'boutique sweet',
  'ice concept': 'ice concept', 'florariа dahlia': 'dahlia', 'floraria dahlia': 'dahlia', 'redbull': 'red bull' };

const legendByName = new Map();
for (const p of points) {
  if (!p.name || !['food', 'fashion', 'partner', 'place'].includes(p.type)) continue;
  const k = norm(p.name);
  if (!legendByName.has(k)) legendByName.set(k, []);
  legendByName.get(k).push(p);
}
const standsByName = new Map();
for (const s of venue.stands) {
  const k = norm(s.name);
  if (!standsByName.has(k)) standsByName.set(k, []);
  standsByName.get(k).push(s);
}
const researchByName = new Map(research.vendors.map((v) => [norm(v.name), v]));

const places = [];
const usedIds = new Set();
for (const item of site.places) {
  const k0 = norm(item.name);
  const k = ALIASES[k0] ?? k0;
  const legend = legendByName.get(k) ?? legendByName.get(k0) ?? [];
  const stands = standsByName.get(k0) ?? standsByName.get(k) ?? [];
  const positions = [
    ...legend.map((p) => ({ px: p.px, py: p.py, grid: pxToGrid(p.px, p.py), source: 'official_map_2026_legend', legend: `${p.type}:${p.label}` })),
    ...stands.map((s) => ({ px: null, py: null, grid: s.grid, source: 'nibiru_site_coordinates', lat: s.lat, lng: s.lng })),
  ].map((pos) => pos.px === null ? { ...pos, px: gridToPxM(pos.grid[0], pos.grid[1])[0], py: gridToPxM(pos.grid[0], pos.grid[1])[1] } : pos);
  let id = slug(item.name) || 'place';
  while (usedIds.has(id)) id += '_2';
  usedIds.add(id);
  const kind = KIND[item.site_category] ?? 'other';
  const menu = researchByName.get(k0) ?? researchByName.get(k) ?? null;
  places.push({
    id, name: item.name, site_category: item.site_category, kind,
    legend_numbers: legend.map((p) => `${p.type}:${p.label}`),
    positions, has_position: positions.length > 0,
    menu_research: menu ? { items: menu.items.length, confidence: menu.confidence } : null,
  });
}

// Partners: legend letters on the official map + logos on the site footer.
const partnerLegend = points.filter((p) => p.type === 'partner' && p.name).map((p) => ({ label: p.label, name: p.name, px: p.px, py: p.py }));
const partnerNames = [...new Map(partnerLegend.map((p) => [norm(p.name), p.name])).values()];
const siteLogos = ['5 to Go', 'BT', 'Lidl', 'Bumbu', 'Bump', 'Coca-Cola', 'eMAG', 'Essence', 'Fanbox', 'Fashion Days', 'Head & Shoulders',
  'Jägermeister', 'Klintensiv', 'Loto Românesc', 'Mastercard', 'Old Spice', 'OPPO', 'Orange', 'Provincia', 'Samus', 'Takis',
  'Transalpina', 'Ursus', 'Viva Chips'];
const partners = [];
const seenPartner = new Set();
for (const name of [...partnerNames, ...siteLogos]) {
  const id = slug(name);
  if (seenPartner.has(id)) continue;
  seenPartner.add(id);
  const marks = partnerLegend.filter((p) => norm(p.name) === norm(name));
  partners.push({ id, name, on_map: marks.length > 0, legend_labels: marks.map((m) => m.label),
    positions: marks.map((m) => ({ px: m.px, py: m.py, grid: pxToGrid(m.px, m.py) })),
    source: marks.length ? 'official_map_2026_legend' : 'nibiru_site_partner_logos' });
}

// Facilities (toilets, medical, police, help desk, ATM, top-up, lockers, entrances) for the map and emergency mode.
const FAC = { toilets: 'toilets', hospital: 'medical', medical_caravan: 'medical', MAI: 'police', help_desk: 'help_desk', ATM: 'atm',
  'top-up': 'top_up', locker: 'locker', entrance: 'entrance', tickets: 'tickets', bar: 'bar', VIP: 'vip', deposit_system: 'deposit' };
const facilities = points.filter((p) => p.type === 'facility' && FAC[p.label]).map((p, i) => ({
  id: `fac_${FAC[p.label]}_${i}`, kind: FAC[p.label], name: p.name, px: p.px, py: p.py, grid: pxToGrid(p.px, p.py),
}));
const landmarks = points.filter((p) => p.type === 'place' && p.name).map((p) => ({
  id: `lm_${p.label}`, label: p.label, name: p.name, px: p.px, py: p.py, grid: pxToGrid(p.px, p.py),
}));

const dataset = {
  generated_by: 'map3d/data/build_official_stores.cjs',
  sources: { site: site.source, map_image: 'map3d/reference/official_2d_full.webp (Harta Oficiala 2026)', coordinates: 'nibiru.net map widget stands' },
  status: 'unpublished — review, then run supabase/migrations/0005 and supabase/seed/0006 (see docs/tasks/DAVID_infra_data.md)',
  counts: { places: places.length, with_position: places.filter((p) => p.has_position).length, partners: partners.length, facilities: facilities.length },
  places, partners, facilities, landmarks,
};
fs.mkdirSync(path.join(root, 'shared/data'), { recursive: true });
fs.writeFileSync(path.join(root, 'shared/data/nibiru_official_stores.json'), JSON.stringify(dataset, null, 1));

// Phone layer: only what the map draws.
const layer = {
  places: places.filter((p) => p.has_position).flatMap((p) => p.positions.map((pos, i) => ({
    id: i ? `${p.id}_${i + 1}` : p.id, name: p.name, kind: p.kind, px: pos.px, py: pos.py,
  }))),
  partners: partners.flatMap((p) => p.positions.map((pos, i) => ({ id: i ? `${p.id}_${i + 1}` : p.id, name: p.name, kind: 'partner', px: pos.px, py: pos.py }))),
  facilities: facilities.map(({ id, kind, name, px, py }) => ({ id, kind, name, px, py })),
  landmarks: landmarks.map(({ id, label, name, px, py }) => ({ id, label, name, px, py })),
};
fs.mkdirSync(path.join(root, 'mobile/data'), { recursive: true });
fs.writeFileSync(path.join(root, 'mobile/data/nibiru_places.generated.json'), JSON.stringify(layer));

// SQL seed (not executed by this script).
const q = (v) => v === null || v === undefined ? 'null' : typeof v === 'number' ? String(v) : `'${String(v).replace(/'/g, "''")}'`;
const lines = [
  '-- GENERATED by map3d/data/build_official_stores.cjs — do not hand-edit. NOT APPLIED to any database yet.',
  '-- Apply only after supabase/migrations/0005_official_stores.sql, and only after the team reviewed the data.',
  'begin;',
  '',
  '-- Official places (nibiru.net/harta list, 2026 map legend, site coordinates)',
];
for (const p of places) {
  const pos = p.positions[0];
  lines.push(`insert into official_places (id, name, site_category, kind, legend_numbers, x, y, image_px, image_py, lat, lng, position_source, is_demo) values (${[
    q(p.id), q(p.name), q(p.site_category), q(p.kind), q(p.legend_numbers.join(',') || null),
    q(pos ? pos.grid[0] : null), q(pos ? pos.grid[1] : null), q(pos ? pos.px : null), q(pos ? pos.py : null),
    q(pos?.lat ?? null), q(pos?.lng ?? null), q(pos ? pos.source : null), 'false'].join(', ')}) on conflict (id) do update set name = excluded.name, site_category = excluded.site_category, kind = excluded.kind, legend_numbers = excluded.legend_numbers, x = excluded.x, y = excluded.y, image_px = excluded.image_px, image_py = excluded.image_py, lat = excluded.lat, lng = excluded.lng, position_source = excluded.position_source;`);
}
lines.push('', '-- Partners (map legend letters + site footer logos)');
for (const p of partners) {
  const pos = p.positions[0];
  lines.push(`insert into official_partners (id, name, on_map, legend_labels, x, y, source) values (${[
    q(p.id), q(p.name), p.on_map ? 'true' : 'false', q(p.legend_labels.join(',') || null), q(pos ? pos.grid[0] : null), q(pos ? pos.grid[1] : null), q(p.source)].join(', ')}) on conflict (id) do update set name = excluded.name, on_map = excluded.on_map, legend_labels = excluded.legend_labels, x = excluded.x, y = excluded.y, source = excluded.source;`);
}
lines.push('', '-- Researched menu items and prices (see shared/data/nibiru_menu_research.json for sources and confidence)');
for (const v of research.vendors) {
  const place = places.find((p) => norm(p.name) === norm(v.name) || norm(p.name) === (ALIASES[norm(v.name)] ?? ''));
  if (!place) continue;
  v.items.forEach((item, i) => {
    lines.push(`insert into official_menu_items (id, place_id, name, category, price_bani, price_basis, source_url, source_note, confidence, verified, sort_order) values (${[
      q(`${place.id}__${slug(item.name)}`), q(place.id), q(item.name), q(item.category ?? 'main'), q(item.price_bani ?? null),
      q(item.price_basis ?? v.price_basis ?? null), q(item.source_url ?? v.source_url ?? null), q(item.note ?? v.note ?? null),
      q(v.confidence), 'false', String(i + 1)].join(', ')}) on conflict (id) do update set price_bani = excluded.price_bani, price_basis = excluded.price_basis, source_url = excluded.source_url, source_note = excluded.source_note, confidence = excluded.confidence;`);
  });
}
lines.push('', 'commit;', '');
fs.writeFileSync(path.join(root, 'supabase/seed/0006_nibiru_official_stores.sql'), lines.join('\n'));

console.log(dataset.counts, 'menu vendors', research.vendors.length, 'phone layer', layer.places.length, 'places', layer.facilities.length, 'facilities');
