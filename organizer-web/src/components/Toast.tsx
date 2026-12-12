import { useEffect, useState } from "react";
import { AlertIcon, CheckIcon } from "./ui";

export type ToastMessage = { kind: "ok" | "error"; text: string; id: number };

/** Springs up from the bottom; keeps the last message on screen while it slides away. */
export function Toast({ toast }: { toast: ToastMessage | null }) {
  const [last, setLast] = useState(toast);
  useEffect(() => {
    if (toast) setLast(toast);
  }, [toast]);
  const shown = toast ?? last;
  return (
    <div role="status" className={`toast${toast ? " show" : ""}${shown?.kind === "error" ? " err" : ""}`}>
      {shown && (
        <>
          <span className="tico">{shown.kind === "error" ? <AlertIcon /> : <CheckIcon />}</span>
          <span>{shown.text}</span>
          {toast && <span key={toast.id} className="bar" />}
        </>
      )}
    </div>
  );
}
