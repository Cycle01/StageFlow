import { useState } from "react";
import { ResetIcon } from "./ui";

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
      className={`ghost${armed ? " armed" : ""}`}
    >
      <ResetIcon />
      {armed ? "Tap again to reset" : "Reset demo"}
    </button>
  );
}
