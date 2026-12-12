import { useState, type FormEvent } from "react";
import { ArrowIcon, Segmented } from "./ui";

type Kind = "announcement" | "schedule_change" | "safety";

export function BroadcastForm({
  busy,
  sending,
  onSend,
}: {
  busy: boolean;
  sending: boolean;
  onSend: (kind: Kind, title: string, body: string) => Promise<boolean>;
}) {
  const [kind, setKind] = useState<Kind>("announcement");
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (await onSend(kind, title.trim(), body.trim())) {
      setTitle("");
      setBody("");
    }
  }

  return (
    <form onSubmit={submit} className="surface card">
      <h2>Broadcast</h2>
      <Segmented<Kind>
        label="Broadcast type"
        value={kind}
        onChange={setKind}
        options={[
          { value: "announcement", label: "Announce" },
          { value: "schedule_change", label: "Schedule" },
          { value: "safety", label: "Safety" },
        ]}
      />
      <div className="field">
        <label htmlFor="bc-title">Title</label>
        <input id="bc-title" value={title} onChange={(e) => setTitle(e.target.value)} maxLength={80} placeholder="Main Stage set moved +15 min" className="input" />
      </div>
      <div className="field">
        <label htmlFor="bc-body">Message</label>
        <textarea
          id="bc-body"
          value={body}
          onChange={(e) => setBody(e.target.value)}
          maxLength={240}
          rows={2}
          placeholder="Alex Velea now starts at 02:00."
          className="input"
        />
        <span className="num text-xs text-muted text-right">{body.length} / 240</span>
      </div>
      <button type="submit" disabled={busy || !title.trim()} className={`btn-pink${sending ? " running" : ""}`}>
        {sending ? "Sending" : "Send to every phone"}
        <ArrowIcon />
      </button>
    </form>
  );
}
