import { minutesLeft } from "../format";
import type { ActiveOffer } from "../types";

export function FlashOfferButton({
  offer,
  busy,
  nowMs,
  onToggle,
}: {
  offer: ActiveOffer | undefined;
  busy: boolean;
  nowMs: number;
  onToggle: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onToggle}
      disabled={busy}
      aria-pressed={Boolean(offer)}
      className={`h-12 min-w-36 px-4 rounded-full border display text-lg transition-colors ${
        offer ? "tint-amber" : "border-hairline text-text hover:bg-raised"
      }`}
    >
      {offer ? (
        <span>
          ⚡ <span className="num">-{offer.discount_percent}%</span> · <span className="num">{minutesLeft(offer.ends_at, nowMs)}m</span>
        </span>
      ) : (
        "Flash -20%"
      )}
    </button>
  );
}
