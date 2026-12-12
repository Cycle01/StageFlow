export function SurgeToggle({ active, busy, vendorName, onToggle }: { active: boolean; busy: boolean; vendorName: string; onToggle: () => void }) {
  return (
    <button type="button" role="switch" aria-checked={active} onClick={onToggle} disabled={busy} className="sw">
      <span className="track" aria-hidden="true">
        <span className="knob" />
      </span>
      {active ? "Surging" : "Surge"}
      <span className="sr-only"> {vendorName}</span>
    </button>
  );
}
