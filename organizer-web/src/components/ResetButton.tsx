import { useState } from "react";

export function ResetButton({ busy, onReset }: { busy: boolean; onReset: () => void }) {
  const [armed, setArmed] = useState(false);
  return (
    <button
      type="button"
      disabled={busy}
      onClick={() => {
        if (armed) {
          setArmed(false);
          onReset();
        } else {
          setArmed(true);
          setTimeout(() => setArmed(false), 3000);
        }
      }}
      className={`h-12 px-5 rounded-full border display text-lg ${armed ? "tint-crimson" : "border-hairline hover:bg-raised"}`}
    >
      {armed ? "Tap again to reset" : "Reset demo state"}
    </button>
  );
}
