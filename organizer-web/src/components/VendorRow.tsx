import { prettyVendorId, queueTint } from "../format";
import type { ActiveOffer, LiveVendor, VendorInfo } from "../types";
import { FlashOfferButton } from "./FlashOfferButton";
import { LoadBar } from "./LoadBar";
import { SurgeToggle } from "./SurgeToggle";

const SOURCE_LABEL: Record<LiveVendor["source"], string> = {
  organizer_override: "organizer surge",
  crowd: "crowd reports",
  baseline: "typical estimate",
  unknown: "no data yet",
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
  // Left bar: crimson while surged, amber while an offer is live; readable from the back of the room.
  const bar = surging ? "var(--sf-crimson)" : offer ? "var(--sf-amber)" : "transparent";
  return (
    <div
      className={`grid grid-cols-[minmax(0,2.2fr)_auto_minmax(0,2fr)_auto_auto] items-center gap-5 pl-5 pr-5 py-2 bg-surface border border-l-[6px] rounded-xl ${
        surging ? "border-[#FF3B3066]" : "border-hairline"
      }`}
      style={{ borderLeftColor: bar }}
    >
      <div className="min-w-0">
        <div className="display text-2xl leading-7 truncate">{info?.name ?? prettyVendorId(live.vendor_id)}</div>
        <div className="text-base text-muted truncate">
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

      <div className="flex justify-center w-28">
        <span className={`num text-3xl font-bold px-4 py-0.5 rounded-full border ${queueTint[live.level]}`}>
          {live.estimated_minutes === null ? "?" : `${live.estimated_minutes}m`}
        </span>
      </div>

      <LoadBar
        routed={live.routed_people_10min}
        throughput={info?.throughput_people_per_10min ?? null}
        level={live.load_level}
        projected={projectedDiffers ? live.queue_minutes_projected : null}
      />

      <SurgeToggle active={surging} busy={busy} onToggle={onSurge} />
      <FlashOfferButton offer={offer} busy={busy} nowMs={nowMs} onToggle={onOffer} />
    </div>
  );
}
