import { useRef, useState } from "react";
import type { Visual, VisualAnswer } from "../../types";

type Of<K extends Visual["kind"]> = Extract<Visual, { kind: K }>;
export interface ToolProps<K extends Visual["kind"]> { v: Of<K>; value: VisualAnswer | undefined; onChange: (a: VisualAnswer) => void; locked: boolean; reveal: boolean }

const fmt = (n: number) => { const r = Math.round(n * 1000) / 1000; return String(r).replace("-", "−"); };
const snap = (x: number, step: number, min: number, max: number) => Math.max(min, Math.min(max, Math.round((x - min) / step) * step + min));

/* ---------- number line ---------- */
export function NumberLine({ v, value, onChange, locked, reveal }: ToolProps<"numberline">) {
  const W = 640, X0 = 36, X1 = W - 36, ref = useRef<SVGSVGElement>(null);
  const toX = (n: number) => X0 + ((n - v.min) / (v.max - v.min)) * (X1 - X0);
  const val = typeof value === "number" ? value : null;
  const [drag, setDrag] = useState(false);
  const fromEvent = (e: React.PointerEvent) => {
    const r = ref.current!.getBoundingClientRect(); const x = ((e.clientX - r.left) * W) / r.width;
    return snap(v.min + ((x - X0) / (X1 - X0)) * (v.max - v.min), v.step, v.min, v.max);
  };
  const steps = Math.round((v.max - v.min) / v.step);
  const labels = v.labels?.length ? v.labels : Array.from({ length: 11 }, (_, i) => v.min + (i * (v.max - v.min)) / 10);
  const key = (e: React.KeyboardEvent) => {
    if (locked) return; const cur = val ?? v.min;
    if (e.key === "ArrowRight" || e.key === "ArrowUp") { e.preventDefault(); onChange(snap(cur + v.step, v.step, v.min, v.max)); }
    if (e.key === "ArrowLeft" || e.key === "ArrowDown") { e.preventDefault(); onChange(snap(cur - v.step, v.step, v.min, v.max)); }
  };
  return (
    <div className="vtool">
      <svg ref={ref} viewBox={`0 0 ${W} 84`} className="vt-svg" style={{ touchAction: "none" }}
        onPointerDown={(e) => { if (locked) return; (e.target as Element).setPointerCapture?.(e.pointerId); setDrag(true); onChange(fromEvent(e)); }}
        onPointerMove={(e) => { if (drag && !locked) onChange(fromEvent(e)); }} onPointerUp={() => setDrag(false)}>
        <line x1={X0} y1={44} x2={X1} y2={44} className="vt-axis" />
        {steps <= 200 ? Array.from({ length: steps + 1 }, (_, i) => { const x = toX(v.min + i * v.step); return <line key={i} x1={x} y1={39} x2={x} y2={49} className="vt-tick" />; }) : null}
        {labels.map((n, i) => <g key={i}><line x1={toX(n)} y1={34} x2={toX(n)} y2={54} className="vt-axis" /><text x={toX(n)} y={72} textAnchor="middle" className="vt-label">{fmt(n)}</text></g>)}
        {reveal ? <g><circle cx={toX(v.target)} cy={44} r={7} className="vt-answer" /><text x={toX(v.target)} y={20} textAnchor="middle" className="vt-label ok">{fmt(v.target)}</text></g> : null}
        {val !== null ? <g transform={`translate(${toX(val)},0)`} className="vt-marker"><circle cy={44} r={11} /><text y={20} textAnchor="middle">{v.marker || "?"}</text></g> : null}
      </svg>
      <div className="vt-bar"><button type="button" className="btn small" tabIndex={0} onKeyDown={key} disabled={locked} onClick={() => { if (val === null) onChange(snap((v.min + v.max) / 2, v.step, v.min, v.max)); }}>{val === null ? "Place the marker" : "Use ← → to nudge"}</button>
        <span className="small muted">{val === null ? "Tap or drag on the line." : `Marker at ${fmt(val)}`}</span></div>
    </div>
  );
}

/* ---------- coordinate grid ---------- */
const SHAPE_COL: Record<string, [string, string]> = { teal: ["rgba(14,143,99,.22)", "#0E8F63"], blue: ["rgba(47,91,234,.2)", "#2F5BEA"], purple: ["rgba(122,63,209,.2)", "#7A3FD1"], orange: ["rgba(200,70,15,.2)", "#C8460F"] };
export function Grid({ v, value, onChange, locked, reveal }: ToolProps<"grid">) {
  const n = v.max - v.min, S = n > 12 ? 30 : 38, pad = 24, size = n * S + pad * 2;
  const P = (x: number, y: number) => [pad + (x - v.min) * S, pad + (v.max - y) * S] as const;
  const picks = Array.isArray(value) ? (value as [number, number][]) : [];
  const toggle = (x: number, y: number) => {
    if (locked) return; const i = picks.findIndex((p) => p[0] === x && p[1] === y);
    if (i >= 0) onChange(picks.filter((_, k) => k !== i)); else if (picks.length < v.pick) onChange([...picks, [x, y]]);
  };
  const poly = (ps: [number, number][]) => ps.map((p) => P(p[0], p[1]).join(",")).join(" ");
  const xs = Array.from({ length: n + 1 }, (_, i) => v.min + i);
  return (
    <div className="vtool">
      <svg viewBox={`0 0 ${size} ${size}`} className="vt-svg" style={{ maxWidth: size }}>
        {xs.map((k) => <g key={k}><line x1={P(k, 0)[0]} y1={pad} x2={P(k, 0)[0]} y2={size - pad} className="vt-grid" /><line x1={pad} y1={P(0, k)[1]} x2={size - pad} y2={P(0, k)[1]} className="vt-grid" /></g>)}
        {v.min <= 0 && v.max >= 0 ? <><line x1={P(0, 0)[0]} y1={pad - 6} x2={P(0, 0)[0]} y2={size - pad + 6} className="vt-axis" /><line x1={pad - 6} y1={P(0, 0)[1]} x2={size - pad + 6} y2={P(0, 0)[1]} className="vt-axis" /></> : null}
        {xs.filter((k) => k !== 0 && k % (n > 12 ? 2 : 1) === 0).map((k) => <g key={"l" + k}><text x={P(k, 0)[0]} y={Math.min(size - 4, P(0, 0)[1] + 14)} textAnchor="middle" className="vt-label sm">{fmt(k)}</text><text x={Math.max(10, P(0, 0)[0] - 6)} y={P(0, k)[1] + 4} textAnchor="end" className="vt-label sm">{fmt(k)}</text></g>)}
        {(v.shapes || []).map((s, i) => { const c = SHAPE_COL[s.color || "teal"] || SHAPE_COL.teal!; return (
          <g key={i}>{s.points.length > 2 ? <polygon points={poly(s.points)} fill={c[0]} stroke={c[1]} strokeWidth={2.5} /> : s.points.length === 2 ? <line x1={P(...s.points[0]!)[0]} y1={P(...s.points[0]!)[1]} x2={P(...s.points[1]!)[0]} y2={P(...s.points[1]!)[1]} stroke={c[1]} strokeWidth={2.5} /> : null}
            {s.points.map((p, k) => <g key={k}><circle cx={P(...p)[0]} cy={P(...p)[1]} r={4} fill={c[1]} />{s.labels?.[k] ? <text x={P(...p)[0] + 7} y={P(...p)[1] - 7} className="vt-label strong">{s.labels[k]}</text> : null}</g>)}</g>); })}
        {reveal ? <g>{v.answer.length > 2 && v.connect ? <polygon points={poly(v.answer)} className="vt-answer-poly" /> : null}{v.answer.map((p, k) => <circle key={k} cx={P(...p)[0]} cy={P(...p)[1]} r={7} className="vt-answer" />)}</g> : null}
        {picks.length > 2 && v.connect ? <polygon points={poly(picks)} className="vt-pick-poly" /> : null}
        {picks.map((p, k) => <circle key={k} cx={P(...p)[0]} cy={P(...p)[1]} r={6} className="vt-pick" />)}
        {xs.map((x) => xs.map((y) => <circle key={x + "," + y} cx={P(x, y)[0]} cy={P(x, y)[1]} r={S / 2.4} fill="transparent" style={{ cursor: locked ? "default" : "pointer" }}
          onClick={() => toggle(x, y)}><title>({x}, {y})</title></circle>))}
      </svg>
      <div className="vt-bar"><span className="small muted">{picks.length}/{v.pick} point{v.pick > 1 ? "s" : ""}: {picks.map((p) => `(${fmt(p[0])}, ${fmt(p[1])})`).join(" ") || "tap where the grid lines cross"}</span>
        {picks.length && !locked ? <button type="button" className="btn ghost small" onClick={() => onChange([])}>Clear</button> : null}</div>
    </div>
  );
}

/* ---------- shade a fraction ---------- */
export function Shade({ v, value, onChange, locked, reveal }: ToolProps<"shade">) {
  const on = new Set(Array.isArray(value) ? (value as number[]) : v.given || []);
  const C = Math.min(44, Math.floor(600 / v.cols)), W = v.cols * C + 8, H = v.rows * C + 8;
  const flip = (i: number) => { if (locked) return; const s = new Set(on); if (s.has(i)) s.delete(i); else s.add(i); onChange([...s].sort((a, b) => a - b)); };
  const t = Array.isArray(v.target) ? v.target : [v.target];
  return (
    <div className="vtool">
      <svg viewBox={`0 0 ${W} ${H}`} className="vt-svg" style={{ maxWidth: W }}>
        {Array.from({ length: v.rows * v.cols }, (_, i) => { const r = Math.floor(i / v.cols), c = i % v.cols; return (
          <rect key={i} x={4 + c * C} y={4 + r * C} width={C - 3} height={C - 3} rx={4} className={`vt-cell ${on.has(i) ? "on" : ""}`} onClick={() => flip(i)} style={{ cursor: locked ? "default" : "pointer" }} />); })}
      </svg>
      <div className="vt-bar"><span className="small muted">Shaded: {on.size} of {v.rows * v.cols}{reveal ? ` · needed ${t.join(" or ")}` : ""}</span>
        {on.size && !locked ? <button type="button" className="btn ghost small" onClick={() => onChange([])}>Clear</button> : null}</div>
    </div>
  );
}

/* ---------- bar graph ---------- */
export function Bars({ v, value, onChange, locked, reveal }: ToolProps<"bars">) {
  const free = v.values.map((x, i) => (x === null ? i : -1)).filter((i) => i >= 0);
  const cur = Array.isArray(value) ? (value as number[]) : free.map(() => 0);
  const vals = v.values.map((x, i) => (x === null ? cur[free.indexOf(i)] ?? 0 : x));
  const H = 200, top = 12, base = top + H, bw = 44, gap = 22, left = 40, W = left + v.labels.length * (bw + gap) + 10;
  const y = (n: number) => base - (n / v.max) * H;
  const set = (k: number, n: number) => { if (locked) return; const nx = [...cur]; nx[k] = Math.max(0, Math.min(v.max, Math.round(n / v.step) * v.step)); onChange(nx); };
  const ticks = Array.from({ length: 6 }, (_, i) => (v.max * i) / 5);
  return (
    <div className="vtool">
      <svg viewBox={`0 0 ${W} ${base + 26}`} className="vt-svg" style={{ maxWidth: W }}>
        {ticks.map((t) => <g key={t}><line x1={left - 4} y1={y(t)} x2={W} y2={y(t)} className="vt-grid" /><text x={left - 8} y={y(t) + 4} textAnchor="end" className="vt-label sm">{fmt(t)}</text></g>)}
        {vals.map((n, i) => { const x = left + i * (bw + gap) + gap / 2, isFree = v.values[i] === null; return (
          <g key={i}>
            <rect x={x} y={y(n)} width={bw} height={base - y(n)} rx={4} className={isFree ? "vt-bar-free" : "vt-bar-fixed"} />
            {reveal && isFree ? <line x1={x - 4} x2={x + bw + 4} y1={y(v.answer[free.indexOf(i)]!)} y2={y(v.answer[free.indexOf(i)]!)} className="vt-answer-line" /> : null}
            <text x={x + bw / 2} y={base + 18} textAnchor="middle" className="vt-label">{v.labels[i]}</text>
            <text x={x + bw / 2} y={y(n) - 5} textAnchor="middle" className="vt-label sm strong">{fmt(n)}</text>
          </g>); })}
      </svg>
      <div className="vt-bar">{free.map((i, k) => (
        <span key={i} className="row" style={{ gap: 6 }}><strong className="small">{v.labels[i]}</strong>
          <button type="button" className="btn small" disabled={locked} aria-label={`Lower ${v.labels[i]}`} onClick={() => set(k, (cur[k] ?? 0) - v.step)}>−</button>
          <span className="mono small">{fmt(cur[k] ?? 0)}{v.unit ? " " + v.unit : ""}</span>
          <button type="button" className="btn small" disabled={locked} aria-label={`Raise ${v.labels[i]}`} onClick={() => set(k, (cur[k] ?? 0) + v.step)}>+</button></span>
      ))}</div>
    </div>
  );
}
