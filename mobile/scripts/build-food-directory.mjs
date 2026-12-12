// Builds mobile/data/food_directory.generated.json from the official NIBIRU data in shared/data:
//   nibiru_official_stores.json  (174 places from the official 2026 map + nibiru.net, with positions)
//   nibiru_menu_research.json    (prices reported by the press; verified=false until stands confirm)
//   nibiru_menu_research_web.json (the brands' own restaurant prices on delivery apps; only for brands with no
//                                 press-reported menu, and marked approx so the UI shows them as approximate)
// One entry per food/coffee/bar brand, with every stand position, a category, a "vibe" colour pair for its
// badge (our own badge, never the brand's trademark logo) and its menu where one is known.
// Run: node scripts/build-food-directory.mjs
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..', '..');
const stores = JSON.parse(readFileSync(join(root, 'shared/data/nibiru_official_stores.json'), 'utf8'));
const research = JSON.parse(readFileSync(join(root, 'shared/data/nibiru_menu_research.json'), 'utf8'));
const webFile = join(root, 'shared/data/nibiru_menu_research_web.json');
const webResearch = existsSync(webFile) ? JSON.parse(readFileSync(webFile, 'utf8')) : { vendors: [] };

const norm = (text) => text.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '');

// Category by brand name first, then by the official map kind.
const RULES = [
  ['burgers', /burger|burgr|meatinc|vitium/],
  ['pizza', /pizza|domino|krust|trenta/],
  ['chicken', /kfc|chicken/],
  ['mexican', /taco|sombrero|burrito/],
  ['greek', /greek|gyros|nikos|ikaria/],
  ['asian', /noodle|japanos|bao|treevi|bumbu|pokka|sushi|wok/],
  ['shaorma', /shaorm|doner|kebab|pljeskavica/],
  ['grill', /bbq|mici|porc|rumenit|balci|grill/],
  ['desserts', /icecream|waffle|vafe|donut|baklava|cannol|popcorn|crepe|clatit|panadrino|sweet/],
  ['coffee', /coffee|cafe|5togo|kaf$|dabo/],
  ['drinks', /^bar\d|bar$|beer|ursus|cocktail|jager|redbull|tuborg|kranz|domeniile|altos|reina|ruby|sprite|vending/],
];
export const CATEGORY = {
  burgers: { label: 'Burgers', emoji: '🍔', palette: ['#FF8A3D', '#3A1206'] },
  pizza: { label: 'Pizza', emoji: '🍕', palette: ['#FF5B4D', '#3A0B0B'] },
  chicken: { label: 'Chicken', emoji: '🍗', palette: ['#FFB23D', '#3A1A06'] },
  mexican: { label: 'Mexican', emoji: '🌮', palette: ['#B86BFF', '#22093A'] },
  greek: { label: 'Greek', emoji: '🥙', palette: ['#4DA6FF', '#071C3A'] },
  asian: { label: 'Asian', emoji: '🍜', palette: ['#FF4D7A', '#3A0717'] },
  shaorma: { label: 'Shaorma & doner', emoji: '🌯', palette: ['#FFD23D', '#3A2A06'] },
  grill: { label: 'Grill & BBQ', emoji: '🔥', palette: ['#FF6A2E', '#2E0E04'] },
  desserts: { label: 'Desserts', emoji: '🍦', palette: ['#FF9ACB', '#3A0A26'] },
  coffee: { label: 'Coffee', emoji: '☕', palette: ['#D9A066', '#2A1606'] },
  drinks: { label: 'Bars & drinks', emoji: '🍹', palette: ['#7FE6D4', '#06302A'] },
  street: { label: 'Street food', emoji: '🍟', palette: ['#FFC266', '#3A2406'] },
};

function categoryOf(name, kind) {
  const key = norm(name);
  for (const [category, re] of RULES) if (re.test(key)) return category;
  if (kind === 'bar') return 'drinks';
  if (kind === 'coffee') return 'coffee';
  return 'street';
}

// A small hue shift per brand so two burger places do not look identical.
function hash(text) { let h = 2166136261; for (const ch of text) h = Math.imul(h ^ ch.charCodeAt(0), 16777619); return h >>> 0; }
function shift(hex, amount) {
  const n = parseInt(hex.slice(1), 16);
  const c = [n >> 16, (n >> 8) & 255, n & 255].map((v) => Math.max(0, Math.min(255, Math.round(v + amount))));
  return '#' + c.map((v) => v.toString(16).padStart(2, '0')).join('').toUpperCase();
}
function badgeText(name) {
  const clean = name.replace(/[·(].*$/, '').replace(/'s\b/i, '').trim();
  if (/^bar\s*\d+/i.test(clean)) return 'B' + clean.match(/\d+/)[0];
  if (/^festival bar$/i.test(clean)) return 'BAR';
  const words = clean.split(/[\s/&+-]+/).filter((w) => w && !/^(the|la|de|by|and|co)$/i.test(w));
  if (words.length === 1) return words[0].slice(0, words[0].length <= 4 ? 4 : 2).toUpperCase();
  return (words[0][0] + words[1][0]).toUpperCase();
}

const menus = new Map(research.vendors.map((vendor) => [norm(vendor.name), vendor]));
// Restaurant prices from delivery apps, used only where the press reported nothing for NIBIRU.
const webMenus = new Map(webResearch.vendors.filter((vendor) => vendor.items.length).map((vendor) => [norm(vendor.name), vendor]));
// Listed under food on the official map but not places to eat or drink.
const NOT_FOOD = new Set(['kent', 'houseofglo', 'lotto', 'bookzone']);
// Numbered bars carry their position in the facilities list, not in places.
const facilityBars = stores.facilities.filter((item) => item.kind === 'bar')
  .map((item) => ({ id: 'festival_bar', name: 'Festival bar', kind: 'bar', positions: [{ px: item.px, py: item.py }] }));
const brands = new Map();
for (const place of [...stores.places, ...facilityBars]) {
  if (!['food', 'coffee', 'bar'].includes(place.kind) || NOT_FOOD.has(norm(place.name))) continue;
  // BAR 01..16 have no position of their own; the unnamed bar markers on the map stand in for them.
  if (/^bar\s*\d+/i.test(place.name) && !(place.positions ?? []).length) continue;
  const key = norm(place.name).replace(/^tacobell$/, 'tacobell').replace(/^redbull$/, 'redbull');
  const positions = (place.positions ?? []).map((p, i) => ({ id: i ? `${place.id}_${i + 1}` : place.id, px: p.px, py: p.py }));
  const existing = brands.get(key);
  if (existing) { existing.positions.push(...positions); continue; }
  const category = categoryOf(place.name, place.kind);
  const [bg, ink] = CATEGORY[category].palette;
  const h = hash(key);
  const press = menus.get(key);
  const menu = press ?? webMenus.get(key);
  const approx = !press && !!menu;
  brands.set(key, {
    id: place.id,
    name: place.name,
    kind: place.kind,
    category,
    badge: badgeText(place.name),
    palette: [shift(bg, (h % 41) - 20), ink],
    positions,
    menu: menu ? menu.items.map((item, i) => ({
      id: `${place.id}_m${i + 1}`, name: item.name, category: item.category, price_bani: item.price_bani,
      ...(approx ? { approx: true } : {}),
    })) : [],
    menu_confidence: menu?.confidence ?? null,
    // press = reported for NIBIRU 2026; web = the brand's restaurant prices on delivery apps (approximate)
    menu_source: press ? 'press' : approx ? 'web' : null,
    ...(approx ? { menu_source_url: menu.items[0].source_url } : {}),
  });
}

const list = [...brands.values()].map((brand) => {
  // de-duplicate stand positions that the two sources both list (same spot within ~25 image px)
  const unique = [];
  for (const p of brand.positions) if (!unique.some((q) => Math.hypot(q.px - p.px, q.py - p.py) < 25)) unique.push(p);
  const prices = brand.menu.map((item) => item.price_bani);
  return { ...brand, positions: unique, price_min: prices.length ? Math.min(...prices) : null, price_max: prices.length ? Math.max(...prices) : null };
}).sort((a, b) => a.name.localeCompare(b.name));

const out = {
  generated_by: 'mobile/scripts/build-food-directory.mjs',
  sources: {
    stores: 'shared/data/nibiru_official_stores.json', menus: 'shared/data/nibiru_menu_research.json', press: research.sources,
    web_menus: 'shared/data/nibiru_menu_research_web.json',
  },
  note: 'Menu prices come from press reports for NIBIRU 2026 and are not verified by the stands yet.',
  web_note: "Approximate: the brand's own restaurant prices on delivery apps, outside the festival. Stand prices may differ.",
  categories: CATEGORY,
  brands: list,
};
writeFileSync(join(here, '..', 'data', 'food_directory.generated.json'), JSON.stringify(out) + '\n');
// The backend AI reads the same directory (kept inside backend/ so the Railway build has it).
mkdirSync(join(root, 'backend', 'app', 'ai', 'data'), { recursive: true });
writeFileSync(join(root, 'backend', 'app', 'ai', 'data', 'food_directory.json'), JSON.stringify(out) + '\n');
console.log(`food directory: ${list.length} brands, ${list.filter((b) => b.menu.length).length} with menus (${list.filter((b) => b.menu_source === 'web').length} from web prices), ${list.reduce((n, b) => n + b.positions.length, 0)} stands on the map`);
