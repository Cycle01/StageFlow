import { useState } from "react";
import { festivalClock } from "../format";
import type { ClockMode, FestivalClock } from "../types";
import { Roll, Segmented } from "./ui";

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
  onSet: (mode: ClockMode, pinned: string | null) => void;
}) {
  const [custom, setCustom] = useState("2027-07-10T01:20");
  const now = clock ? festivalClock(clock.festival_now) : null;
  return (
    <section className="surface card">
      <h2>
        Festival clock <span className={`chip${clock?.mode === "live" ? " cyan" : ""}`}>{clock?.mode ?? "…"}</span>
      </h2>
      <div className="flex items-baseline gap-3">
        <span className="clock num">{now ? <Roll value={now.time} /> : "--:--:--"}</span>
        {now && <span className="label">{now.day}</span>}
      </div>
      <Segmented<ClockMode>
        label="Clock mode"
        value={clock?.mode}
        disabled={busy}
        options={[
          { value: "pinned", label: "Pin 01:20 Sat" },
          { value: "live", label: "Live time" },
        ]}
        onChange={(mode) => onSet(mode, mode === "pinned" ? DEMO_PIN : null)}
      />
      <div className="flex gap-2">
        <input
          type="datetime-local"
          value={custom}
          onChange={(e) => setCustom(e.target.value)}
          className="input num flex-1 min-w-0"
          aria-label="Custom festival time (Bucharest)"
        />
        <button type="button" disabled={busy || !custom} onClick={() => onSet("pinned", localToUtc(custom))} className="btn-outline">
          Pin
        </button>
      </div>
    </section>
  );
}
