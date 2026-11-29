import { useEffect, useRef, useState } from "react";
import type { CircuitPart, VisualAnswer } from "../../types";
import { isLit, simulate } from "../../visual/check";
import type { ToolProps } from "./MathTools";

/* ---------- circuit builder ---------- */
const U = 64; // grid unit in px
type CircuitValue = { wires: [string, string][]; closed: Record<string, boolean> };
const term = (p: CircuitPart, t: "a" | "b") => ({ x: p.x * U + (t === "a" ? 8 : U * 1.5 - 8), y: p.y * U + 30 });

export function Circuit({ v, value, onChange, locked }: ToolProps<"circuit">) {
  const val: CircuitValue = value && typeof value === "object" && !Array.isArray(value) ? (value as CircuitValue) : { wires: [], closed: {} };
  const [sel, setSel] = useState<string | null>(null);
  const [out, setOut] = useState<string[]>([]); // unscrewed bulbs (testing only)
  const W = Math.max(...v.parts.map((p) => p.x)) * U + U * 2, H = Math.max(...v.parts.map((p) => p.y)) * U + U * 1.2;
  const r = simulate(v.parts, val.wires, val.closed, out);
  const byId = Object.fromEntries(v.parts.map((p) => [p.id, p]));
  const tpos = (t: string) => { const [id, k] = t.split(".") as [string, "a" | "b"]; return term(byId[id]!, k); };
  const set = (nv: CircuitValue) => onChange(nv as VisualAnswer);
  const clickTerm = (t: string) => {
    if (locked) return;
    if (!sel) { setSel(t); return; }
    if (sel === t) { setSel(null); return; }
    const exists = val.wires.findIndex((w) => (w[0] === sel && w[1] === t) || (w[0] === t && w[1] === sel));
    set({ ...val, wires: exists >= 0 ? val.wires.filter((_, i) => i !== exists) : [...val.wires, [sel, t]] }); setSel(null);
  };
  const maxI = Math.max(0.0001, ...Object.values(r.current));
  return (
    <div className="vtool">
      <svg viewBox={`0 0 ${W} ${H}`} className="vt-svg circuit" style={{ maxWidth: Math.round(W * 1.6) }}>
        {val.wires.map((w, i) => { const a = tpos(w[0]), b = tpos(w[1]); const mx = (a.x + b.x) / 2; return (
          <path key={i} d={`M${a.x},${a.y} C${mx},${a.y} ${mx},${b.y} ${b.x},${b.y}`} className="vt-wire" onClick={() => !locked && set({ ...val, wires: val.wires.filter((_, k) => k !== i) })}><title>Tap to remove this wire</title></path>); })}
        {v.parts.map((p) => {
          const x = p.x * U, y = p.y * U, lit = p.type === "bulb" && isLit(r, p.id) && !out.includes(p.id), glow = lit ? 0.35 + 0.65 * (r.current[p.id]! / maxI) : 0;
          return (
            <g key={p.id}>
              {p.type === "battery" ? <g><rect x={x + 18} y={y + 12} width={U * 1.5 - 36} height={36} rx={6} className="vt-batt" /><text x={x + 26} y={y + 35} className="vt-label strong">+</text><text x={x + U * 1.5 - 30} y={y + 35} className="vt-label strong">−</text></g> : null}
              {p.type === "bulb" ? <g onClick={() => setOut(out.includes(p.id) ? out.filter((o) => o !== p.id) : [...out, p.id])} style={{ cursor: "pointer" }}>
                {lit ? <circle cx={x + U * 0.75} cy={y + 28} r={26} fill={`rgba(255,210,63,${glow * 0.55})`} /> : null}
                <circle cx={x + U * 0.75} cy={y + 28} r={15} className={`vt-bulb ${lit ? "lit" : ""} ${out.includes(p.id) ? "out" : ""}`} />
                <path d={`M${x + 8},${y + 30} H${x + U * 0.75 - 15} M${x + U * 0.75 + 15},${y + 30} H${x + U * 1.5 - 8}`} className="vt-lead" /><title>{out.includes(p.id) ? "Tap to screw the bulb back in" : "Tap to unscrew this bulb (to test your circuit)"}</title></g> : null}
              {p.type === "switch" ? <g onClick={() => !locked && set({ ...val, closed: { ...val.closed, [p.id]: !val.closed[p.id] } })} style={{ cursor: locked ? "default" : "pointer" }}>
                <path d={`M${x + 8},${y + 30} H${x + 30}`} className="vt-lead" /><path d={`M${x + U * 1.5 - 30},${y + 30} H${x + U * 1.5 - 8}`} className="vt-lead" />
                <line x1={x + 30} y1={y + 30} x2={x + U * 1.5 - 30} y2={val.closed[p.id] ? y + 30 : y + 12} className="vt-switch" /><title>Tap to {val.closed[p.id] ? "open" : "close"} the switch</title></g> : null}
              <text x={x + U * 0.75} y={y + 62} textAnchor="middle" className="vt-label sm strong">{p.id}{p.type === "switch" ? (val.closed[p.id] ? " (on)" : " (off)") : ""}</text>
              {(["a", "b"] as const).map((t) => { const q = term(p, t), id = `${p.id}.${t}`; return (
                <circle key={t} cx={q.x} cy={q.y} r={sel === id ? 9 : 7} className={`vt-term ${sel === id ? "sel" : ""}`} onClick={() => clickTerm(id)} style={{ cursor: locked ? "default" : "pointer" }} />); })}
            </g>
          );
        })}
      </svg>
      <div className="vt-bar">
        <span className="small muted">{r.short ? "⚠ Short circuit: the battery is wired straight to itself." : sel ? `Now tap another dot to connect it to ${sel}.` : "Tap two dots to join them with a wire. Tap a wire to remove it. Tap a switch to flip it, a bulb to unscrew it."}</span>
        {val.wires.length && !locked ? <button type="button" className="btn ghost small" onClick={() => { set({ wires: [], closed: val.closed }); setOut([]); }}>Remove all wires</button> : null}
      </div>
    </div>
  );
}

/* ---------- labs ---------- */
interface Trial { n: number; a: string; b: string; c: string; result: string }
const noise = (amp: number) => (Math.random() * 2 - 1) * amp;

export function Lab({ sim }: { sim: "pendulum" | "ramp" }) {
  const [trials, setTrials] = useState<Trial[]>([]);
  const [p1, setP1] = useState(sim === "pendulum" ? 50 : 30);
  const [p2, setP2] = useState(sim === "pendulum" ? 100 : 200);
  const [p3, setP3] = useState<number | string>(sim === "pendulum" ? 20 : "wood");
  const [anim, setAnim] = useState(0);
  const raf = useRef(0);
  useEffect(() => () => cancelAnimationFrame(raf.current), []);
  const run = () => {
    let result = "";
    if (sim === "pendulum") {
      const L = p1 / 100, th = (Number(p3) * Math.PI) / 180, T = 2 * Math.PI * Math.sqrt(L / 9.81) * (1 + (th * th) / 16);
      result = (10 * T + noise(0.08)).toFixed(2) + " s";
    } else {
      const f = { wood: 3.2, sandpaper: 2.0, carpet: 1.3 }[String(p3)] ?? 3.2;
      result = Math.max(0, p1 * f + noise(1.5)).toFixed(0) + " cm";
    }
    setTrials((t) => [...t, { n: t.length + 1, a: String(p1), b: String(p2), c: String(p3), result }].slice(-12));
    const t0 = performance.now(); cancelAnimationFrame(raf.current);
    const step = (t: number) => { const k = (t - t0) / 1400; setAnim(Math.min(1, k)); if (k < 1) raf.current = requestAnimationFrame(step); };
    raf.current = requestAnimationFrame(step);
  };
  const cols = sim === "pendulum" ? ["Length (cm)", "Mass (g)", "Angle (°)", "Time for 10 swings"] : ["Ramp height (cm)", "Car mass (g)", "Floor", "Distance rolled"];
  // picture
  const pic = sim === "pendulum" ? (() => {
    const swing = anim > 0 && anim < 1 ? Math.cos(anim * Math.PI * 6) : 1;
    const L = 30 + p1 * 0.9, th = ((Number(p3) * Math.PI) / 180) * swing, x = 160 + L * Math.sin(th), y = 14 + L * Math.cos(th);
    return <svg viewBox="0 0 320 230" className="vt-svg" style={{ maxWidth: 320 }}><line x1={110} y1={14} x2={210} y2={14} className="vt-axis" /><line x1={160} y1={14} x2={x} y2={y} className="vt-lead" /><circle cx={x} cy={y} r={6 + p2 / 60} className="vt-bob" /></svg>;
  })() : (() => {
    const h = 20 + p1 * 2.2, d = anim * Math.min(250, Number((trials[trials.length - 1]?.result || "0").replace(/\D/g, "")) * 1.4);
    const floor = { wood: "#C8A26B", sandpaper: "#B9A98A", carpet: "#8E6FB5" }[String(p3)] ?? "#C8A26B";
    return <svg viewBox="0 0 520 200" className="vt-svg" style={{ maxWidth: 520 }}><polygon points={`10,180 140,180 10,${180 - h}`} className="vt-ramp" /><rect x={140} y={180} width={370} height={8} fill={floor} />
      <rect x={anim > 0 ? 140 + d : 14} y={anim > 0 ? 166 : 180 - h - 10} width={26} height={14} rx={3} className="vt-car" /></svg>;
  })();
  return (
    <div className="vtool lab">
      <div className="lab-grid">
        <div className="stack">{pic}</div>
        <div className="stack">
          {sim === "pendulum" ? <>
            <label className="small">Length: <strong>{p1} cm</strong><input type="range" min={20} max={200} step={10} value={p1} onChange={(e) => setP1(+e.target.value)} /></label>
            <label className="small">Mass of the bob: <strong>{p2} g</strong><input type="range" min={50} max={500} step={50} value={p2} onChange={(e) => setP2(+e.target.value)} /></label>
            <label className="small">Release angle: <strong>{p3}°</strong><input type="range" min={5} max={45} step={5} value={Number(p3)} onChange={(e) => setP3(+e.target.value)} /></label>
          </> : <>
            <label className="small">Ramp height: <strong>{p1} cm</strong><input type="range" min={10} max={60} step={5} value={p1} onChange={(e) => setP1(+e.target.value)} /></label>
            <label className="small">Car mass: <strong>{p2} g</strong><input type="range" min={100} max={400} step={50} value={p2} onChange={(e) => setP2(+e.target.value)} /></label>
            <label className="small">Floor: <select value={String(p3)} onChange={(e) => setP3(e.target.value)}><option value="wood">wood</option><option value="sandpaper">sandpaper</option><option value="carpet">carpet</option></select></label>
          </>}
          <div className="row"><button type="button" className="btn primary small" onClick={run}>{sim === "pendulum" ? "Release and time it" : "Let the car go"}</button>{trials.length ? <button type="button" className="btn ghost small" onClick={() => setTrials([])}>Clear table</button> : null}</div>
          <p className="small muted">Real measurements wobble a little, just like in a real lab. Run a trial more than once.</p>
        </div>
      </div>
      {trials.length ? <div className="tbl"><table><tbody><tr><th>Trial</th>{cols.map((c) => <th key={c}>{c}</th>)}</tr>{trials.map((t) => <tr key={t.n}><td>{t.n}</td><td>{t.a}</td><td>{t.b}</td><td>{t.c}</td><td><strong>{t.result}</strong></td></tr>)}</tbody></table></div> : null}
    </div>
  );
}
