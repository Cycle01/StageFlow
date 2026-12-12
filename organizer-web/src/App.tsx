import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { ApiError, POLL_MS, api, apiUrl } from "./api";
import { BroadcastForm } from "./components/BroadcastForm";
import { ClockControl } from "./components/ClockControl";
import { EmergencyPanel } from "./components/EmergencyPanel";
import { FlashSettings, type FlashConfig } from "./components/FlashSettings";
import { NewsList, NewsTicker } from "./components/News";
import { ResetButton } from "./components/ResetButton";
import { SimulateButton } from "./components/SimulateButton";
import { QueuePanel } from "./components/QueuePanel";
import { SocialPanel } from "./components/SocialPanel";
import { StaffPanel } from "./components/StaffPanel";
import { Toast, type ToastMessage } from "./components/Toast";
import { MoonIcon, Roll, SunIcon, WarningIcon } from "./components/ui";
import { VendorRow } from "./components/VendorRow";
import type { LiveState, SimulateResult, VendorInfo } from "./types";

type Theme = "night" | "day";
type View = "live" | "queues" | "social" | "staff";
const THEME_COLOR: Record<Theme, string> = { night: "#12040F", day: "#FFF3F9" };

function useTheme(): [Theme, (next: Theme, from?: HTMLElement | null) => void] {
  const [theme, setTheme] = useState<Theme>(() => (localStorage.getItem("sf-theme") === "day" ? "day" : "night"));
  useLayoutEffect(() => {
    document.documentElement.dataset.theme = theme;
    document.querySelector('meta[name="theme-color"]')?.setAttribute("content", THEME_COLOR[theme]);
    localStorage.setItem("sf-theme", theme);
  }, [theme]);
  // Night and Daylight swap in a circle that grows out of the toggle button.
  const change = useCallback((next: Theme, from?: HTMLElement | null) => {
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (!document.startViewTransition || reduced || !from) {
      setTheme(next);
      return;
    }
    const r = from.getBoundingClientRect();
    const x = r.left + r.width / 2;
    const y = r.top + r.height / 2;
    const radius = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y));
    document.startViewTransition(() => flushSync(() => setTheme(next))).ready.then(() =>
      document.documentElement.animate(
        { clipPath: [`circle(0px at ${x}px ${y}px)`, `circle(${radius}px at ${x}px ${y}px)`] },
        { duration: 650, easing: "cubic-bezier(.65,0,.35,1)", pseudoElement: "::view-transition-new(root)" },
      ),
    );
  }, []);
  return [theme, change];
}

function Logo() {
  return (
    <svg className="w-[3.4rem] h-[3.4rem] shrink-0" viewBox="0 0 48 48" aria-hidden="true">
      <defs>
        <radialGradient id="sf-planet" cx="35%" cy="30%" r="75%">
          <stop offset="0" stopColor="#FFD3EA" />
          <stop offset=".5" stopColor="#FF3EA5" />
          <stop offset="1" stopColor="#6E1A68" />
        </radialGradient>
      </defs>
      <ellipse cx="24" cy="24" rx="21" ry="6.5" fill="none" stroke="var(--sf-accent-3)" strokeWidth="1.6" transform="rotate(-20 24 24)" opacity=".55" />
      <circle cx="24" cy="24" r="11.5" fill="url(#sf-planet)" />
      <path d="M3 24 A21 6.5 0 0 0 45 24" fill="none" stroke="var(--sf-accent-3)" strokeWidth="1.8" transform="rotate(-20 24 24)" />
      <g className="logo-moon">
        <circle cx="24" cy="2.8" r="2.6" fill="var(--sf-mint)" />
      </g>
    </svg>
  );
}

export default function App() {
  const [live, setLive] = useState<LiveState | null>(null);
  const [vendors, setVendors] = useState<Map<string, VendorInfo>>(new Map());
  const [online, setOnline] = useState(true);
  const [busy, setBusy] = useState<string | null>(null);
  const [toast, setToast] = useState<ToastMessage | null>(null);
  const [simulation, setSimulation] = useState<SimulateResult | null>(null);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [theme, setTheme] = useTheme();
  const [view, setView] = useState<View>("live");
  const [flash, setFlash] = useState<FlashConfig>({ percent: 20, minutes: 30, title: "" });
  const themeBtn = useRef<HTMLButtonElement>(null);
  const lastVersion = useRef<number | null>(null);
  const toastTimer = useRef<number | undefined>(undefined);
  const toastSeq = useRef(0);

  const notify = useCallback((next: Omit<ToastMessage, "id">) => {
    setToast({ ...next, id: ++toastSeq.current });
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

  const emergencyActive = Boolean(live?.emergency?.active);
  const panelNotify = useCallback((kind: "ok" | "error", text: string) => notify({ kind, text }), [notify]);

  const offersByVendor = useMemo(() => new Map((live?.offers ?? []).map((o) => [o.vendor_id, o])), [live]);
  const name = (id: string) => vendors.get(id)?.name ?? id;
  const surging = live?.vendors.filter((v) => v.source === "organizer_override").length ?? 0;
  const offerCount = live?.offers.length ?? 0;
  const routedTotal = live?.vendors.reduce((sum, v) => sum + v.routed_people_10min, 0) ?? 0;

  return (
    <>
      <div className="sky" aria-hidden="true">
        <div className="stars" />
        <div className="blob a" />
        <div className="blob b" />
      </div>

      <div className="relative z-[1] min-h-screen px-8 py-3 flex flex-col gap-3">
        <header className="surface flex items-center justify-between gap-5 flex-wrap px-5 py-3">
          <div className="flex items-center gap-4">
            <Logo />
            <div>
              <h1 className="wordmark m-0">
                STAGE<span className="text-accent">FLOW</span>
              </h1>
              <div className="flex items-center gap-2 mt-1.5 text-sm text-muted font-medium">
                Organizer <span className="chip">Nibiru · Costinești</span>
                <span className="chip amber">Demo data</span>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <span className={`stat${surging ? " hot" : ""}`}>
              <b className="num">
                <Roll value={surging} />
              </b>
              <span className="l">surging</span>
            </span>
            <span className={`stat${offerCount ? " pinkish" : ""}`}>
              <b className="num">
                <Roll value={offerCount} />
              </b>
              <span className="l">{offerCount === 1 ? "offer" : "offers"} live</span>
            </span>
            <span className="stat">
              <b className="num">
                <Roll value={routedTotal} />
              </b>
              <span className="l">AI-routed</span>
            </span>
          </div>

          <div className="flex items-center gap-4">
            <div className="flex items-center gap-2 text-sm font-semibold">
              <span className={`ping${online ? "" : " off"}`} aria-hidden="true" />
              <span className={online ? "text-text" : "text-crimson"}>{online ? "Live" : `Offline · ${apiUrl}`}</span>
              {live && <span className="num text-muted">v{live.state_version}</span>}
            </div>
            <button
              ref={themeBtn}
              type="button"
              className="icon-btn"
              aria-label={theme === "night" ? "Switch to daylight theme" : "Switch to night theme"}
              onClick={() => setTheme(theme === "night" ? "day" : "night", themeBtn.current)}
            >
              {theme === "night" ? <SunIcon /> : <MoonIcon />}
            </button>
            <ResetButton busy={busy !== null} onReset={() => run("reset", api.reset, "Demo state restored.")} />
          </div>
        </header>

        {emergencyActive && (
          <div className="em-banner" role="alert">
            <WarningIcon /> EMERGENCY BROADCAST LIVE · every phone shows the emergency map · {live?.emergency?.title}
          </div>
        )}

        <div className="flex items-center justify-between gap-4 flex-wrap">
          <nav className="tabs" aria-label="Panel sections">
            <button type="button" aria-pressed={view === "live"} onClick={() => setView("live")}>
              Live ops
            </button>
            <button type="button" aria-pressed={view === "queues"} onClick={() => setView("queues")}>
              Queue reports
            </button>
            <button type="button" aria-pressed={view === "social"} onClick={() => setView("social")}>
              Social feed
            </button>
            <button type="button" aria-pressed={view === "staff"} onClick={() => setView("staff")}>
              Emergency staff{emergencyActive && <span className="dot" />}
            </button>
          </nav>
        </div>

        <NewsTicker news={live?.news ?? []} />

        {view === "queues" && <QueuePanel notify={panelNotify} pollMs={POLL_MS} />}
        {view === "social" && <SocialPanel notify={panelNotify} />}
        {view === "staff" && <StaffPanel notify={panelNotify} />}

        <div className={`grid grid-cols-[minmax(0,1fr)_25rem] gap-5 items-start${view === "live" ? "" : " hidden"}`}>
          <main className="flex flex-col gap-2">
            <div className="vgrid label pl-[1.4rem] pr-[1.1rem]">
              <span>Stand</span>
              <span>Queue</span>
              <span>AI-routed people · 10 min</span>
              <span />
              <span />
            </div>
            {!live && <div className="surface p-8 text-muted">{online ? "Loading live state…" : "Waiting for the backend…"}</div>}
            {live?.vendors.map((v, i) => (
              <VendorRow
                key={v.vendor_id}
                index={i}
                live={v}
                info={vendors.get(v.vendor_id)}
                offer={offersByVendor.get(v.vendor_id)}
                busy={busy === v.vendor_id}
                nowMs={nowMs}
                onSurge={() => {
                  const active = v.source !== "organizer_override";
                  run(v.vendor_id, () => api.surge(v.vendor_id, active, active ? 25 : null), active ? `${name(v.vendor_id)} surged to 25 min.` : `${name(v.vendor_id)} surge cleared.`);
                }}
                flashPercent={flash.percent}
                onOffer={() => {
                  const active = !offersByVendor.has(v.vendor_id);
                  run(
                    v.vendor_id,
                    () => api.flashOffer(v.vendor_id, active, active ? flash.percent : null, active ? flash.minutes : null, active ? flash.title : null),
                    active ? `−${flash.percent}% live at ${name(v.vendor_id)} for ${flash.minutes} min.` : `Offer at ${name(v.vendor_id)} ended.`,
                  );
                }}
              />
            ))}
          </main>

          <aside className="flex flex-col gap-4 sticky top-3 max-h-[calc(100vh-11.5rem)] overflow-y-auto [scrollbar-width:thin] pr-1">
            <EmergencyPanel
              state={live?.emergency}
              busy={busy !== null}
              onSet={(active, title, body) =>
                run("emergency", () => api.emergency(active, title, body), active ? "Emergency broadcast sent to every phone." : "All clear sent.")
              }
            />
            <FlashSettings value={flash} onChange={setFlash} />
            <ClockControl
              clock={live?.clock}
              busy={busy !== null}
              onSet={(mode, pinned) => run("clock", () => api.clock(mode, pinned), mode === "live" ? "Clock is live." : "Clock pinned.")}
            />
            <BroadcastForm
              busy={busy !== null}
              sending={busy === "broadcast"}
              onSend={(kind, title, body) => run("broadcast", () => api.broadcast(kind, title, body), "Broadcast sent.")}
            />
            <SimulateButton
              busy={busy !== null}
              running={busy === "simulate"}
              result={simulation}
              vendors={vendors}
              onSimulate={() => run("simulate", async () => setSimulation(await api.simulate(40)), "40 groups routed.")}
            />
            <NewsList news={live?.news ?? []} />
          </aside>
        </div>
      </div>

      <Toast toast={toast} />
    </>
  );
}
