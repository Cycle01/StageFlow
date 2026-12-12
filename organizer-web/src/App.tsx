import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ApiError, POLL_MS, api, apiUrl } from "./api";
import { BroadcastForm } from "./components/BroadcastForm";
import { ClockControl } from "./components/ClockControl";
import { ResetButton } from "./components/ResetButton";
import { SimulateButton } from "./components/SimulateButton";
import { VendorRow } from "./components/VendorRow";
import { clockTime } from "./format";
import type { LiveState, SimulateResult, VendorInfo } from "./types";

type Toast = { kind: "ok" | "error"; text: string } | null;

export default function App() {
  const [live, setLive] = useState<LiveState | null>(null);
  const [vendors, setVendors] = useState<Map<string, VendorInfo>>(new Map());
  const [online, setOnline] = useState(true);
  const [busy, setBusy] = useState<string | null>(null);
  const [toast, setToast] = useState<Toast>(null);
  const [simulation, setSimulation] = useState<SimulateResult | null>(null);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const lastVersion = useRef<number | null>(null);
  const toastTimer = useRef<number | undefined>(undefined);

  const notify = useCallback((next: Toast) => {
    setToast(next);
    window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast(null), 3500);
  }, []);

  const refresh = useCallback(async () => {
    try {
      const state = await api.liveState();
      setOnline(true);
      // The pinned festival clock ticks, so the header always updates; vendor rows are keyed
      // and React skips unchanged ones. state_version is compared for inequality only (§5.3).
      lastVersion.current = state.state_version;
      setLive(state);
    } catch {
      setOnline(false);
    }
  }, []);

  useEffect(() => {
    refresh();
    const poll = window.setInterval(refresh, POLL_MS);
    const tick = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => {
      window.clearInterval(poll);
      window.clearInterval(tick);
    };
  }, [refresh]);

  useEffect(() => {
    api
      .vendors()
      .then((list) => setVendors(new Map(list.map((v) => [v.id, v]))))
      .catch(() => undefined);
  }, []);

  // Every action: run, toast, then refetch /live-state immediately.
  const run = useCallback(
    async (key: string, action: () => Promise<unknown>, success: string): Promise<boolean> => {
      setBusy(key);
      try {
        await action();
        notify({ kind: "ok", text: success });
        return true;
      } catch (err) {
        notify({ kind: "error", text: err instanceof ApiError ? err.message : "Action failed." });
        return false;
      } finally {
        setBusy(null);
        refresh();
      }
    },
    [notify, refresh],
  );

  const offersByVendor = useMemo(() => new Map((live?.offers ?? []).map((o) => [o.vendor_id, o])), [live]);
  const name = (id: string) => vendors.get(id)?.name ?? id;
  const surging = live?.vendors.filter((v) => v.source === "organizer_override").length ?? 0;
  const routedTotal = live?.vendors.reduce((sum, v) => sum + v.routed_people_10min, 0) ?? 0;

  return (
    <div className="min-h-screen px-8 py-3 flex flex-col gap-4">
      <header className="flex items-center justify-between gap-6">
        <div className="flex items-baseline gap-4">
          <h1 className="display text-5xl font-extrabold tracking-wide">
            STAGE<span className="text-accent">FLOW</span>
          </h1>
          <span className="display text-2xl text-muted">Organizer</span>
          <span className="text-xs font-semibold uppercase tracking-wider px-2 py-1 rounded-lg border tint-amber">Demo data</span>
        </div>
        <div className="flex items-center gap-3">
          <span className={`display text-2xl px-4 py-1 rounded-full border ${surging ? "tint-crimson" : "tint-muted"}`}>
            <span className="num font-bold">{surging}</span> surging
          </span>
          <span className={`display text-2xl px-4 py-1 rounded-full border ${live?.offers.length ? "tint-amber" : "tint-muted"}`}>
            <span className="num font-bold">{live?.offers.length ?? 0}</span> {live?.offers.length === 1 ? "offer" : "offers"} live
          </span>
          <span className="display text-2xl px-4 py-1 rounded-full border tint-muted">
            <span className="num font-bold text-text">{routedTotal}</span> AI-routed
          </span>
        </div>
        <div className="flex items-center gap-5">
          <div className="flex items-center gap-2 text-sm">
            <span className={`inline-block w-3 h-3 rounded-full ${online ? "bg-accent live-dot" : "bg-crimson"}`} />
            <span className={online ? "text-text" : "text-crimson"}>{online ? "Live" : `Offline · ${apiUrl}`}</span>
            {live && <span className="num text-muted">v{live.state_version}</span>}
          </div>
          <ResetButton busy={busy !== null} onReset={() => run("reset", api.reset, "Demo state restored.")} />
        </div>
      </header>

      <div className="grid grid-cols-[minmax(0,1fr)_24rem] gap-6 items-start">
        <main className="flex flex-col gap-1.5">
          <div className="grid grid-cols-[minmax(0,2.2fr)_auto_minmax(0,2fr)_auto_auto] gap-5 pl-6 pr-5 text-sm font-semibold uppercase tracking-wider text-muted">
            <span>Stand</span>
            <span className="w-24 text-center">Queue</span>
            <span>AI-routed people · 10 min</span>
            <span className="min-w-28" />
            <span className="min-w-36" />
          </div>
          {!live && <div className="bg-surface border border-hairline rounded-xl p-8 text-muted">{online ? "Loading live state…" : "Waiting for the backend…"}</div>}
          {live?.vendors.map((v) => (
            <VendorRow
              key={v.vendor_id}
              live={v}
              info={vendors.get(v.vendor_id)}
              offer={offersByVendor.get(v.vendor_id)}
              busy={busy === v.vendor_id}
              nowMs={nowMs}
              onSurge={() => {
                const active = v.source !== "organizer_override";
                run(v.vendor_id, () => api.surge(v.vendor_id, active, active ? 25 : null), active ? `${name(v.vendor_id)} surged to 25 min.` : `${name(v.vendor_id)} surge cleared.`);
              }}
              onOffer={() => {
                const active = !offersByVendor.has(v.vendor_id);
                run(v.vendor_id, () => api.flashOffer(v.vendor_id, active, active ? 20 : null, active ? 30 : null), active ? `-20% live at ${name(v.vendor_id)}.` : `Offer at ${name(v.vendor_id)} ended.`);
              }}
            />
          ))}
        </main>

        <aside className="flex flex-col gap-4 sticky top-4 max-h-[calc(100vh-6rem)] overflow-y-auto">
          <ClockControl
            clock={live?.clock}
            busy={busy !== null}
            onSet={(mode, pinned) => run("clock", () => api.clock(mode, pinned), mode === "live" ? "Clock is live." : "Clock pinned.")}
          />
          <BroadcastForm busy={busy !== null} onSend={(kind, title, body) => run("broadcast", () => api.broadcast(kind, title, body), "Broadcast sent.")} />
          <SimulateButton
            busy={busy !== null}
            result={simulation}
            vendors={vendors}
            onSimulate={() => run("simulate", async () => setSimulation(await api.simulate(40)), "40 groups routed.")}
          />
          <section className="bg-surface border border-hairline rounded-xl p-5 flex flex-col gap-3">
            <h2 className="display text-xl">Latest news</h2>
            {(live?.news ?? []).map((n) => (
              <div key={n.id} className="flex flex-col border-t border-hairline pt-3 first:border-0 first:pt-0">
                <div className="flex justify-between gap-3">
                  <span className="font-semibold truncate">{n.title}</span>
                  <span className="num text-xs text-muted shrink-0">{clockTime(n.created_at)}</span>
                </div>
                {n.body && <span className="text-sm text-muted">{n.body}</span>}
              </div>
            ))}
          </section>
        </aside>
      </div>

      {toast && (
        <div
          role="status"
          className={`fixed bottom-6 left-1/2 -translate-x-1/2 px-6 py-3 rounded-full border text-lg font-semibold ${toast.kind === "ok" ? "tint-mint" : "tint-crimson"}`}
        >
          {toast.text}
        </div>
      )}
    </div>
  );
}
