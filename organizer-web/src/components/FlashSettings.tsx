import { BoltIcon, Segmented } from "./ui";

export interface FlashConfig {
  percent: number;
  minutes: number;
  title: string;
}

const PERCENTS = ["10", "20", "30", "50"] as const;
const MINUTES = ["15", "30", "60", "120"] as const;

/** Settings every "Flash" button in the stand list uses. Phones pick the offer up on their next poll (≤ 5 s). */
export function FlashSettings({ value, onChange }: { value: FlashConfig; onChange: (next: FlashConfig) => void }) {
  return (
    <section className="surface card">
      <h2 className="flex items-center gap-2">
        <BoltIcon className="w-4 h-4 text-amber" /> Flash sale
      </h2>
      <div className="field">
        <label>Discount</label>
        <Segmented
          label="Discount"
          value={String(value.percent) as (typeof PERCENTS)[number]}
          onChange={(v) => onChange({ ...value, percent: Number(v) })}
          options={PERCENTS.map((p) => ({ value: p, label: `−${p}%` }))}
        />
      </div>
      <div className="field">
        <label>Duration</label>
        <Segmented
          label="Duration"
          value={String(value.minutes) as (typeof MINUTES)[number]}
          onChange={(v) => onChange({ ...value, minutes: Number(v) })}
          options={MINUTES.map((m) => ({ value: m, label: Number(m) >= 60 ? `${Number(m) / 60} h` : `${m} min` }))}
        />
      </div>
      <div className="field">
        <label htmlFor="flash-title">Custom title (optional)</label>
        <input
          id="flash-title"
          className="input"
          maxLength={80}
          placeholder={`−${value.percent}% at <stand>`}
          value={value.title}
          onChange={(e) => onChange({ ...value, title: e.target.value })}
        />
      </div>
      <p className="m-0 text-xs text-muted">Press ⚡ on a stand to start. Phones show it within 5 s, with a banner and a news item.</p>
    </section>
  );
}
