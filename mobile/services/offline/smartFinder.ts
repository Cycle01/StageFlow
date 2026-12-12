import type { Bootstrap, LiveState } from '../../types/api';
import type { FoodCard } from '../../types/ai';
import { activeOffers } from '../../selectors/live';
import { getRouteLocal } from './dijkstra';
import { vendorMenu } from './foodFilter';

export interface Search {
  zone: string; destination: string; group: number; budget: number | null;
  deadline: number | null; dietary: string[];
}

// Offline results use cached observed waits, with no projected arrivals or recommendation writes.
export function smartFinder(pack: Bootstrap, live: LiveState, now: number, query: Search): FoodCard[] {
  const offers = activeOffers(live, now);
  const cards: FoodCard[] = [];
  for (const vendor of pack.vendors) {
    if (!vendor.is_open) continue;
    const offer = offers.find(o => o.vendor_id === vendor.id);
    const item = vendorMenu(pack.menu_items, vendor.id, offer?.discount_percent ?? 0)
      .filter(i => i.category === 'main' && query.dietary.every(tag => i.dietary_tags.includes(tag)))
      .sort((a, b) => a.priceFinal - b.priceFinal || a.sort_order - b.sort_order)[0];
    if (!item) continue;
    const total = item.priceFinal * query.group;
    if (query.budget !== null && total > query.budget) continue;
    const walk = getRouteLocal(pack.zone_edges, query.zone, vendor.zone_id);
    const back = getRouteLocal(pack.zone_edges, vendor.zone_id, query.destination);
    if (!walk || !back) continue;
    const queue = live.vendors.find(q => q.vendor_id === vendor.id);
    const minutes = queue?.estimated_minutes ?? pack.constants.unknown_queue_assumed_minutes;
    const ttf = walk.walking_minutes + minutes + vendor.prep_minutes;
    const fastest = ttf + back.walking_minutes;
    if (query.deadline !== null && fastest > query.deadline) continue;
    const sit = query.deadline !== null && fastest + pack.constants.eat_sit_minutes <= query.deadline;
    const elapsed = fastest + (sit ? pack.constants.eat_sit_minutes : 0);
    cards.push({
      type: 'food_option', vendor_id: vendor.id, vendor_name: vendor.name,
      zone_name: pack.zones.find(z => z.id === vendor.zone_id)?.name ?? vendor.zone_id,
      picks: [{ menu_item_id: item.id, name: item.name, quantity: query.group, allergens: item.allergens }],
      allergens_unverified: item.allergens === null, offer: offer ?? null,
      total_bani: total, subtotal_bani: item.price_bani * query.group,
      budget_left_bani: query.budget === null ? null : query.budget - total,
      walking_minutes: walk.walking_minutes, time_to_food_minutes: ttf,
      queue_minutes_projected: minutes, queue_level: queue?.level ?? 'unknown',
      deadline: query.deadline === null ? null : {
        eat_mode: sit ? 'sit' : 'walk', total_minutes: elapsed, slack_minutes: query.deadline - elapsed,
      },
      warnings: ['offline_cached_queues', ...(queue?.estimated_minutes == null ? ['queue_unknown'] : [])],
      actions: [{ type: 'view_on_map', vendor_id: vendor.id, label: 'View on Map' },
        { type: 'open_menu', vendor_id: vendor.id, label: 'Open Menu' }],
    });
  }
  const surge = (c: FoodCard) => Number(c.queue_minutes_projected >= pack.constants.surge_threshold_minutes);
  return cards.sort((a, b) => surge(a) - surge(b)
    || Number(a.deadline?.eat_mode === 'walk') - Number(b.deadline?.eat_mode === 'walk')
    || a.time_to_food_minutes - b.time_to_food_minutes || a.total_bani - b.total_bani
    || a.vendor_id.localeCompare(b.vendor_id)).slice(0, 2);
}
