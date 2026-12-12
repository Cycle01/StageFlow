// Asks for the organizer key once per browser when the build does not carry one (hosted panel).
import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import { ApiError, KEY_INVALID_EVENT, api, forgetOrganizerKey, organizerKey, saveOrganizerKey } from "../api";

export function KeyGate({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(() => organizerKey() !== "");
  const [value, setValue] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [checking, setChecking] = useState(false);

  useEffect(() => {
    const onInvalid = () => {
      setReady(false);
      setError("That organizer key was rejected. Enter it again.");
    };
    window.addEventListener(KEY_INVALID_EVENT, onInvalid);
    return () => window.removeEventListener(KEY_INVALID_EVENT, onInvalid);
  }, []);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!value.trim()) return;
    setChecking(true);
    setError(null);
    saveOrganizerKey(value);
    try {
      await api.staff();
      setReady(true);
    } catch (err) {
      forgetOrganizerKey();
      setError(err instanceof ApiError && err.status === 401 ? "Wrong organizer key." : "Backend unreachable. Try again.");
    } finally {
      setChecking(false);
    }
  }

  if (ready) return <>{children}</>;
  return (
    <main className="key-gate">
      <form className="card key-card" onSubmit={submit}>
        <h1 className="wordmark m-0">
          STAGE<span className="text-accent">FLOW</span>
        </h1>
        <p className="key-hint">Organizer panel. Enter the organizer key; this browser remembers it.</p>
        <div className="field">
          <label htmlFor="organizer-key">Organizer key</label>
          <input
            id="organizer-key"
            className="input"
            type="password"
            autoComplete="current-password"
            value={value}
            onChange={(e) => setValue(e.target.value)}
            autoFocus
          />
        </div>
        {error && <p className="key-error">{error}</p>}
        <button className="btn-pink" type="submit" disabled={checking || !value.trim()}>
          {checking ? "Checking…" : "Open panel"}
        </button>
      </form>
    </main>
  );
}
