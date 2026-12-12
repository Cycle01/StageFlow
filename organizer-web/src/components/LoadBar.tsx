import { loadColor } from "../format";
import type { LoadLevel } from "../types";

// AI-routed load (MAP.md §2.5): routed people in the last 10 min vs the stand's throughput.
export function LoadBar({ routed, throughput, level }: { routed: number; throughput: number | null; level: LoadLevel }) {
  const pct = throughput ? Math.min(100, Math.round((routed / throughput) * 100)) : 0;
  return (
    <div className="flex items-center gap-3 min-w-0">
      <div className="h-3 flex-1 rounded-full bg-raised border border-hairline overflow-hidden">
        <div className="h-full rounded-full transition-all duration-500" style={{ width: `${pct}%`, background: loadColor[level] }} />
      </div>
      <span className="num text-sm text-muted w-24 text-right">
        {routed}
        {throughput ? ` / ${throughput}` : ""}
      </span>
    </div>
  );
}
