// Fetch wrapper. Every organizer request sends X-Organizer-Key (MAP.md §5, §9.3).
import type { ErrorEnvelope, FestivalClock, LiveState, NewsItem, SimulateResult, VendorInfo } from "./types";

const API_URL = (import.meta.env.VITE_API_URL ?? "http://localhost:8000").replace(/\/+$/, "");
const ORGANIZER_KEY = import.meta.env.VITE_ORGANIZER_KEY ?? "stageflow-organizer-demo";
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
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  if (persona) headers["X-Demo-Persona"] = DEFAULT_PERSONA_ID;
  else headers["X-Organizer-Key"] = ORGANIZER_KEY;
  try {
    const res = await fetch(`${API_URL}/api/v1${path}`, { ...init, headers, signal: controller.signal });
    const body = await res.json().catch(() => null);
    if (!res.ok) {
      const envelope = (body as ErrorEnvelope | null)?.error ?? (body as { detail?: ErrorEnvelope } | null)?.detail?.error;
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

export const api = {
  liveState: () => request<LiveState>("/live-state", {}, 3000),
  vendors: async (): Promise<VendorInfo[]> => {
    const pack = await request<{ vendors: VendorInfo[] }>("/bootstrap", {}, 10000, true);
    return pack.vendors;
  },
  surge: (vendor_id: string, active: boolean, queue_minutes: number | null = null) =>
    post<{ state_version: number | null }>("/organizer/surge", { vendor_id, active, queue_minutes }),
  flashOffer: (vendor_id: string, active: boolean, discount_percent: number | null = null, duration_minutes: number | null = null) =>
    post<{ state_version: number | null }>("/organizer/flash-offer", {
      vendor_id,
      active,
      discount_percent,
      duration_minutes,
      title: null,
    }),
  clock: (mode: "live" | "pinned", pinned_festival_time: string | null = null) =>
    post<{ clock: FestivalClock }>("/organizer/clock", { mode, pinned_festival_time }),
  broadcast: (kind: "announcement" | "schedule_change" | "safety", title: string, body: string) =>
    post<{ news_item: NewsItem }>("/organizer/broadcast", { kind, title, body }),
  reset: () => post<{ state_version: number | null }>("/organizer/reset", {}),
  simulate: (groups = 40) => post<SimulateResult>("/organizer/simulate-groups", { groups }),
};

export const apiUrl = API_URL;
