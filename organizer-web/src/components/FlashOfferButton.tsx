import { countdown } from "../format";
import type { ActiveOffer } from "../types";
import { BoltIcon, Roll } from "./ui";

const RING = 2 * Math.PI * 9;

/** Share of the offer still left, 0..1 (drives the ring and the row's drain line). */
export function offerRemaining(offer: ActiveOffer, nowMs: number): number {
  const end = new Date(offer.ends_at).getTime();
  const total = Math.max(1, end - new Date(offer.starts_at).getTime());
  return Math.min(1, Math.max(0, (end - nowMs) / total));
}

export function FlashOfferButton({
  offer,
  busy,
  nowMs,
  vendorName,
  percent = 20,
  onToggle,
}: {
  offer: ActiveOffer | undefined;
  busy: boolean;
  nowMs: number;
  vendorName: string;
  percent?: number;
  onToggle: () => void;
}) {
  return (
    <button type="button" onClick={onToggle} disabled={busy} aria-pressed={Boolean(offer)} className="flash">
      {offer ? (
        <span className="on">
          <svg className="cd" viewBox="0 0 22 22" aria-hidden="true">
            <circle className="bg" cx="11" cy="11" r="9" />
            <circle className="fg" cx="11" cy="11" r="9" strokeDasharray={RING} strokeDashoffset={RING * (1 - offerRemaining(offer, nowMs))} />
          </svg>
          <span className="num">
            −{offer.discount_percent}% · <Roll value={countdown(new Date(offer.ends_at).getTime() - nowMs)} />
          </span>
        </span>
      ) : (
        <>
          <BoltIcon className="bolt" />
          Flash −{percent}%
        </>
      )}
      <span className="sr-only"> at {vendorName}</span>
    </button>
  );
}
