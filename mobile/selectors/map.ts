import places from '../data/nibiru_places.generated.json';
import { DEMO_STAFF, type StaffPoint } from '../data/emergencyStaff';
import { findStand } from '../services/foodDirectory';
import { getRouteLocal } from '../services/offline/dijkstra';
import { gridToPx, pxToGrid, walkPath, type WalkPath } from '../services/offline/walkRoute';
import type { EmergencyKind, MapTarget } from '../stores/session';
import type { Bootstrap, LiveStaff, LiveState, Point } from '../types/api';
import { activeOffers } from './live';

export const MAP_FILTERS = ['All', 'Stages', 'Food', 'Coffee', 'Bars', 'Shops', 'Sports', 'Fun', 'Water', 'Toilets', 'Shuttles', 'First Aid', 'Services'] as const;
export type MapFilter = typeof MAP_FILTERS[number];
/** Feather icon per filter chip (no emojis in labels). */
export const MAP_FILTER_ICON: Partial<Record<MapFilter, string>> = {
  Stages: 'mic', Food: 'coffee', Coffee: 'coffee', Bars: 'droplet', Shops: 'shopping-bag', Sports: 'activity', Fun: 'star',
  Water: 'droplet', Toilets: 'user', Shuttles: 'truck', 'First Aid': 'plus-square', Services: 'credit-card',
};

const poiFilters: Partial<Record<MapFilter, string[]>> = {
  Water: ['water'], Toilets: ['toilets'], Shuttles: ['shuttle_stop', 'rideshare'], 'First Aid': ['first_aid', 'security'],
};
const officialFilters: Partial<Record<MapFilter, string[]>> = {
  Food: ['food'], Coffee: ['coffee'], Bars: ['bar'], Shops: ['shop', 'lidl'], Sports: ['sport'],
  Fun: ['activity', 'entertainment', 'venue'], Toilets: ['toilets'], 'First Aid': ['medical', 'police', 'help_desk'],
  Services: ['atm', 'top_up', 'locker', 'tickets', 'deposit', 'service', 'entrance', 'vip'],
};
const vendorFilters: Partial<Record<MapFilter, string>> = { Food: 'food', Bars: 'drinks' };

export type OfficialPlace = { id: string; name: string; kind: string; px: number; py: number };
const raw = places as {
  places: OfficialPlace[]; partners: OfficialPlace[];
  facilities: OfficialPlace[]; landmarks: (OfficialPlace & { label: string })[];
};
// Courts and sport spots get their own kind (the official data files them under activity), Lidl its own.
const SPORT = /basket|padel|roller|stay fit|tirolian|football|fotbal/i;
const reclassify = (item: OfficialPlace): OfficialPlace => SPORT.test(item.name) ? { ...item, kind: 'sport' }
  : /lidl/i.test(item.name) ? { ...item, kind: 'lidl' } : item;
export const officialLayer = {
  places: raw.places.map(reclassify),
  partners: raw.partners.map(reclassify),
  facilities: raw.facilities,
  landmarks: raw.landmarks,
  // Sports landmarks (TEREN DE BASKET by BT, TERENURI DE PADEL by LIDL, ROLLER RINK, TIROLIANA LIDL) as places too.
  sports: raw.landmarks.filter((item) => SPORT.test(item.name)).map((item) => ({ ...item, id: `sport_${item.id}`, kind: 'sport' })),
};

// Partners repeat some place ids (Red Bull, Kent): keep the first of each id.
const allOfficial = [...officialLayer.places, ...officialLayer.partners, ...officialLayer.facilities, ...officialLayer.sports]
  .filter((item, index, list) => list.findIndex((other) => other.id === item.id) === index);

export function selectMap(pack: Bootstrap, live: LiveState, filter: MapFilter, now: number) {
  const queues = new Map(live.vendors.map((item) => [item.vendor_id, item]));
  const offers = new Set(activeOffers(live, now).map((item) => item.vendor_id));
  const kinds = officialFilters[filter];
  return {
    zones: pack.zones,
    vendors: pack.vendors.filter((vendor) => filter === 'All' || vendorFilters[filter] === vendor.category)
      .map((vendor) => ({ ...vendor, queue: queues.get(vendor.id), hasOffer: offers.has(vendor.id) })),
    pois: pack.pois.filter((poi) => filter === 'All' || poiFilters[filter]?.includes(poi.category)),
    official: filter === 'All' ? allOfficial : kinds ? allOfficial.filter((item) => kinds.includes(item.kind)) : [],
  };
}

export function describeTarget(pack: Bootstrap, target: MapTarget) {
  switch (target.kind) {
    case 'zone': {
      const zone = pack.zones.find((item) => item.id === target.id);
      return zone && { name: zone.name, zoneId: zone.id, point: zone };
    }
    case 'vendor': {
      const vendor = pack.vendors.find((item) => item.id === target.id);
      return vendor && { name: vendor.name, zoneId: vendor.zone_id, point: vendor };
    }
    case 'poi': {
      const poi = pack.pois.find((item) => item.id === target.id);
      return poi && { name: poi.name, zoneId: poi.zone_id, point: poi };
    }
    case 'official': {
      const item = findOfficial(target.id);
      if (!item) return undefined;
      const point = pxToGrid(item.px, item.py);
      return { name: item.name, zoneId: nearestZone(pack, point).id, point, kind: item.kind };
    }
  }
}

/** Live staff positions from the organizer panel (via /live-state); demo positions until it shares any. */
let liveStaff: StaffPoint[] = [];
export function setLiveStaff(staff: LiveStaff[] | undefined) {
  liveStaff = (staff ?? []).filter((item) => item.active !== false)
    .map((item) => ({ id: item.id, kind: item.kind, name: item.name, px: item.px, py: item.py, demo: false }));
}
const helpStaff = () => (liveStaff.length ? liveStaff : DEMO_STAFF);

export function findOfficial(id: string): (OfficialPlace & { demo?: boolean }) | undefined {
  return officialLayer.places.find((item) => item.id === id) ?? officialLayer.partners.find((item) => item.id === id)
    ?? officialLayer.facilities.find((item) => item.id === id) ?? officialLayer.landmarks.find((item) => item.id === id)
    ?? officialLayer.sports.find((item) => item.id === id)
    ?? helpStaff().map((item) => ({ ...item, kind: item.kind as string })).find((item) => item.id === id)
    ?? findStand(id);
}

/** Nearest pack zone to a grid point (official places carry no zone, so their minutes use the closest zone). */
export function nearestZone(pack: Bootstrap, point: Point) {
  return pack.zones.slice().sort((a, b) => Math.hypot(a.x - point.x, a.y - point.y) - Math.hypot(b.x - point.x, b.y - point.y))[0];
}

/**
 * A walking route. Minutes come from the zone graph (MAP.md §4.3, identical to the backend and the AI);
 * the drawn line (`walk`) follows the real walkways of the official map.
 */
/** A walking route. walking_minutes/path_zone_ids come from the zone graph (MAP.md contract, same as backend and AI);
 *  walk is the drawn line along the real walkways of the official map (services/offline/walkRoute.ts). */
export interface MapRoute {
  walking_minutes: number;
  path_zone_ids: string[];
  /** Coarse fallback line through zone centres, used only when no walkway path is found. */
  points: Point[];
  destination: string;
  walk: WalkPath | null;
  key: string;
}

export function selectRoute(pack: Bootstrap, from: string, target: MapTarget | null, start?: Point | null): MapRoute | null {
  if (!target) return null;
  const destination = describeTarget(pack, target);
  const origin = pack.zones.find((item) => item.id === from);
  if (!destination || !origin) return null;
  const route = getRouteLocal(pack.zone_edges, from, destination.zoneId);
  if (!route) return null;
  const points = route.path_zone_ids.flatMap((id) => {
    const zone = pack.zones.find((item) => item.id === id);
    return zone ? [zone] : [];
  });
  const walk = walkPath(start ?? origin, destination.point);
  const from_ = start ? `${Math.round(start.x)},${Math.round(start.y)}` : from;
  return { ...route, points, destination: destination.name, walk, key: `${from_}>${target.kind}:${target.id}` };
}

/** Route to any grid point (official stalls, staff, exits). */
export function selectRouteToPoint(pack: Bootstrap, from: string, point: Point, name: string, start?: Point | null): MapRoute | null {
  const zoneOrigin = pack.zones.find((item) => item.id === from);
  if (!zoneOrigin) return null;
  const origin = start ?? zoneOrigin;
  const zone = nearestZone(pack, point);
  const route = getRouteLocal(pack.zone_edges, from, zone.id);
  const walk = walkPath(origin, point);
  if (!route || !walk) return null;
  const from_ = start ? `${Math.round(start.x)},${Math.round(start.y)}` : from;
  return { ...route, points: [origin, point], destination: name, walk, key: `${from_}>pt:${Math.round(point.x)},${Math.round(point.y)}` };
}


const EXIT_ZONES = ['main_entrance', 'gate_b'];

export const EMERGENCY_KINDS: { value: EmergencyKind; label: string; icon: string; goal: string }[] = [
  { value: 'medical', label: 'Medical', icon: 'plus-square', goal: 'Nearest first aid' },
  { value: 'security', label: 'Danger / fight', icon: 'shield', goal: 'Nearest police or stewards' },
  { value: 'lost', label: 'Lost someone', icon: 'compass', goal: 'Help desk' },
  { value: 'fire', label: 'Fire', icon: 'alert-octagon', goal: 'Nearest exit, away from it' },
  { value: 'evacuate', label: 'Leave now', icon: 'log-out', goal: 'Nearest exit' },
];

export interface EmergencyVM {
  kind: EmergencyKind;
  /** Where the red route goes for this emergency: a medic, police/stewards, the help desk or an exit. */
  primary: { id: string; name: string; label: string; point: Point; walk: WalkPath | null; metres: number | null; exit: boolean } | null;
  exits: Array<{ id: string; name: string; point: Point; minutes: number | null; walk: WalkPath | null }>;
  staff: Array<StaffPoint & { grid: Point; distanceMetres: number }>;
  nearestMedic: (StaffPoint & { grid: Point; walk: WalkPath | null }) | null;
}

/** Everything emergency mode draws: exit routes from where you are, and every help point by distance. */
export function selectEmergency(pack: Bootstrap, zoneId: string, staffFromLive?: LiveStaff[], kind: EmergencyKind = 'medical', start?: Point | null): EmergencyVM {
  if (staffFromLive) setLiveStaff(staffFromLive);
  const zoneOrigin = pack.zones.find((item) => item.id === zoneId) ?? pack.zones[0];
  // Routes start from the pinned spot / GPS fix when there is one; walking minutes still use the zone graph.
  const origin = start ? { ...zoneOrigin, x: start.x, y: start.y } : zoneOrigin;
  const exits = EXIT_ZONES.flatMap((id) => {
    const zone = pack.zones.find((item) => item.id === id);
    if (!zone) return [];
    return [{
      id, name: zone.name, point: { x: zone.x, y: zone.y },
      minutes: getRouteLocal(pack.zone_edges, origin.id, id)?.walking_minutes ?? null,
      walk: walkPath(origin, zone),
    }];
  }).sort((a, b) => (a.walk?.metres ?? 1e9) - (b.walk?.metres ?? 1e9));
  const kindOf: Record<string, StaffPoint['kind'] | undefined> = { medical: 'medic', police: 'police', help_desk: 'help_desk' };
  const official: StaffPoint[] = officialLayer.facilities.flatMap((item) => {
    const kind = kindOf[item.kind];
    return kind ? [{ id: item.id, kind, name: item.name, px: item.px, py: item.py, demo: false }] : [];
  });
  const fromPack: StaffPoint[] = pack.pois.filter((poi) => poi.category === 'first_aid' || poi.category === 'security').map((poi) => {
    const px = gridToPx(poi.x, poi.y);
    return { id: poi.id, kind: poi.category === 'first_aid' ? 'medic' : 'steward', name: poi.name, px: px.x, py: px.y, demo: false };
  });
  const here = gridToPx(origin.x, origin.y);
  const staff = [...official, ...fromPack, ...helpStaff()].map((item) => ({
    ...item, grid: pxToGrid(item.px, item.py),
    distanceMetres: Math.round(Math.hypot(item.px - here.x, item.py - here.y) * 0.289),
  })).sort((a, b) => a.distanceMetres - b.distanceMetres);
  const medic = staff.find((item) => item.kind === 'medic') ?? null;
  const wanted: Record<EmergencyKind, StaffPoint['kind'][]> = {
    medical: ['medic'], security: ['police', 'steward'], lost: ['help_desk', 'steward'], fire: [], evacuate: [],
  };
  const helper = staff.find((item) => wanted[kind].includes(item.kind));
  let primary: EmergencyVM['primary'] = null;
  if (helper) {
    const walk = walkPath(origin, helper.grid);
    primary = { id: helper.id, name: helper.name, label: EMERGENCY_KINDS.find((item) => item.value === kind)!.goal, point: helper.grid, walk, metres: walk?.metres ?? helper.distanceMetres, exit: false };
  } else if (exits[0]) {
    primary = { id: exits[0].id, name: exits[0].name, label: 'Nearest exit', point: exits[0].point, walk: exits[0].walk, metres: exits[0].walk?.metres ?? null, exit: true };
  }
  return { kind, primary, exits, staff, nearestMedic: medic && { ...medic, walk: walkPath(origin, medic.grid) } };
}
