import { useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";

/* ── Rolling digits: each changed character rolls up when the number rises, down when it falls. ── */
type Digit = { c: string; prev: string | null; n: number; dir: "up" | "dn" };
let rollSeq = 0;
const numeric = (s: string) => Number(s.replace(/\D/g, "")) || 0;

export function Roll({ value, className = "" }: { value: string | number; className?: string }) {
  const s = String(value);
  const [digits, setDigits] = useState<Digit[]>(() => [...s].map((c) => ({ c, prev: null, n: 0, dir: "up" })));
  const last = useRef(s);
  useLayoutEffect(() => {
    const before = last.current;
    if (before === s) return;
    last.current = s;
    const dir = numeric(s) >= numeric(before) ? "up" : "dn";
    setDigits((old) =>
      old.length !== s.length
        ? [...s].map((c) => ({ c, prev: null, n: ++rollSeq, dir: "up" }))
        : [...s].map((c, i) => (c === old[i].c ? old[i] : { c, prev: old[i].c, n: ++rollSeq, dir })),
    );
  }, [s]);
  return (
    <span className={`roll ${className}`}>
      <span className="sr-only">{s}</span>
      <span aria-hidden="true" className="roll">
        {digits.map((d, i) => (
          <span className="dg" key={i}>
            <span key={`i${d.n}`} className={d.n ? `in-${d.dir}` : undefined}>
              {d.c}
            </span>
            {d.prev !== null && (
              <span key={`o${d.n}`} className={`out-${d.dir}`}>
                {d.prev}
              </span>
            )}
          </span>
        ))}
      </span>
    </span>
  );
}

/* ── Segmented meter: ticks light up one by one, plum to pink, all red when the load is high. ── */
export function Meter({ ticks, pct, high = false }: { ticks: number; pct: number; high?: boolean }) {
  const lit = Math.round((Math.min(100, Math.max(0, pct)) / 100) * ticks);
  return (
    <div className={`meter${high ? " high" : ""}`} aria-hidden="true">
      {Array.from({ length: ticks }, (_, i) => {
        const on = i < lit;
        const style = {
          "--m": `${Math.round(45 + (i / (ticks - 1)) * 55)}%`,
          transitionDelay: `${(on ? i : ticks - i) * 18}ms`,
          animationDelay: `${i * 18}ms`,
        } as CSSProperties;
        return <i key={i} className={on ? "on" : undefined} style={style} />;
      })}
    </div>
  );
}

/* ── Segmented control with a sliding pink indicator. Re-clicking the active option still fires. ── */
export function Segmented<T extends string>({
  options,
  value,
  onChange,
  label,
  disabled = false,
}: {
  options: { value: T; label: string }[];
  value: T | undefined;
  onChange: (value: T) => void;
  label: string;
  disabled?: boolean;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [ind, setInd] = useState<{ x: number; w: number } | null>(null);
  useLayoutEffect(() => {
    const place = () => {
      const b = ref.current?.querySelector<HTMLButtonElement>('button[aria-pressed="true"]');
      setInd(b ? { x: b.offsetLeft, w: b.offsetWidth } : null);
    };
    place();
    window.addEventListener("resize", place);
    document.fonts?.ready.then(place);
    return () => window.removeEventListener("resize", place);
  }, [value]);
  return (
    <div ref={ref} className="seg" role="group" aria-label={label}>
      {ind && <span className="ind" style={{ width: ind.w, transform: `translateX(${ind.x}px)` }} />}
      {options.map((o) => (
        <button key={o.value} type="button" aria-pressed={o.value === value} disabled={disabled} onClick={() => onChange(o.value)}>
          {o.label}
        </button>
      ))}
    </div>
  );
}

/* ── Icons (stroke SVG, inherit currentColor) ── */
function Svg({ children, className, width = 2 }: { children: ReactNode; className?: string; width?: number }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={width} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {children}
    </svg>
  );
}
export const BoltIcon = ({ className }: { className?: string }) => (
  <Svg className={className} width={2.2}>
    <path d="M13 2L4 14h7l-1 8 9-12h-7l1-8z" />
  </Svg>
);
export const ArrowIcon = () => (
  <Svg width={2.4}>
    <path d="M5 12h14M13 6l6 6-6 6" />
  </Svg>
);
export const ResetIcon = () => (
  <Svg>
    <path d="M3 12a9 9 0 109-9 9.7 9.7 0 00-6.7 2.8L3 8" />
    <path d="M3 3v5h5" />
  </Svg>
);
export const SunIcon = () => (
  <Svg>
    <circle cx="12" cy="12" r="4" />
    <path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" />
  </Svg>
);
export const MoonIcon = () => (
  <Svg>
    <path d="M21 12.8A9 9 0 1111.2 3a7 7 0 009.8 9.8z" />
  </Svg>
);
export const CheckIcon = () => (
  <Svg width={3}>
    <path d="M5 12l5 5L20 7" />
  </Svg>
);
export const AlertIcon = () => (
  <Svg width={2.6}>
    <path d="M12 7v6M12 17h.01" />
  </Svg>
);
export const MegaphoneIcon = () => (
  <Svg>
    <path d="M3 11v2a1 1 0 001 1h3l5 4V6L7 10H4a1 1 0 00-1 1zM16 9a4 4 0 010 6" />
  </Svg>
);
export const ClockIcon = () => (
  <Svg>
    <circle cx="12" cy="12" r="9" />
    <path d="M12 7v5l3 2" />
  </Svg>
);
export const WarningIcon = () => (
  <Svg>
    <path d="M12 3l9 16H3L12 3zM12 10v4M12 17h.01" />
  </Svg>
);
