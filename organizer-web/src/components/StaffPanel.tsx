import { useCallback, useEffect, useRef, useState, type MouseEvent } from "react";
import { ApiError, api } from "../api";
import mapImage from "../assets/nibiru_official_2026.jpg";
import type { StaffKind, StaffPosition } from "../types";

// Same pixel space as the app's emergency layer (mobile/components/map/FestivalMap.tsx: 3840 x 2016).
const IW = 3840;
const IH = 2016;

const STYLE: Record<StaffKind, { label: string; glyph: string; tint: string }> = {
  medic: { label: "Medical", glyph: "+", tint: "#FF4747" },
  police: { label: "Police", glyph: "P", tint: "#4F8BFF" },
  fire: { label: "Fire crew", glyph: "F", tint: "#FF8A1F" },
  steward: { label: "Stewards", glyph: "S", tint: "#FFD23F" },
  help_desk: { label: "Help desk", glyph: "i", tint: "#45D2FF" },
};

type Notify = (kind: "ok" | "error", text: string) => void;

function slug(text: string) {
  return text.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]+/g, "_").replace(/^_|_$/g, "").slice(0, 50);
}

/** Click a marker to select it, then click the map to move it. "Save" pushes the positions to every phone. */
export function StaffPanel({ notify }: { notify: Notify }) {
  const [staff, setStaff] = useState<StaffPosition[] | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [newKind, setNewKind] = useState<StaffKind>("steward");
  const [newName, setNewName] = useState("");
  const mapRef = useRef<HTMLDivElement>(null);

  const load = useCallback(async () => {
    try {
      setStaff(await api.staff());
      setDirty(false);
      setError(null);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not load staff positions.");
    }
  }, []);
  useEffect(() => {
    load();
  }, [load]);

  const patch = (id: string, values: Partial<StaffPosition>) => {
    setStaff((list) => list?.map((s) => (s.id === id ? { ...s, ...values } : s)) ?? null);
    setDirty(true);
  };

  function onMapClick(e: MouseEvent<HTMLDivElement>) {
    const rect = mapRef.current?.getBoundingClientRect();
    if (!rect) return;
    const px = Math.round(((e.clientX - rect.left) / rect.width) * IW);
    const py = Math.round(((e.clientY - rect.top) / rect.height) * IH);
    if (selected) {
      patch(selected, { px, py });
      return;
    }
    if (!newName.trim()) {
      notify("error", "Select a marker to move it, or type a name to add a new one.");
      return;
    }
    let id = `${newKind}_${slug(newName)}` || `${newKind}_${Date.now()}`;
    if (staff?.some((s) => s.id === id)) id = `${id}_${Date.now() % 1000}`;
    setStaff((list) => [...(list ?? []), { id, kind: newKind, name: newName.trim(), px, py, active: true }]);
    setSelected(id);
    setNewName("");
    setDirty(true);
  }

  async function save() {
    if (!staff) return;
    setBusy(true);
    try {
      setStaff(await api.saveStaff(staff));
      setDirty(false);
      notify("ok", "Positions live on every phone.");
    } catch (err) {
      notify("error", err instanceof ApiError ? err.message : "Save failed.");
    } finally {
      setBusy(false);
    }
  }

  async function remove(id: string) {
    setBusy(true);
    try {
      await api.deleteStaff(id);
      setStaff((list) => list?.filter((s) => s.id !== id) ?? null);
      setSelected(null);
      notify("ok", "Removed.");
    } catch (err) {
      // Not saved yet: just drop it locally.
      if (err instanceof ApiError && err.status === 404) setStaff((list) => list?.filter((s) => s.id !== id) ?? null);
      else notify("error", err instanceof ApiError ? err.message : "Delete failed.");
    } finally {
      setBusy(false);
    }
  }

  const current = staff?.find((s) => s.id === selected);

  return (
    <div className="grid grid-cols-[minmax(0,1fr)_22rem] gap-5 items-start">
      <section className="surface p-3">
        <div ref={mapRef} className={`staff-map${selected ? " moving" : ""}`} onClick={onMapClick}>
          <img src={mapImage} alt="Official NIBIRU 2026 map" draggable={false} />
          {staff?.map((s) => (
            <button
              key={s.id}
              type="button"
              title={s.name}
              className={`staff-pin${s.id === selected ? " sel" : ""}${s.active ? "" : " off"}`}
              style={{ left: `${(s.px / IW) * 100}%`, top: `${(s.py / IH) * 100}%`, background: STYLE[s.kind].tint }}
              onClick={(e) => {
                e.stopPropagation();
                setSelected(s.id === selected ? null : s.id);
              }}
            >
              {STYLE[s.kind].glyph}
            </button>
          ))}
        </div>
        <p className="m-0 mt-2 text-xs text-muted">
          {selected ? "Click anywhere on the map to move the selected marker." : "Click a marker to select it. With a name typed on the right, a click on the map adds a new one."}
        </p>
      </section>

      <aside className="flex flex-col gap-4 sticky top-3">
        <section className="surface card">
          <div className="flex items-center justify-between">
            <h2>Emergency staff</h2>
            <span className="num text-muted text-sm">{staff?.length ?? 0}</span>
          </div>
          {error && <p className="m-0 text-crimson text-sm">{error}</p>}
          <button type="button" className="btn-pink" disabled={busy || !dirty} onClick={save}>
            {dirty ? "Save · push to every phone" : "All changes live"}
          </button>
          {dirty && (
            <button type="button" className="ghost" onClick={load}>
              Discard changes
            </button>
          )}
        </section>

        {current ? (
          <section className="surface card">
            <h2>Selected</h2>
            <div className="field">
              <label htmlFor="st-name">Name</label>
              <input id="st-name" className="input" maxLength={80} value={current.name} onChange={(e) => patch(current.id, { name: e.target.value })} />
            </div>
            <div className="field">
              <label htmlFor="st-kind">Type</label>
              <select id="st-kind" className="input" value={current.kind} onChange={(e) => patch(current.id, { kind: e.target.value as StaffKind })}>
                {(Object.keys(STYLE) as StaffKind[]).map((k) => (
                  <option key={k} value={k}>
                    {STYLE[k].label}
                  </option>
                ))}
              </select>
            </div>
            <label className="flex items-center gap-2 text-sm font-semibold">
              <input type="checkbox" checked={current.active} onChange={(e) => patch(current.id, { active: e.target.checked })} /> On duty (shown in the app)
            </label>
            <span className="num text-xs text-muted">
              x {current.px} · y {current.py}
            </span>
            <div className="flex gap-2">
              <button type="button" className="ghost" onClick={() => setSelected(null)}>
                Done
              </button>
              <button type="button" className="mini danger" disabled={busy} onClick={() => remove(current.id)}>
                Remove
              </button>
            </div>
          </section>
        ) : (
          <section className="surface card">
            <h2>Add a position</h2>
            <div className="field">
              <label htmlFor="st-new-kind">Type</label>
              <select id="st-new-kind" className="input" value={newKind} onChange={(e) => setNewKind(e.target.value as StaffKind)}>
                {(Object.keys(STYLE) as StaffKind[]).map((k) => (
                  <option key={k} value={k}>
                    {STYLE[k].label}
                  </option>
                ))}
              </select>
            </div>
            <div className="field">
              <label htmlFor="st-new-name">Name</label>
              <input id="st-new-name" className="input" maxLength={80} placeholder="Stewards · Beach gate" value={newName} onChange={(e) => setNewName(e.target.value)} />
            </div>
            <p className="m-0 text-xs text-muted">Then click the spot on the map.</p>
          </section>
        )}

        <section className="surface card">
          <h2>Legend</h2>
          {(Object.keys(STYLE) as StaffKind[]).map((k) => (
            <div key={k} className="flex items-center gap-2 text-sm">
              <span className="staff-pin static" style={{ background: STYLE[k].tint }}>
                {STYLE[k].glyph}
              </span>
              {STYLE[k].label} · {staff?.filter((s) => s.kind === k).length ?? 0}
            </div>
          ))}
        </section>
      </aside>
    </div>
  );
}
