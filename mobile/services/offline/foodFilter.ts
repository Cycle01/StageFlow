import { activeOffers } from '../../selectors/live';
import type { Bootstrap, LiveState, MenuItem } from '../../types/api';
import { getRouteLocal } from './dijkstra';

export type FoodSort = 'Fastest Total Time' | 'Lowest Price' | 'Shortest Queue';
export interface FoodFilters {
  budget: number | null;
  dietary: string[];
  offersOnly: boolean;
  shortQueue: boolean;
  sort: FoodSort;
}
export const DEFAULT_FOOD_FILTERS: FoodFilters = {
  budget: null, dietary: [], offersOnly: false, shortQueue: false, sort: 'Fastest Total Time',
};

export const discountedPrice = (price: number, discount: number) => Math.floor(price * (100 - discount) / 100);
export const formatRon = (bani: number) => `${Number.isInteger(bani / 100) ? bani / 100 : (bani / 100).toFixed(2)} RON`;

export function vendorMenu(items: MenuItem[], vendorId: string, percent: number) {
  const categories = ['main', 'snack', 'dessert', 'drink'];
  return items.filter((item) => item.vendor_id === vendorId && item.is_available)
    .sort((a, b) => categories.indexOf(a.category) - categories.indexOf(b.category) || a.sort_order - b.sort_order)
    .map((item) => ({ ...item, priceFinal: discountedPrice(item.price_bani, percent) }));
}

export function filterDirectory(pack: Bootstrap, live: LiveState, zoneId: string, now: number, filters: FoodFilters) {
  const offers = activeOffers(live, now);
  const rows = pack.vendors.flatMap((vendor) => {
    if (!vendor.is_open || vendor.category !== 'food') return [];
    const offer = offers.find((item) => item.vendor_id === vendor.id);
    if (filters.offersOnly && !offer) return [];
    const queue = live.vendors.find((item) => item.vendor_id === vendor.id);
    const minutes = queue?.queue_minutes_projected ?? pack.constants.unknown_queue_assumed_minutes;
    if (filters.shortQueue && minutes >= 10) return [];
    const menu = vendorMenu(pack.menu_items, vendor.id, offer?.discount_percent ?? 0)
      .filter((item) => (filters.budget === null || item.priceFinal <= filters.budget)
        && filters.dietary.every((tag) => item.dietary_tags.includes(tag)))
      .sort((a, b) => a.priceFinal - b.priceFinal || a.sort_order - b.sort_order);
    const route = getRouteLocal(pack.zone_edges, zoneId, vendor.zone_id);
    if (!menu.length || !route) return [];
    return [{ vendor, offer, queue, minutes, walking: route.walking_minutes,
      total: route.walking_minutes + minutes + vendor.prep_minutes, cheapest: menu[0] }];
  });
  const metric = (row: typeof rows[number]) => {
    if (filters.sort === 'Lowest Price') return row.cheapest.priceFinal;
    if (filters.sort === 'Shortest Queue') return row.minutes;
    return row.total;
  };
  return rows.sort((a, b) => metric(a) - metric(b) || a.vendor.id.localeCompare(b.vendor.id));
}
