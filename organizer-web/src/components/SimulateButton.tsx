import type { SimulateResult, VendorInfo } from "../types";

export function SimulateButton({
  busy,
  result,
  vendors,
  onSimulate,
}: {
  busy: boolean;
  result: SimulateResult | null;
  vendors: Map<string, VendorInfo>;
  onSimulate: () => void;
}) {
  return (
    <section className="bg-surface border border-hairline rounded-xl p-5 flex flex-col gap-3">
      <h2 className="display text-xl">Load balancing</h2>
      <button type="button" disabled={busy} onClick={onSimulate} className="h-12 rounded-full border border-hairline display text-lg hover:bg-raised">
        Simulate 40 groups asking
      </button>
      {result && (
        <div className="flex flex-col gap-2">
          <div className="text-sm text-muted">
            <span className="num text-text">{result.groups}</span> groups · <span className="num text-text">{result.people}</span> people · worst queue{" "}
            <span className="num text-text">{result.max_queue_minutes_projected ?? "?"}m</span>
          </div>
          {result.distribution.map((row) => (
            <div key={row.vendor_id} className="flex justify-between text-sm">
              <span className="truncate">{vendors.get(row.vendor_id)?.name ?? row.vendor_id}</span>
              <span className="num text-muted">
                {row.groups} grp · {row.people} ppl · {row.queue_minutes_projected ?? "?"}m
              </span>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
