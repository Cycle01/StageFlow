import { useState } from "react";
import { festivalTime } from "../format";
import type { FestivalClock } from "../types";

const DEMO_PIN = "2027-07-09T22:20:00Z";

// Converts a festival-local (Europe/Bucharest, UTC+3 in July) datetime-local value to UTC ISO.
function localToUtc(value: string): string {
  return new Date(`${value}:00+03:00`).toISOString().replace(".000Z", "Z");
}

export function ClockControl({
  clock,
  busy,
  onSet,
}: {
  clock: FestivalClock | undefined;
  busy: boolean;
  onSet: (mode: "live" | "pinned", pinned: string | null) => void;
}) {
  const [custom, setCustom] = useState("2027-07-10T01:20");
  return (
    <section className="bg-surface border border-hairline rounded-xl p-5 flex flex-col gap-4">
      <div className="flex items-baseline justify-between">
        <h2 className="display text-xl">Festival clock</h2>
        <span className={`text-xs font-semibold uppercase tracking-wider px-2 py-1 rounded-lg border ${clock?.mode === "live" ? "tint-cyan" : "tint-amber"}`}>
          {clock?.mode ?? "…"}
        </span>
      </div>
      <div className="num text-4xl font-extrabold">{clock ? festivalTime(clock.festival_now) : "--:--:--"}</div>
      <div className="grid grid-cols-2 gap-3">
        <button
          type="button"
          disabled={busy}
          onClick={() => onSet("pinned", DEMO_PIN)}
          className="h-12 rounded-full bg-accent text-on-accent display text-lg"
        >
          Pin 01:20 Sat
        </button>
        <button type="button" disabled={busy} onClick={() => onSet("live", null)} className="h-12 rounded-full border border-hairline display text-lg hover:bg-raised">
          Live time
        </button>
      </div>
      <div className="flex gap-3">
        <input
          type="datetime-local"
          value={custom}
          onChange={(e) => setCustom(e.target.value)}
          className="num flex-1 h-12 px-3 rounded-xl bg-raised border border-hairline text-text"
          aria-label="Custom festival time (Bucharest)"
        />
        <button
          type="button"
          disabled={busy || !custom}
          onClick={() => onSet("pinned", localToUtc(custom))}
          className="h-12 px-4 rounded-full border border-hairline display text-lg hover:bg-raised"
        >
          Pin
        </button>
      </div>
    </section>
  );
}
