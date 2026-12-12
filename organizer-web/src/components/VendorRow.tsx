import { prettyVendorId, queueTint } from "../format";
import type { ActiveOffer, LiveVendor, VendorInfo } from "../types";
import { FlashOfferButton } from "./FlashOfferButton";
import { LoadBar } from "./LoadBar";
import { SurgeToggle } from "./SurgeToggle";

const SOURCE_LABEL: Record<LiveVendor["source"], string> = {
  organizer_override: "organizer",
  crowd: "crowd",
  baseline: "baseline",
  unknown: "no data",
};

export function VendorRow({
  live,
  info,
  offer,
  busy,
  nowMs,
  onSurge,
  onOffer,
}: {
  live: LiveVendor;
  info: VendorInfo | undefined;
  offer: ActiveOffer | undefined;
  busy: boolean;
  nowMs: number;
  onSurge: () => void;
  onOffer: () => void;
}) {
  const surging = live.source === "organizer_override";
  const projectedDiffers = live.queue_minutes_projected !== null && live.queue_minutes_projected !== live.estimated_minutes;
  return (
    <div
      className={`grid grid-cols-[minmax(0,2.2fr)_auto_minmax(0,2fr)_auto_auto] items-center gap-5 px-5 py-4 bg-surface border rounded-xl ${
        surging ? "border-[#FF3B3066]" : "border-hairline"
      }`}
    >
      <div className="min-w-0">
        <div className="display text-2xl leading-7 truncate">{info?.name ?? prettyVendorId(live.vendor_id)}</div>
        <div className="text-sm text-muted truncate">
          {info ? `${info.category === "drinks" ? "Drinks" : "Food"} · ` : ""}
          {SOURCE_LABEL[live.source]}
          {live.source === "crowd" && (
            <>
              {" "}
              · <span className="num">{live.sample_size}</span> reports · {live.confidence}
            </>
          )}
        </div>
      </div>

      <div className="flex flex-col items-center gap-1 w-24">
        <span className={`num text-2xl font-bold px-4 py-1 rounded-full border ${queueTint[live.level]}`}>
          {live.estimated_minutes === null ? "?" : `${live.estimated_minutes}m`}
        </span>
        {projectedDiffers && (
          <span className="num text-xs text-muted">→ {live.queue_minutes_projected}m projected</span>
        )}
      </div>

      <LoadBar routed={live.routed_people_10min} throughput={info?.throughput_people_per_10min ?? null} level={live.load_level} />

      <SurgeToggle active={surging} busy={busy} onToggle={onSurge} />
      <FlashOfferButton offer={offer} busy={busy} nowMs={nowMs} onToggle={onOffer} />
    </div>
  );
}
