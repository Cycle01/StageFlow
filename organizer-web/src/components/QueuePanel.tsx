import { useCallback, useEffect, useState } from "react";
import { ApiError, api } from "../api";
import type { QueueReports } from "../types";

type Notify = (kind: "ok" | "error", text: string) => void;

const LEVEL_TINT: Record<string, string> = { short: "#3DDC97", moderate: "#FFC24D", surge: "#FF4D6D" };
const ago = (iso: string, now: number) => {
  const minutes = Math.max(0, Math.round((now - Date.parse(iso)) / 60_000));
  return minutes < 1 ? "just now" : minutes < 60 ? `${minutes} min ago` : `${Math.floor(minutes / 60)} h ${minutes % 60} min ago`;
};

/** Festival-goers' queue reports from the phone's Queue Report screen, refreshed every few seconds. */
export function QueuePanel({ notify, pollMs }: { notify: Notify; pollMs: number }) {
  const [data, setData] = useState<QueueReports | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [hours, setHours] = useState(2);
  const [now, setNow] = useState(Date.now());

  const load = useCallback(async () => {
    try {
      setData(await api.queueReports(hours));
      setError(null);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not load queue reports.");
    }
    setNow(Date.now());
  }, [hours]);

  useEffect(() => {
    load();
    const timer = setInterval(load, Math.max(3000, pollMs * 2));
    return () => clearInterval(timer);
  }, [load, pollMs]);

  const surging = data?.brands.filter((b) => b.level === "surge") ?? [];

  return (
    <section className="flex flex-col gap-4">
      <div className="surface p-5 flex items-center justify-between gap-4 flex-wrap">
        <div>
          <h2 className="label">Queue reports from phones</h2>
          <p className="text-muted text-sm mt-1">
            Two-tap reports from the app's Queue Report screen, for every NIBIRU stand. Estimates use the last 45 minutes, newer reports weigh more.
          </p>
        </div>
        <div className="flex items-center gap-3 text-sm">
          <span className="label">{data ? `${data.reports_last_hour} in the last hour` : "…"}</span>
          {data && (
            <span className="label" title="Where reports are kept">
              {data.storage === "db" ? "Saved in Supabase" : "In memory · apply migration 0008"}
            </span>
          )}
          <select className="input" value={hours} onChange={(e) => setHours(Number(e.target.value))} aria-label="Time range">
            <option value={1}>Last hour</option>
            <option value={2}>Last 2 hours</option>
            <option value={6}>Last 6 hours</option>
            <option value={24}>Last 24 hours</option>
          </select>
          <button type="button" className="btn-pink" onClick={() => { load(); notify("ok", "Queue reports refreshed."); }}>Refresh</button>
        </div>
      </div>

      {error && <div className="surface p-4 text-sm" role="alert">{error}</div>}

      {surging.length > 0 && (
        <div className="em-banner" role="status">
          {surging.length} stand{surging.length > 1 ? "s" : ""} over 15 min: {surging.map((b) => `${b.name} (${b.minutes} min)`).join(" · ")}
        </div>
      )}

      <div className="grid grid-cols-[minmax(0,1fr)_26rem] gap-5 items-start">
        <div className="surface p-4 flex flex-col gap-2">
          <h3 className="label">Current estimate per stand</h3>
          {!data && !error && <p className="text-muted">Loading…</p>}
          {data && data.brands.length === 0 && <p className="text-muted">No reports in the last 45 minutes.</p>}
          {data?.brands.map((b) => (
            <div key={b.brand_id} className="flex items-center gap-3 py-2 border-b border-[var(--hairline,#ffffff1a)] last:border-0">
              <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ background: LEVEL_TINT[b.level] }} />
              <span className="flex-1 font-semibold truncate">{b.name || b.brand_id}</span>
              <span className="text-muted text-sm">{b.count} report{b.count > 1 ? "s" : ""} · {ago(b.last_at, now)}</span>
              <span className="font-bold tabular-nums w-16 text-right" style={{ color: LEVEL_TINT[b.level] }}>{b.minutes} min</span>
            </div>
          ))}
        </div>

        <div className="surface p-4 flex flex-col gap-2 max-h-[70vh] overflow-y-auto">
          <h3 className="label">Latest reports</h3>
          {data && data.reports.length === 0 && <p className="text-muted">Nothing yet.</p>}
          {data?.reports.map((r) => (
            <div key={`${r.kind}-${r.id}`} className="py-2 border-b border-[var(--hairline,#ffffff1a)] last:border-0 text-sm">
              <div className="flex justify-between gap-2">
                <span className="font-semibold truncate">{r.name || r.brand_id}</span>
                <span className="tabular-nums font-bold">{r.bucket} min</span>
              </div>
              <div className="text-muted flex justify-between gap-2">
                <span>{r.kind === "vendor" ? "Demo stand" : "NIBIRU stand"} · reporter {r.reporter}{r.note ? ` · “${r.note}”` : ""}</span>
                <span className="shrink-0">{ago(r.created_at, now)}</span>
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
