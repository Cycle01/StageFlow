// Fetch wrapper. Every organizer request sends X-Organizer-Key (MAP.md §5, §9.3).
import type {
  EmergencyState, ErrorEnvelope, FestivalClock, LiveState, NewsItem, SimulateResult, SocialPost, SocialPostInput,
  QueueReports, StaffPosition, VendorInfo,
} from "./types";

const API_URL = (import.meta.env.VITE_API_URL ?? "http://localhost:8000").replace(/\/+$/, "");
// The key comes from the build (local dev) or is typed once in the panel and kept in this browser
// (hosted build), so the deployed JavaScript never contains it.
const BUILD_KEY = import.meta.env.VITE_ORGANIZER_KEY?.trim() ?? "";
const KEY_STORAGE = "sf-organizer-key";
export const KEY_INVALID_EVENT = "sf-organizer-key-invalid";

export function organizerKey(): string {
  return BUILD_KEY || localStorage.getItem(KEY_STORAGE) || "";
}
export function saveOrganizerKey(key: string) {
  localStorage.setItem(KEY_STORAGE, key.trim());
}
export function forgetOrganizerKey() {
  localStorage.removeItem(KEY_STORAGE);
}
export const POLL_MS = Number(import.meta.env.VITE_POLL_MS ?? 2000);

// /bootstrap is persona-authenticated; the panel only uses it for vendor names and throughput.
const DEFAULT_PERSONA_ID = "a1111111-1111-4111-8111-111111111111";

export class ApiError extends Error {
  code: string;
  status: number;
  constructor(code: string, message: string, status: number) {
    super(message);
    this.code = code;
    this.status = status;
  }
}

async function request<T>(path: string, init: RequestInit = {}, timeoutMs = 6000, persona = false): Promise<T> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  const headers: Record<string, string> = init.body instanceof FormData ? {} : { "Content-Type": "application/json" };
  if (persona) headers["X-Demo-Persona"] = DEFAULT_PERSONA_ID;
  else headers["X-Organizer-Key"] = organizerKey();
  try {
    const res = await fetch(`${API_URL}/api/v1${path}`, { ...init, headers, signal: controller.signal });
    const body = res.status === 204 ? null : await res.json().catch(() => null);
    if (!res.ok) {
      const envelope = (body as ErrorEnvelope | null)?.error ?? (body as { detail?: ErrorEnvelope } | null)?.detail?.error;
      if (!persona && envelope?.code === "invalid_organizer_key" && !BUILD_KEY) {
        forgetOrganizerKey();
        window.dispatchEvent(new Event(KEY_INVALID_EVENT));
      }
      throw new ApiError(envelope?.code ?? "internal_error", envelope?.message ?? `Request failed (${res.status}).`, res.status);
    }
    return body as T;
  } catch (err) {
    if (err instanceof ApiError) throw err;
    throw new ApiError("network", "Backend unreachable.", 0);
  } finally {
    clearTimeout(timer);
  }
}

const post = <T>(path: string, body: unknown) => request<T>(path, { method: "POST", body: JSON.stringify(body) });
const send = <T>(method: "PUT" | "PATCH" | "DELETE", path: string, body?: unknown) =>
  request<T>(path, { method, body: body === undefined ? undefined : JSON.stringify(body) });

export const api = {
  liveState: () => request<LiveState>("/live-state", {}, 3000),
  vendors: async (): Promise<VendorInfo[]> => {
    const pack = await request<{ vendors: VendorInfo[] }>("/bootstrap", {}, 10000, true);
    return pack.vendors;
  },
  surge: (vendor_id: string, active: boolean, queue_minutes: number | null = null) =>
    post<{ state_version: number | null }>("/organizer/surge", { vendor_id, active, queue_minutes }),
  flashOffer: (
    vendor_id: string,
    active: boolean,
    discount_percent: number | null = null,
    duration_minutes: number | null = null,
    title: string | null = null,
  ) =>
    post<{ state_version: number | null }>("/organizer/flash-offer", {
      vendor_id,
      active,
      discount_percent,
      duration_minutes,
      title: title?.trim() || null,
    }),
  clock: (mode: "live" | "pinned", pinned_festival_time: string | null = null) =>
    post<{ clock: FestivalClock }>("/organizer/clock", { mode, pinned_festival_time }),
  broadcast: (kind: "announcement" | "schedule_change" | "safety", title: string, body: string) =>
    post<{ news_item: NewsItem }>("/organizer/broadcast", { kind, title, body }),
  reset: () => post<{ state_version: number | null }>("/organizer/reset", {}),
  simulate: (groups = 40) => post<SimulateResult>("/organizer/simulate-groups", { groups }),
  // Migration 0007: emergency broadcast, staff positions, curated social feed.
  emergency: (active: boolean, title?: string, body?: string) =>
    post<EmergencyState>("/organizer/emergency", { active, ...(title ? { title } : {}), ...(body ? { body } : {}) }),
  staff: () => request<StaffPosition[]>("/organizer/staff"),
  saveStaff: (staff: StaffPosition[]) => send<StaffPosition[]>("PUT", "/organizer/staff", staff),
  deleteStaff: (id: string) => send<null>("DELETE", `/organizer/staff/${encodeURIComponent(id)}`),
  queueReports: (hours = 2) => request<QueueReports>(`/organizer/queue-reports?hours=${hours}`),
  social: () => request<SocialPost[]>("/organizer/social"),
  createSocial: (input: SocialPostInput) => post<SocialPost>("/organizer/social", input),
  updateSocial: (id: string, values: Partial<Pick<SocialPost, "caption" | "artist_name" | "is_pinned" | "is_hidden">>) =>
    send<SocialPost>("PATCH", `/organizer/social/${id}`, values),
  deleteSocial: (id: string) => send<null>("DELETE", `/organizer/social/${id}`),
  upload: (file: File) => {
    const form = new FormData();
    form.append("image", file);
    return request<{ image_url: string }>("/organizer/upload", { method: "POST", body: form }, 30000);
  },
};

export const apiUrl = API_URL;
