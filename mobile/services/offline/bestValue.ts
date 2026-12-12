// Offline "best value for my balance": runs only on the menu table bundled in the app
// (and the last synced pack), so it works with no signal and no AI.
import { crowdEstimate, FOOD_BRANDS, nearestStand, type CrowdReport, type FoodBrand, type RemoteEstimate } from '../foodDirectory';
import type { Bootstrap } from '../../types/api';

export interface ValuePick {
  brandId: string;
  brandName: string;
  item: string;
  priceBani: number;
  walkMinutes: number | null;
  queueMinutes: number | null;
  standId: string | null;
  /** Lower is better: price plus what walking and queuing cost you, in bani. */
  score: number;
}

// One minute of walking or queuing "costs" this much when ranking (1.5 lei / 1 lei).
const WALK_BANI_PER_MIN = 150;
const QUEUE_BANI_PER_MIN = 100;
const UNKNOWN_QUEUE_MIN = 8;

function picksFor(brand: FoodBrand, category: string, pack: Bootstrap, zoneId: string, reports: Record<string, CrowdReport[]>, remote: Record<string, RemoteEstimate>, now: number) {
  const items = brand.menu.filter((item) => item.category === category && item.price_bani > 0);
  if (!items.length) return [];
  const stand = nearestStand(brand, pack, zoneId);
  const queue = crowdEstimate(reports[brand.id], now, remote[brand.id]);
  const walk = stand?.minutes ?? null;
  const queueMinutes = queue?.minutes ?? null;
  return items.map((item): ValuePick => ({
    brandId: brand.id, brandName: brand.name, item: item.name, priceBani: item.price_bani,
    walkMinutes: walk, queueMinutes, standId: stand?.id ?? null,
    score: item.price_bani + (walk ?? 10) * WALK_BANI_PER_MIN + (queueMinutes ?? UNKNOWN_QUEUE_MIN) * QUEUE_BANI_PER_MIN,
  }));
}

export interface BestValue {
  meals: ValuePick[];
  drinks: ValuePick[];
  /** Cheapest main + cheapest drink that fit together, if any. */
  combo: { meal: ValuePick; drink: ValuePick; totalBani: number } | null;
  /** How many of the cheapest meal the balance still covers. */
  cheapestMealsLeft: number;
}

export function bestValue(balanceBani: number, pack: Bootstrap, zoneId: string, reports: Record<string, CrowdReport[]>, remote: Record<string, RemoteEstimate> = {}, now = Date.now()): BestValue {
  const meals: ValuePick[] = [];
  const drinks: ValuePick[] = [];
  for (const brand of FOOD_BRANDS) {
    meals.push(...picksFor(brand, 'main', pack, zoneId, reports, remote, now));
    drinks.push(...picksFor(brand, 'drink', pack, zoneId, reports, remote, now));
  }
  const affordable = (list: ValuePick[]) => list.filter((pick) => pick.priceBani <= balanceBani)
    .sort((a, b) => a.score - b.score || a.priceBani - b.priceBani);
  // One pick per brand so the list is varied.
  const onePerBrand = (list: ValuePick[]) => list.filter((pick, i) => list.findIndex((other) => other.brandId === pick.brandId) === i);
  const bestMeals = onePerBrand(affordable(meals)).slice(0, 5);
  const bestDrinks = onePerBrand(affordable(drinks)).slice(0, 3);
  const cheapestMeal = [...meals].sort((a, b) => a.priceBani - b.priceBani)[0];
  const cheapestDrink = [...drinks].sort((a, b) => a.priceBani - b.priceBani)[0];
  const combo = cheapestMeal && cheapestDrink && cheapestMeal.priceBani + cheapestDrink.priceBani <= balanceBani
    ? { meal: bestMeals[0] && bestMeals[0].priceBani + cheapestDrink.priceBani <= balanceBani ? bestMeals[0] : cheapestMeal,
      drink: cheapestDrink, totalBani: 0 }
    : null;
  if (combo) combo.totalBani = combo.meal.priceBani + combo.drink.priceBani;
  return {
    meals: bestMeals, drinks: bestDrinks, combo,
    cheapestMealsLeft: cheapestMeal ? Math.max(0, Math.floor(balanceBani / cheapestMeal.priceBani)) : 0,
  };
}
