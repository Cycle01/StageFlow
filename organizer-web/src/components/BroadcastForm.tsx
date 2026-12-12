import { useState, type FormEvent } from "react";

type Kind = "announcement" | "schedule_change" | "safety";

export function BroadcastForm({ busy, onSend }: { busy: boolean; onSend: (kind: Kind, title: string, body: string) => Promise<boolean> }) {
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
    <form onSubmit={submit} className="bg-surface border border-hairline rounded-xl p-5 flex flex-col gap-3">
      <h2 className="display text-xl">Broadcast</h2>
      <select value={kind} onChange={(e) => setKind(e.target.value as Kind)} className="h-12 px-3 rounded-xl bg-raised border border-hairline text-text">
        <option value="announcement">Announcement</option>
        <option value="schedule_change">Schedule change</option>
        <option value="safety">Safety</option>
      </select>
      <input
        value={title}
        onChange={(e) => setTitle(e.target.value)}
        maxLength={80}
        placeholder="Main Stage set moved +15 min"
        className="h-12 px-3 rounded-xl bg-raised border border-hairline text-text placeholder:text-muted"
      />
      <textarea
        value={body}
        onChange={(e) => setBody(e.target.value)}
        maxLength={240}
        rows={2}
        placeholder="KRONOS 808 now starts at 02:00."
        className="px-3 py-2 rounded-xl bg-raised border border-hairline text-text placeholder:text-muted resize-none"
      />
      <button type="submit" disabled={busy || !title.trim()} className="h-12 rounded-full bg-accent text-on-accent display text-lg">
        Send to every phone
      </button>
    </form>
  );
}
