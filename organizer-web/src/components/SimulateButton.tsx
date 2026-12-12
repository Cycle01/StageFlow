import type { CSSProperties } from "react";
import type { SimulateResult, VendorInfo } from "../types";
import { Meter } from "./ui";

export function SimulateButton({
  busy,
  running,
  result,
  vendors,
  onSimulate,
}: {
  busy: boolean;
  running: boolean;
  result: SimulateResult | null;
  vendors: Map<string, VendorInfo>;
  onSimulate: () => void;
}) {
  const maxPeople = Math.max(1, ...(result?.distribution.map((r) => r.people) ?? [1]));
  return (
    <section className="surface card">
      <h2>Load balancing</h2>
      <button type="button" disabled={busy} onClick={onSimulate} className={`btn-pink${running ? " running" : ""}`}>
        <span className="fill" />
        <span className="rel">{running ? "Routing 40 groups…" : "Simulate 40 groups asking"}</span>
      </button>
      {result && (
        <div className="flex flex-col gap-2">
          <div className="text-sm text-muted">
            <b className="num text-text">{result.groups}</b> groups · <b className="num text-text">{result.people}</b> people · worst queue{" "}
            <b className="num text-text">{result.max_queue_minutes_projected ?? "?"}m</b>
          </div>
          {result.distribution.map((row, i) => (
            <div key={row.vendor_id} className="dist-row" style={{ "--i": i } as CSSProperties}>
              <span className="truncate">{vendors.get(row.vendor_id)?.name ?? row.vendor_id}</span>
              <Meter ticks={10} pct={(row.people / maxPeople) * 100} />
              <span className="num text-muted text-right">
                {row.people} ppl · {row.queue_minutes_projected ?? "?"}m
              </span>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
