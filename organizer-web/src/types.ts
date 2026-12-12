// Mirror of the MAP.md §5 payloads the organizer panel reads.

export type QueueLevel = "short" | "moderate" | "surge" | "unknown";
export type LoadLevel = "low" | "moderate" | "high";
export type ClockMode = "live" | "pinned";
export type NewsKind = "announcement" | "schedule_change" | "flash_offer" | "safety";

export interface FestivalClock {
  mode: ClockMode;
  festival_now: string;
  server_now: string;
}

export interface LiveVendor {
  vendor_id: string;
  estimated_minutes: number | null;
  level: QueueLevel;
  source: "crowd" | "organizer_override" | "baseline" | "unknown";
  sample_size: number;
  confidence: "high" | "medium" | "low" | "none";
  updated_at: string | null;
  routed_people_10min: number;
  queue_minutes_projected: number | null;
  load_level: LoadLevel;
}

export interface ActiveOffer {
  id: string;
  vendor_id: string;
  title: string;
  discount_percent: number;
  starts_at: string;
  ends_at: string;
  is_demo: boolean;
}

export interface NewsItem {
  id: string;
  kind: NewsKind;
  title: string;
  body: string;
  vendor_id: string | null;
  created_at: string;
  is_demo: boolean;
}

export type StaffKind = "medic" | "police" | "fire" | "steward" | "help_desk";

export interface StaffPosition {
  id: string;
  kind: StaffKind;
  name: string;
  px: number; // pixels on the official 2026 map image (3840 x 2016)
  py: number;
  active: boolean;
  updated_at?: string | null;
}

export interface EmergencyState {
  active: boolean;
  title: string;
  body: string;
  started_at: string | null;
  ended_at: string | null;
}

export type SocialSource = "instagram" | "tiktok" | "facebook" | "website" | "organizer";
export type SocialKind = "photo" | "video" | "artist_announcement" | "news";

export interface SocialPost {
  id: string;
  source: SocialSource;
  account: string;
  kind: SocialKind;
  caption: string;
  artist_name: string | null;
  url: string | null;
  image_url: string | null;
  published_at: string;
  is_pinned: boolean;
  is_hidden: boolean;
}

export type SocialPostInput = Omit<SocialPost, "id" | "is_hidden" | "published_at"> & { published_at?: string | null };

export interface LiveState {
  is_demo: true;
  state_version: number;
  clock: FestivalClock;
  vendors: LiveVendor[];
  offers: ActiveOffer[];
  news: NewsItem[];
  emergency?: EmergencyState; // migration 0007
  staff?: StaffPosition[];
}

export interface VendorInfo {
  id: string;
  zone_id: string;
  name: string;
  category: "food" | "drinks";
  throughput_people_per_10min: number;
}

export interface SimulateResult {
  groups: number;
  people: number;
  distribution: { vendor_id: string; groups: number; people: number; queue_minutes_projected: number | null }[];
  max_queue_minutes_projected: number | null;
  state_version: number | null;
}

export interface ErrorEnvelope {
  is_demo: true;
  error: {
    code: string;
    message: string;
    http_status: number;
    field: string | null;
    retry_after_seconds: number | null;
    request_id: string | null;
  };
}

// GET /organizer/queue-reports (brand queue reports from the phone's Queue Report screen).
export interface QueueEstimate { brand_id: string; name: string; minutes: number; level: "short" | "moderate" | "surge"; count: number; last_at: string }
export interface QueueReportRow { id: string; kind: "brand" | "vendor"; brand_id: string; name: string; stand_id: string | null; bucket: string; minutes: number; note: string | null; reporter: string; created_at: string }
export interface QueueReports { server_now: string; window_minutes: number; brands: QueueEstimate[]; reports: QueueReportRow[]; reports_last_hour: number; storage: "db" | "memory" }
