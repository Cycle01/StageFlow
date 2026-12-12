export function SurgeToggle({ active, busy, onToggle }: { active: boolean; busy: boolean; onToggle: () => void }) {
  return (
    <button
      type="button"
      onClick={onToggle}
      disabled={busy}
      aria-pressed={active}
      className={`h-12 min-w-28 px-4 rounded-full border display text-lg transition-colors ${
        active ? "tint-crimson" : "border-hairline text-text hover:bg-raised"
      }`}
    >
      {active ? "Surging" : "Surge"}
    </button>
  );
}
