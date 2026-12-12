import type { LoadLevel } from "../types";
import { Meter, Roll } from "./ui";

// AI-routed load (MAP.md §2.5): routed people in the last 10 min vs the stand's throughput.
export function LoadBar({
  routed,
  throughput,
  level,
  projected,
}: {
  routed: number;
  throughput: number | null;
  level: LoadLevel;
  projected: number | null;
}) {
  const pct = throughput ? Math.min(100, Math.round((routed / throughput) * 100)) : 0;
  return (
    <div className="load">
      <Meter ticks={22} pct={pct} high={level === "high"} />
      <span className="lnum num">
        <b>
          <Roll value={routed} />
        </b>
        {throughput ? ` / ${throughput}` : ""}
        {projected !== null && <em>→ {projected}m projected</em>}
      </span>
    </div>
  );
}
