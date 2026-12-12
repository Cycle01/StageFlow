// Builds nibiru_venue.json: real NIBIRU venue (Costinesti) in one shared frame.
// Frame: local metres from (lat0, lon0), rotated -17.9 deg so the coast is vertical, like the official map.
//   u = metres to the right (towards the sea), v = metres down (south-ish).
//   Blender: X = u, Y = -v, Z up (metres).
//   StageFlow grid (MAP.md): x = (u - U0) / S, y = (v - V0) / S, integers 0..1000.
// Sources: OpenStreetMap (ODbL, (c) OpenStreetMap contributors), the site's stand coordinates, and the
// official 2D map image georeferenced with img_affine.json (about 14 m RMS).
const fs = require('fs');
const osm = require('./osm_raw.json');
const aff = require('./img_affine.json');

const { lat0, lon0, kx, ky } = aff;
const TH = Math.atan2(aff.ay[0], aff.ax[0]);
const C = Math.cos(TH), S_ = Math.sin(TH);
const U0 = -400, V0 = -460, S = 0.84; // grid origin and metres per grid unit (840 m square, phone-sized festival area)

const toUV = (la, lo) => { const e = (lo - lon0) * kx, n = (la - lat0) * ky; return [e * C + n * S_, e * S_ - n * C]; };
const imgToUV = (px, py) => { const e = aff.ax[0] * px + aff.ax[1] * py + aff.ax[2], n = aff.ay[0] * px + aff.ay[1] * py + aff.ay[2]; return [e * C + n * S_, e * S_ - n * C]; };
const r1 = (x) => Math.round(x * 10) / 10;
const grid = (u, v) => [Math.round((u - U0) / S), Math.round((v - V0) / S)];
const inBox = ([u, v], m = 0) => u > U0 - m && u < U0 + 1000 * S + m && v > V0 - m && v < V0 + 1000 * S + m;

const nodes = new Map();
for (const e of osm.elements) if (e.type === 'node') nodes.set(e.id, e);
const ways = osm.elements.filter((e) => e.type === 'way' && e.tags);
const pts = (w) => w.nodes.map((id) => nodes.get(id)).filter(Boolean).map((n) => toUV(n.lat, n.lon).map(r1));

function layer(filter, mapExtra = () => ({})) {
  return ways.filter((w) => filter(w.tags)).map((w) => ({ osm_id: w.id, ...mapExtra(w.tags), pts: pts(w) }))
    .filter((f) => f.pts.some((p) => inBox(p, 150)));
}
const levels = (t) => { const l = parseFloat(t['building:levels']); return Number.isFinite(l) ? l : null; };

const out = {
  frame: {
    lat0, lon0, rotation_deg: r1(TH * 180 / Math.PI), u_right_v_down: true,
    blender: 'X = u, Y = -v, Z up, metres',
    stageflow_grid: { U0, V0, metres_per_unit: S, formula: 'x = round((u - U0) / S), y = round((v - V0) / S)' },
    attribution: 'Geometry (c) OpenStreetMap contributors, ODbL. Festival positions from the public NIBIRU map.',
  },
  osm: {
    venue_outline: layer((t) => t.amenity === 'events_venue'),
    camping: layer((t) => t.tourism === 'camp_site'),
    lawns: layer((t) => t.leisure === 'garden' || t.landuse === 'grass'),
    footpaths: layer((t) => ['pedestrian', 'footway', 'path', 'living_street'].includes(t.highway), (t) => ({ kind: t.highway, name: t.name || null })),
    roads: layer((t) => ['residential', 'tertiary', 'unclassified', 'service', 'track'].includes(t.highway), (t) => ({ kind: t.highway, name: t.name || null, lanes: t.lanes || null })),
    railway: layer((t) => t.railway === 'rail'),
    rail_platform: layer((t) => t.railway === 'platform'),
    parking: layer((t) => t.amenity === 'parking', (t) => ({ operator: t.operator || null })),
    beach: layer((t) => t.natural === 'beach'),
    coastline: layer((t) => t.natural === 'coastline'),
    barriers: layer((t) => !!t.barrier, (t) => ({ kind: t.barrier })),
    buildings: layer((t) => !!t.building, (t) => ({ kind: t.building, levels: levels(t), name: t.name || null, shop: t.shop || null })),
  },
};

// Real stand coordinates from the site's own data (type private, not dummy).
const STANDS = [
  ['5 to Go', 'coffee', 43.96496, 28.64489], ['5 to Go', 'coffee', 43.964848, 28.643576],
  ['ASAP Lidl', 'shopping', 43.965397, 28.642427], ['Alibaba', 'shopping', 43.96634, 28.642492],
  ['Altos Bar', 'nightlife', 43.965015, 28.644081], ['American Ice Cream', 'food', 43.964615, 28.64521],
  ['American Ice Cream', 'food', 43.96574, 28.64263], ['Art Area', 'beauty', 43.964886, 28.64431],
  ['Aryo Gaming / No Name Lounge', 'activities', 43.964344, 28.645203], ['August Rumenit', 'food', 43.965702, 28.644077],
  ['BG 5', 'coffee', 43.96587, 28.641743], ['BT', 'financial', 43.965343, 28.641947],
  ['BT X McLaren', 'entertainment', 43.96563, 28.641712], ['Barner', 'shopping', 43.964912, 28.644196],
  ['Basketball', 'activities', 43.96605, 28.642616], ['Basketball', 'activities', 43.96594, 28.642982],
  ['Basketball Court', 'activities', 43.965412, 28.643131], ['Beer Garden', 'nightlife', 43.96606, 28.641539],
  ['Blockbuster Line', 'entertainment', 43.965977, 28.643002], ['Bogas', 'shopping', 43.965263, 28.643127],
  ['Book Zone', 'coffee', 43.96535, 28.643866], ['Boutique Sweets', 'shopping', 43.96401, 28.644806],
  ['Bulevard Doner', 'food', 43.964767, 28.64516], ['Bumbu', 'nightlife', 43.96536, 28.64257],
  ['Bump', 'entertainment', 43.96557, 28.642382], ['Burgerini', 'food', 43.96508, 28.64426],
  ['Burgr Factory', 'food', 43.965797, 28.643757], ['Buzz Over', 'health', 43.964172, 28.645115],
  ['Krust', 'food', 43.964607, 28.64443], ['LIDL', 'shopping', 43.96447, 28.64658],
  ['LIDL Tower #2', 'shopping', 43.9652, 28.64252], ['La Balci', 'food', 43.963924, 28.644804],
  ['La Mici', 'food', 43.96559, 28.644539], ['Lainer', 'beauty', 43.96477, 28.644232],
  ['Lidl Tower #1', 'shopping', 43.96447, 28.643099], ['Lobster Pot Line', 'entertainment', 43.966, 28.642826],
  ['Lotto', 'food', 43.9641, 28.6452], ['Macaroni', 'food', 43.964905, 28.644987],
  ['Made by Society', 'nightlife', 43.963955, 28.645208], ['Maws Shop', 'beauty', 43.96473, 28.644394],
  ['Meat Inc', 'food', 43.964497, 28.6453], ['Medical', 'health', 43.96292, 28.64525],
  ['Modish', 'shopping', 43.96478, 28.644197], ['Muzeul Planetelor', 'entertainment', 43.9646, 28.6417],
  ['Neovista', 'beauty', 43.964867, 28.644882], ['Nibiru Arena', 'entertainment', 43.963524, 28.643019],
  ['Nibiru Central Stage', 'entertainment', 43.964993, 28.646189], ['Nibiru Space Theater', 'entertainment', 43.9642, 28.6444],
  ['Nikos Greek Taverna', 'food', 43.96584, 28.643614], ['Noriel', 'shopping', 43.963734, 28.64571],
  ['Oppo', 'shopping', 43.965313, 28.642702], ['Trenta Pizza', 'food', 43.96542, 28.643915],
  ['Troll Escape Rooms', 'entertainment', 43.96504, 28.64319], ['Tuborg', 'nightlife', 43.964718, 28.643044],
  ['Urban Braids', 'beauty', 43.964737, 28.644365], ['Ursus Beer Station', 'nightlife', 43.964043, 28.645178],
  ['Ursus Cooler', 'nightlife', 43.96562, 28.642931], ['Ursus Remix', 'nightlife', 43.964, 28.645855],
  ['Ursus Sports Bar', 'activities', 43.965557, 28.643291], ['Vafe Obraznice', 'food', 43.964394, 28.645098],
  ['Velo', 'entertainment', 43.96562, 28.64278], ['Vending Machines', 'food', 43.965256, 28.64567],
  ['Vending machines', 'food', 43.96275, 28.64514], ['Vitium Burgers', 'food', 43.964005, 28.644886],
  ['Young Rich White', 'shopping', 43.964912, 28.643684],
];
out.stands = STANDS.map(([name, category, lat, lng]) => { const [u, v] = toUV(lat, lng); return { name, category, source: 'site_coordinates', lat, lng, u: r1(u), v: r1(v), grid: grid(u, v) }; });

// Points read off the official map image (native 3840x2016 pixels), converted with the fitted transform.
const IMG = [
  ['entrance_nw', 'Acces Rapid (north-west entrance)', 'entrance', 1562, 425],
  ['entrance_se', 'Acces Rapid (south-east entrance, beach side)', 'entrance', 3382, 1784],
  ['beraria_c', 'Beraria Nibiru by Ursus (C)', 'venue', 1772, 733],
  ['fool_standup_d', 'The Fool Stand-up Comedy (D)', 'venue', 2941, 1300],
  ['hype_play_e', 'Hype Play (E)', 'experience', 3037, 1406],
  ['fun_park_f', 'Parc de distractii (F)', 'experience', 2070, 549],
  ['ferris_wheel_h', 'Roata panoramica (H)', 'experience', 2008, 890],
  ['zipline_j', 'Tiroliana Lidl (J)', 'experience', 2365, 1169],
  ['internet_cafe_k', 'Internet cafe Aryo Gaming (K)', 'experience', 3034, 1044],
  ['expo_reptile_l', 'Expo Reptile (L)', 'experience', 1975, 1101],
  ['tattoo_m', 'Soundwaves Tattoo (M)', 'experience', 3101, 1084],
  ['padel_p', 'Terenuri de padel by Lidl (P)', 'sport', 2413, 830],
  ['roller_rink_q', 'Roller rink (Q)', 'sport', 1747, 1013],
  ['music_s', 'Domeniile Mitroi music spot (S)', 'music', 2248, 616],
  ['music_t', 'The Bus music spot (T)', 'music', 2100, 1013],
  ['music_v', 'Piata Nibiru music spot (V)', 'music', 2800, 1127],
  ['wc_nw', 'Toalete north-west', 'toilets', 1620, 720],
  ['wc_ne', 'Toalete north-east (by Central Stage)', 'toilets', 2920, 600],
  ['wc_se', 'Toalete south-east (by VIP)', 'toilets', 2785, 1488],
  ['hospital_nw', 'Spital / medical tent north-west', 'medical', 1603, 956],
  ['vip_zone', 'Zona VIP by the Arena', 'vip', 2762, 1548],
  ['carousel_tent', 'Striped carousel tent (south-west lawn)', 'landmark', 1780, 1691],
];
out.image_points = IMG.map(([id, name, kind, px, py]) => { const [u, v] = imgToUV(px, py); return { id, name, kind, source: 'official_map_image', accuracy_m: 15, px, py, u: r1(u), v: r1(v), grid: grid(u, v) }; });

fs.writeFileSync('nibiru_venue.json', JSON.stringify(out));
const cnt = Object.fromEntries(Object.entries(out.osm).map(([k, v]) => [k, v.length]));
console.log('osm layers', JSON.stringify(cnt));
console.log('stands', out.stands.length, 'image points', out.image_points.length, 'size KB', Math.round(fs.statSync('nibiru_venue.json').size / 1024));
for (const p of out.image_points.concat(out.stands.filter((s) => /Arena|Central|Space|Medical|LIDL$|Planet/.test(s.name)))) console.log((p.id || p.name).padEnd(24), 'grid', p.grid.join(','));
