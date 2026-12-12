export type Language = 'ro' | 'en';
export type QueueLevel = 'short' | 'moderate' | 'surge' | 'unknown';
export type QueueSource = 'crowd' | 'organizer_override' | 'baseline' | 'unknown';
export type QueueBucket = '0-5' | '5-10' | '10-20' | '20+';
export type Mode = 'copilot' | 'planner' | 'emergency';

export interface Point { x: number; y: number }
export interface Zone extends Point {
  id: string;
  name: string;
  kind: string;
  sort_order: number;
}
export interface ZoneEdge {
  id: string;
  from_zone_id: string;
  to_zone_id: string;
  walking_minutes: number;
  note: string;
}
export interface Poi extends Point {
  id: string;
  zone_id: string;
  name: string;
  category: string;
}
export interface Vendor extends Point {
  id: string;
  zone_id: string;
  name: string;
  category: 'food' | 'drinks';
  kind: string;
  description: string;
  throughput_people_per_10min: number;
  baseline_queue_minutes: number;
  prep_minutes: number;
  is_open: boolean;
}
export interface MenuItem {
  id: string;
  vendor_id: string;
  name: string;
  category: string;
  price_bani: number;
  dietary_tags: string[];
  allergens: string[] | null;
  is_available: boolean;
  sort_order: number;
}
export interface Persona {
  id: string;
  display_name: string;
  tagline: string;
  language: Language;
  home_zone_id: string;
  dietary: string[];
  default_group_size: number;
  initial_budget_bani: number;
  wallet_access_default: boolean;
  favorite_artist_ids: string[];
}
export interface Performance {
  id: string;
  artist_id: string;
  stage_zone_id: string;
  starts_at: string;
  ends_at: string;
}
export interface TransportRoute {
  id: string;
  name: string;
  kind: string;
  destination: string;
  pickup_zone_id: string;
  pickup_poi_id: string;
  fare_bani: number | null;
  provenance: string;
  note: string;
}
export interface TransportDeparture {
  id: string;
  route_id: string;
  departs_at: string;
  is_last_of_night: boolean;
}
export interface NewsItem {
  id: string;
  kind: string;
  title: string;
  body: string;
  vendor_id: string | null;
  created_at: string;
  is_demo: boolean;
}
export interface FestivalClock {
  mode: 'pinned' | 'live';
  festival_now: string;
  server_now: string;
}
export interface VendorState {
  vendor_id: string;
  estimated_minutes: number | null;
  level: QueueLevel;
  source: QueueSource;
  sample_size: number;
  confidence: 'low' | 'medium' | 'high';
  updated_at: string | null;
  routed_people_10min: number;
  queue_minutes_projected: number | null;
  load_level: 'low' | 'moderate' | 'high';
}
export interface Offer {
  id: string;
  vendor_id: string;
  title: string;
  discount_percent: number;
  starts_at: string;
  ends_at: string;
  is_demo: boolean;
}
export type StaffKind = 'medic' | 'police' | 'fire' | 'steward' | 'help_desk';
/** Live emergency staff position (organizer panel), pixels on the official 2026 map image (3840 x 2016). */
export interface LiveStaff { id: string; kind: StaffKind; name: string; px: number; py: number; active: boolean }
/** Organizer emergency broadcast: while active, every phone shows the emergency map. */
export interface EmergencyBroadcast { active: boolean; title: string; body: string; started_at: string | null; ended_at: string | null }
/** Organizer-curated post from the official social accounts or website (GET /news?include=social). */
export interface SocialPost {
  id: string;
  source: 'instagram' | 'tiktok' | 'facebook' | 'website' | 'organizer';
  account: string;
  kind: 'photo' | 'video' | 'artist_announcement' | 'news';
  caption: string;
  artist_name: string | null;
  url: string | null;
  image_url: string | null;
  published_at: string;
  is_pinned: boolean;
}
export interface LiveState {
  is_demo: boolean;
  state_version: number;
  clock: FestivalClock;
  vendors: VendorState[];
  offers: Offer[];
  news: NewsItem[];
  /** Additive (migration 0007); absent on older backends and in bundled fixtures. */
  emergency?: EmergencyBroadcast;
  staff?: LiveStaff[];
}
export interface Bootstrap {
  is_demo: boolean;
  pack_version: string;
  generated_at: string;
  festival: { id: string; name: string; venue_label: string; timezone: string; starts_at: string; ends_at: string; disclaimer: string };
  persona_id: string;
  personas: Persona[];
  zones: Zone[];
  zone_edges: ZoneEdge[];
  pois: Poi[];
  artists: { id: string; name: string; genre: string }[];
  performances: Performance[];
  vendors: Vendor[];
  menu_items: MenuItem[];
  transport_routes: TransportRoute[];
  transport_departures: TransportDeparture[];
  safety_guidance: { id: string; topic: string; title_en: string; body_en: string; title_ro: string; body_ro: string; source: string }[];
  demo_prompts: { id: string; mode: Mode; language: Language; text: string }[];
  constants: {
    queue_short_max: number;
    queue_moderate_max: number;
    surge_threshold_minutes: number;
    near_tie_minutes: number;
    eat_sit_minutes: number;
    eat_walk_minutes: number;
    unknown_queue_assumed_minutes: number;
    queue_report_cooldown_minutes: number;
    bucket_minutes: Record<QueueBucket, number>;
    live_poll_ms: number;
    emergency_number: string;
    currency: string;
    voice_enabled: boolean;
  };
  news: NewsItem[];
  live: LiveState;
}
export interface ApiErrorEnvelope {
  error: {
    code: string; message: string; http_status?: number; field?: string | null;
    retry_after_seconds?: number | null; request_id?: string; details?: Record<string, unknown>;
  };
}
export interface QueueReport {
  is_demo: boolean;
  report_id: string;
  accepted: boolean;
  next_allowed_at: string;
  queue: Omit<VendorState, 'routed_people_10min' | 'queue_minutes_projected' | 'load_level'>;
  state_version: number | null;
}
export type ExpenseCategory = 'food' | 'drinks' | 'transport' | 'other';
export interface ExpenseInput {
  amount_bani: number;
  category: ExpenseCategory;
  label: string;
  vendor_id: string | null;
}
export interface Expense extends ExpenseInput {
  id: string;
  created_at: string;
}
export interface Wallet {
  is_demo: boolean;
  persona_id: string;
  initial_budget_bani: number;
  spent_bani: number;
  remaining_bani: number;
  by_category: Record<ExpenseCategory, number>;
  expenses: Expense[];
  vouchers: (Pick<Offer, 'vendor_id' | 'title' | 'discount_percent' | 'ends_at'> & {
    offer_id: string;
    vendor_name: string;
    is_simulated: boolean;
  })[];
}
export interface ExpenseCreated {
  is_demo: boolean;
  expense: Expense;
  initial_budget_bani: number;
  spent_bani: number;
  remaining_bani: number;
}
export interface SessionSettings {
  dietary: string[];
  favorite_artist_ids: string[];
  wallet_access: boolean;
}
