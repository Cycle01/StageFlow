import { useEffect, useRef, type CSSProperties } from "react";
import { levelLabel, prettyVendorId } from "../format";
import type { ActiveOffer, LiveVendor, VendorInfo } from "../types";
import { FlashOfferButton, offerRemaining } from "./FlashOfferButton";
import { LoadBar } from "./LoadBar";
import { SurgeToggle } from "./SurgeToggle";
import { Roll } from "./ui";

const SOURCE_LABEL: Record<LiveVendor["source"], string> = {
  organizer_override: "organizer surge",
  crowd: "crowd reports",
  baseline: "typical estimate",
  unknown: "no data yet",
};

export function VendorRow({
  index,
  live,
  info,
  offer,
  busy,
  nowMs,
  onSurge,
  onOffer,
  flashPercent = 20,
}: {
  index: number;
  live: LiveVendor;
  info: VendorInfo | undefined;
  offer: ActiveOffer | undefined;
  busy: boolean;
  nowMs: number;
  onSurge: () => void;
  onOffer: () => void;
  flashPercent?: number;
}) {
  const name = info?.name ?? prettyVendorId(live.vendor_id);
  const surging = live.source === "organizer_override";
  const projectedDiffers = live.queue_minutes_projected !== null && live.queue_minutes_projected !== live.estimated_minutes;

  // The queue pill gives a small spring bump whenever the estimate changes.
  const pill = useRef<HTMLSpanElement>(null);
  const prevMinutes = useRef(live.estimated_minutes);
  useEffect(() => {
    if (prevMinutes.current === live.estimated_minutes) return;
    prevMinutes.current = live.estimated_minutes;
    const el = pill.current;
    if (!el) return;
    el.classList.remove("bump");
    void el.offsetWidth;
    el.classList.add("bump");
  }, [live.estimated_minutes]);

  return (
    <div className={`vrow vgrid${surging ? " is-surge" : ""}${offer ? " has-offer" : ""}`} style={{ "--i": index } as CSSProperties}>
      <div className="min-w-0">
        <div className="vname">{name}</div>
        <div className="vmeta">
          {info && <span className="cat">{info.category === "drinks" ? "Drinks" : "Food"}</span>}
          {info ? " · " : ""}
          {SOURCE_LABEL[live.source]}
          {live.source === "crowd" && (
            <>
              {" "}
              · <span className="num">{live.sample_size}</span> reports · {live.confidence}
            </>
          )}
        </div>
      </div>

      <div className={`q ${live.level}`}>
        <span ref={pill} className="qpill">
          <b className="num">{live.estimated_minutes === null ? "?" : <Roll value={live.estimated_minutes} />}</b>
          {live.estimated_minutes !== null && <small>m</small>}
        </span>
        <span className="lv">
          <span className="sig" aria-hidden="true">
            <i />
            <i />
            <i />
          </span>
          {levelLabel[live.level]}
        </span>
      </div>

      <LoadBar
        routed={live.routed_people_10min}
        throughput={info?.throughput_people_per_10min ?? null}
        level={live.load_level}
        projected={projectedDiffers ? live.queue_minutes_projected : null}
      />

      <SurgeToggle active={surging} busy={busy} vendorName={name} onToggle={onSurge} />
      <FlashOfferButton offer={offer} busy={busy} nowMs={nowMs} vendorName={name} percent={flashPercent} onToggle={onOffer} />
      {offer && <span className="drain" style={{ width: `${offerRemaining(offer, nowMs) * 100}%` }} />}
    </div>
  );
}
