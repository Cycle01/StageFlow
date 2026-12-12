import type { Language, Mode, QueueLevel, SessionSettings } from './api';

export interface ChatInput {
  message: string;
  mode: Mode;
  zone_id: string;
  demo_prompt_id: string | null;
  language_hint: Language;
  wallet_access: boolean;
  profile: Omit<SessionSettings, 'wallet_access'>;
}

export type SafeAction = { label: string } & (
  | { type: 'view_on_map'; zone_id?: string; vendor_id?: string; poi_id?: string }
  | { type: 'show_path'; to_zone_id: string; from_zone_id?: string }
  | { type: 'open_menu' | 'report_queue'; vendor_id: string }
  | { type: 'open_transport'; route_id: string }
  | { type: 'set_mode'; mode: Mode }
  | { type: 'save_plan' | 'open_wallet' | 'open_emergency' | 'call_112' | 'open_news' }
);

export interface PlanItem {
  kind: 'meal' | 'performance' | 'walk' | 'note';
  starts_at: string; ends_at: string; title: string;
  zone_id: string | null; ref_id: string | null; note: string | null;
}
export interface SavedPlan { title: string; items: PlanItem[] }
export type PlanCard = SavedPlan & {
  type: 'plan'; estimated_spend_bani: number; warnings: string[];
  skipped: { artist_name: string; reason: string }[];
  actions: SafeAction[];
};

export type FoodCard = {
  type: 'food_option'; vendor_id: string; vendor_name: string; zone_name: string;
  total_bani: number; subtotal_bani: number; budget_left_bani: number | null;
  picks: { menu_item_id: string; name: string; quantity: number; allergens: string[] | null }[];
  offer: { discount_percent: number } | null; walking_minutes: number;
  time_to_food_minutes: number; queue_minutes_projected: number; queue_level: QueueLevel;
  deadline: { eat_mode: 'walk' | 'sit'; slack_minutes: number; total_minutes: number } | null;
  warnings: string[]; allergens_unverified: boolean; actions: SafeAction[];
  near_miss?: { relaxed: 'budget'; over_by_bani: number } | { relaxed: 'deadline'; late_by_minutes: number };
};

interface Act { artist_name: string; starts_at: string }
type Walk = { walking_minutes: number };
type Wait = Walk & { vendor_name: string; queue_minutes_projected: number | null };
export type ResultCard = FoodCard | PlanCard | ({ actions: SafeAction[] } & (
  | ({ type: 'route'; to_name: string; path_zone_ids: string[] } & Walk)
  | ({ type: 'poi'; name: string; poi_id: string } & Walk)
  | ({ type: 'queue_status'; level: QueueLevel; source: string } & Wait)
  | ({ type: 'offer'; discount_percent: number; ends_in_minutes: number } & Wait)
  | { type: 'now_playing'; stages: { stage_name: string; current: Act | null; next: Act | null }[] }
  | ({ type: 'performance'; stage_name: string; ends_at: string; status: string } & Act & Walk)
  | ({ type: 'transport_departures'; route_name: string; fare_bani: number | null; kind: string;
       departures: { departure_id: string; departs_at: string; is_last_of_night: boolean; catchable: boolean }[] } & Walk)
  | { type: 'safety'; title: string; body: string; disclaimer: string; nearest_first_aid: Walk & { name: string } }
  | { type: 'wallet_summary'; remaining_bani: number; initial_budget_bani: number; spent_bani: number }
  | { type: 'notice'; title: string; body: string }
  | ({ type: 'bus_line'; line_id: string; direction: 'to_festival' | 'from_festival'; name: string; from_name: string;
       summary: string; after: string | null; next_departures: string[]; next_is_tomorrow: boolean; on_demand_now?: boolean;
       departs_in_minutes: number | null; stop_name: string | null; station_zone_id: string; station_name: string;
       catchable: boolean; source_url: string } & Walk)
  | { type: 'news'; items: NewsCardItem[] }
  | { type: 'food_brand'; brand_id: string; name: string; category: string; category_label: string; emoji: string; badge: string;
      palette: [string, string]; price_min_bani: number | null; price_max_bani: number | null; stands: number;
      menu: { name: string; category: string; price_bani: number; approx?: boolean }[]; menu_source?: 'press' | 'web' | null;
      verified: boolean }
));

/** One line of the `news` card: organizer news or a curated social post (MAP.md §6.6). */
export interface NewsCardItem {
  id: string; source: 'organizer' | 'instagram' | 'tiktok' | 'facebook' | 'website';
  kind: string; title: string; text: string; url: string | null; image_url: string | null; published_at: string | null;
}

export interface AiResponse {
  request_id: string; reply: string; transcript: string | null;
  results: ResultCard[]; actions: SafeAction[]; near_misses?: FoodCard[];
  constraints: { group_size: number; budget_bani: number | null; deadline_minutes: number | null;
    dietary_all: string[]; special_diners: { count: number; dietary: string[] }[]; avoid_allergens: string[] } | null;
  meta: { recommendation_recorded: boolean; fallback_reason: string | null };
}
