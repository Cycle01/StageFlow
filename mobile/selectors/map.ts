import { getRouteLocal } from '../services/offline/dijkstra';
import type { MapTarget } from '../stores/session';
import type { Bootstrap, LiveState } from '../types/api';
import { activeOffers } from './live';

export const MAP_FILTERS = ['All', 'Stages', 'Food', 'Drinks', 'Water', 'Toilets', 'Shuttles', 'First Aid'] as const;
export type MapFilter = typeof MAP_FILTERS[number];

const poiFilters: Partial<Record<MapFilter, string[]>> = {
  Water: ['water'], Toilets: ['toilets'], Shuttles: ['shuttle_stop', 'rideshare'], 'First Aid': ['first_aid', 'security'],
};

export function selectMap(pack: Bootstrap, live: LiveState, filter: MapFilter, now: number) {
  const queues = new Map(live.vendors.map((item) => [item.vendor_id, item]));
  const offers = new Set(activeOffers(live, now).map((item) => item.vendor_id));
  return {
    zones: pack.zones,
    vendors: pack.vendors.filter((vendor) => filter === 'All' || filter.toLowerCase() === vendor.category)
      .map((vendor) => ({ ...vendor, queue: queues.get(vendor.id), hasOffer: offers.has(vendor.id) })),
    pois: pack.pois.filter((poi) => filter === 'All' || poiFilters[filter]?.includes(poi.category)),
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
  }
}

export function selectRoute(pack: Bootstrap, from: string, target: MapTarget | null) {
  if (!target) return null;
  const destination = describeTarget(pack, target);
  if (!destination) return null;
  const route = getRouteLocal(pack.zone_edges, from, destination.zoneId);
  if (!route) return null;
  const points = route.path_zone_ids.flatMap((id) => {
    const zone = pack.zones.find((item) => item.id === id);
    return zone ? [zone] : [];
  });
  return { ...route, points, destination: destination.name };
}
