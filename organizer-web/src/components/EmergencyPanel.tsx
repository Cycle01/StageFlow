import { useEffect, useState } from "react";
import type { EmergencyState } from "../types";
import { WarningIcon } from "./ui";

/** Emergency broadcast: every phone polling /live-state switches its map to emergency mode (red exit routes). */
export function EmergencyPanel({
  state,
  busy,
  onSet,
}: {
  state: EmergencyState | undefined;
  busy: boolean;
  onSet: (active: boolean, title?: string, body?: string) => Promise<boolean>;
}) {
  const [armed, setArmed] = useState(false);
  const [title, setTitle] = useState("Emergency: follow the exits");
  const [body, setBody] = useState("Stay calm, follow the red route on your map to the nearest exit and listen to the stewards.");
  const active = Boolean(state?.active);

  // A second click within 4 s confirms; no browser dialog.
  useEffect(() => {
    if (!armed) return;
    const t = window.setTimeout(() => setArmed(false), 4000);
    return () => window.clearTimeout(t);
  }, [armed]);

  if (state === undefined) {
    return (
      <section className="surface card emergency">
        <h2>Emergency broadcast</h2>
        <p className="text-sm text-muted m-0">Waiting for the backend (needs migration 0007).</p>
      </section>
    );
  }

  return (
    <section className={`surface card emergency${active ? " live" : ""}`}>
      <div className="flex items-center justify-between gap-2">
        <h2>Emergency broadcast</h2>
        {active && <span className="chip crimson">Live on every phone</span>}
      </div>
      {active ? (
        <>
          <p className="m-0 font-semibold">{state.title}</p>
          <p className="m-0 text-sm text-muted">{state.body}</p>
          <button type="button" className="btn-outline" disabled={busy} onClick={() => onSet(false)}>
            All clear · end emergency
          </button>
        </>
      ) : (
        <>
          <div className="field">
            <label htmlFor="em-title">Title</label>
            <input id="em-title" className="input" maxLength={80} value={title} onChange={(e) => setTitle(e.target.value)} />
          </div>
          <div className="field">
            <label htmlFor="em-body">Message</label>
            <textarea id="em-body" className="input" rows={2} maxLength={240} value={body} onChange={(e) => setBody(e.target.value)} />
          </div>
          <button
            type="button"
            className={`btn-danger${armed ? " armed" : ""}`}
            disabled={busy || !title.trim()}
            onClick={async () => {
              if (!armed) return setArmed(true);
              setArmed(false);
              await onSet(true, title.trim(), body.trim());
            }}
          >
            <WarningIcon />
            {armed ? "Click again to send to every phone" : "Emergency broadcast"}
          </button>
        </>
      )}
    </section>
  );
}
