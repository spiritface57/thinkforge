// Visual question tools: validation of bank data, answer checking and the circuit simulator.
// Pure functions (no DOM), so they are unit-tested in tests/visual.test.ts.
import type { CircuitPart, Visual, VisualAnswer } from "../types";

const num = (v: unknown): number | null => (typeof v === "number" && Number.isFinite(v) ? v : typeof v === "string" && v.trim() && Number.isFinite(Number(v)) ? Number(v) : null);
const pt = (v: unknown): [number, number] | null => (Array.isArray(v) && v.length === 2 && num(v[0]) !== null && num(v[1]) !== null ? [num(v[0])!, num(v[1])!] : null);
const pts = (v: unknown): [number, number][] => (Array.isArray(v) ? v.map(pt).filter((p): p is [number, number] => !!p) : []);
const ID = /^[A-Za-z][A-Za-z0-9]{0,5}$/;

/** Validates a bank entry's `visual` object; anything malformed becomes undefined (the question then has no tool). */
export function validateVisual(raw: unknown): Visual | undefined {
  if (!raw || typeof raw !== "object") return undefined;
  const o = raw as Record<string, unknown>;
  switch (o.kind) {
    case "numberline": {
      const min = num(o.min), max = num(o.max), step = num(o.step), target = num(o.target);
      if (min === null || max === null || step === null || target === null || !(max > min) || !(step > 0) || (max - min) / step > 400) return undefined;
      return { kind: "numberline", min, max, step, target, tol: num(o.tol) ?? undefined, labels: Array.isArray(o.labels) ? o.labels.map(num).filter((x): x is number => x !== null) : undefined, marker: typeof o.marker === "string" ? o.marker.slice(0, 12) : undefined };
    }
    case "grid": {
      const min = num(o.min) ?? -5, max = num(o.max) ?? 5, pick = num(o.pick), answer = pts(o.answer);
      if (!(max > min) || max - min > 20 || pick === null || pick < 1 || pick > 8 || answer.length !== pick) return undefined;
      const shapes = Array.isArray(o.shapes) ? o.shapes.map((s) => { const r = s as Record<string, unknown>; return { points: pts(r.points), labels: Array.isArray(r.labels) ? r.labels.map(String).slice(0, 8) : undefined, color: typeof r.color === "string" ? r.color : undefined }; }).filter((s) => s.points.length) : undefined;
      return { kind: "grid", min, max, pick, answer, shapes, connect: o.connect !== false };
    }
    case "shade": {
      const rows = num(o.rows), cols = num(o.cols);
      const target = Array.isArray(o.target) ? o.target.map(num).filter((x): x is number => x !== null) : num(o.target);
      if (!rows || !cols || rows * cols > 200 || target === null || (Array.isArray(target) && !target.length)) return undefined;
      return { kind: "shade", rows, cols, target, given: Array.isArray(o.given) ? o.given.map(num).filter((x): x is number => x !== null) : undefined };
    }
    case "bars": {
      const labels = Array.isArray(o.labels) ? o.labels.map(String) : [], values = Array.isArray(o.values) ? o.values.map((v) => (v === null ? null : num(v))) : [];
      const max = num(o.max), step = num(o.step), answer = Array.isArray(o.answer) ? o.answer.map(num).filter((x): x is number => x !== null) : [];
      if (!labels.length || labels.length !== values.length || labels.length > 10 || max === null || !step || answer.length !== values.filter((v) => v === null).length) return undefined;
      return { kind: "bars", labels, values, max, step, answer, unit: typeof o.unit === "string" ? o.unit.slice(0, 12) : undefined, tol: num(o.tol) ?? undefined };
    }
    case "circuit": {
      const parts = (Array.isArray(o.parts) ? o.parts : []).map((p) => { const r = p as Record<string, unknown>; return { id: String(r.id), type: r.type as CircuitPart["type"], x: num(r.x) ?? 0, y: num(r.y) ?? 0 }; })
        .filter((p) => ID.test(p.id) && ["battery", "bulb", "switch"].includes(p.type));
      if (parts.filter((p) => p.type === "battery").length !== 1 || !parts.some((p) => p.type === "bulb") || new Set(parts.map((p) => p.id)).size !== parts.length) return undefined;
      const g = (o.goal || {}) as Record<string, unknown>;
      const ids = (v: unknown) => (Array.isArray(v) ? v.map(String).filter((x) => parts.some((p) => p.id === x)) : undefined);
      const c = g.controls as Record<string, unknown> | undefined;
      return { kind: "circuit", parts, goal: { lit: ids(g.lit), dark: ids(g.dark), parallel: !!g.parallel, series: !!g.series, controls: c && typeof c.sw === "string" ? { sw: c.sw, bulbs: ids(c.bulbs) || [] } : undefined } };
    }
    case "lab":
      return o.sim === "pendulum" || o.sim === "ramp" ? { kind: "lab", sim: o.sim } : undefined;
    default:
      return undefined;
  }
}

/* ---------------- circuit simulator ---------------- */
export interface CircuitResult { short: boolean; current: Record<string, number> }

/**
 * Bulbs are 1-ohm resistors, the battery is 1 volt, wires and closed switches have no resistance.
 * Terminals are "<id>.a" / "<id>.b" (battery: a = +, b = -). `removed` bulbs are taken out of their sockets.
 */
export function simulate(parts: CircuitPart[], wires: [string, string][], closed: Record<string, boolean>, removed: string[] = []): CircuitResult {
  const parent: Record<string, string> = {};
  const find = (x: string): string => { if (!(x in parent)) parent[x] = x; while (parent[x] !== x) { parent[x] = parent[parent[x]!]!; x = parent[x]!; } return x; };
  const join = (a: string, b: string) => { parent[find(a)] = find(b); };
  for (const p of parts) { find(p.id + ".a"); find(p.id + ".b"); }
  for (const [a, b] of wires) join(a, b);
  for (const p of parts) if (p.type === "switch" && closed[p.id]) join(p.id + ".a", p.id + ".b");
  const bat = parts.find((p) => p.type === "battery")!;
  const plus = find(bat.id + ".a"), minus = find(bat.id + ".b");
  const bulbs = parts.filter((p) => p.type === "bulb" && !removed.includes(p.id));
  const current: Record<string, number> = {};
  for (const p of parts) if (p.type === "bulb") current[p.id] = 0;
  if (plus === minus) return { short: true, current };
  // Resistor edges between merged nodes; solve for node voltages with V(+)=1, V(-)=0.
  const edges = bulbs.map((b) => ({ id: b.id, u: find(b.id + ".a"), v: find(b.id + ".b") })).filter((e) => e.u !== e.v);
  const adj: Record<string, string[]> = {};
  for (const e of edges) { (adj[e.u] ||= []).push(e.v); (adj[e.v] ||= []).push(e.u); }
  // Nodes connected (through bulbs) to both battery terminals carry current; others are floating.
  const reach = (s: string) => { const seen = new Set([s]), q = [s]; while (q.length) { const x = q.pop()!; for (const y of adj[x] || []) if (!seen.has(y)) { seen.add(y); q.push(y); } } return seen; };
  const fromPlus = reach(plus);
  if (!fromPlus.has(minus)) return { short: false, current };
  const unknown = [...fromPlus].filter((n) => n !== plus && n !== minus);
  const idx = new Map(unknown.map((n, i) => [n, i]));
  const N = unknown.length;
  const A = Array.from({ length: N }, () => new Array<number>(N + 1).fill(0));
  const V = (n: string) => (n === plus ? 1 : n === minus ? 0 : null);
  for (const e of edges) {
    if (!fromPlus.has(e.u)) continue;
    for (const [x, y] of [[e.u, e.v], [e.v, e.u]] as const) {
      const i = idx.get(x); if (i === undefined) continue;
      A[i]![i]! += 1;
      const j = idx.get(y);
      if (j !== undefined) A[i]![j]! -= 1; else A[i]![N]! += V(y)!;
    }
  }
  // Gaussian elimination with partial pivoting.
  for (let c = 0; c < N; c++) {
    let p = c; for (let r = c + 1; r < N; r++) if (Math.abs(A[r]![c]!) > Math.abs(A[p]![c]!)) p = r;
    if (Math.abs(A[p]![c]!) < 1e-12) continue;
    [A[c], A[p]] = [A[p]!, A[c]!];
    for (let r = 0; r < N; r++) if (r !== c) { const f = A[r]![c]! / A[c]![c]!; if (f) for (let k = c; k <= N; k++) A[r]![k]! -= f * A[c]![k]!; }
  }
  const volt = (n: string): number => { const v = V(n); if (v !== null) return v; const i = idx.get(n); return i === undefined || Math.abs(A[i]![i]!) < 1e-12 ? 0 : A[i]![N]! / A[i]![i]!; };
  for (const e of edges) if (fromPlus.has(e.u)) current[e.id] = Math.abs(volt(e.u) - volt(e.v));
  return { short: false, current };
}

const LIT = 0.05;
export const isLit = (r: CircuitResult, id: string): boolean => !r.short && (r.current[id] || 0) > LIT;

/** Checks the built circuit against every part of the goal. Returns a reason when it fails. */
export function checkCircuit(v: Extract<Visual, { kind: "circuit" }>, wires: [string, string][], closed: Record<string, boolean>): { ok: boolean; why: string } {
  const r = simulate(v.parts, wires, closed);
  if (r.short) return { ok: false, why: "Short circuit! The battery is connected straight to itself, so no bulb lights (and a real battery would get hot)." };
  const g = v.goal;
  for (const id of g.lit || []) if (!isLit(r, id)) return { ok: false, why: `${id} is not lit.` };
  for (const id of g.dark || []) if (isLit(r, id)) return { ok: false, why: `${id} should stay dark.` };
  const lit = g.lit || [];
  if (g.parallel) for (const out of lit) { const r2 = simulate(v.parts, wires, closed, [out]); for (const id of lit) if (id !== out && !isLit(r2, id)) return { ok: false, why: `If ${out} is unscrewed, ${id} goes out too. In a parallel circuit each bulb has its own path.` }; }
  if (g.series) for (const out of lit) { const r2 = simulate(v.parts, wires, closed, [out]); for (const id of lit) if (id !== out && isLit(r2, id)) return { ok: false, why: `If ${out} is unscrewed, ${id} stays lit, so they are not in series.` }; }
  if (g.controls) {
    const on = simulate(v.parts, wires, { ...closed, [g.controls.sw]: true }), off = simulate(v.parts, wires, { ...closed, [g.controls.sw]: false });
    for (const id of lit) if (!isLit(on, id)) return { ok: false, why: `With ${g.controls.sw} closed, ${id} should light.` };
    for (const id of g.controls.bulbs) if (isLit(off, id)) return { ok: false, why: `Opening ${g.controls.sw} should turn ${id} off.` };
    for (const id of lit) if (!g.controls.bulbs.includes(id) && !isLit(off, id)) return { ok: false, why: `Opening ${g.controls.sw} should not turn ${id} off.` };
  }
  return { ok: true, why: "" };
}

/** true/false when the tool itself is the answer; null for helper tools (labs). */
export function checkVisual(v: Visual, a: VisualAnswer | undefined): boolean | null {
  if (a === undefined || a === null) return v.kind === "lab" ? null : false;
  switch (v.kind) {
    case "numberline": return typeof a === "number" && Math.abs(a - v.target) <= (v.tol ?? v.step / 2 - 1e-9);
    case "grid": {
      if (!Array.isArray(a) || a.length !== v.pick) return false;
      const key = (p: unknown) => (Array.isArray(p) ? p.join(",") : "");
      const want = v.answer.map(key).sort().join(" "), got = (a as unknown[]).map(key).sort().join(" ");
      return want === got;
    }
    case "shade": {
      if (!Array.isArray(a)) return false;
      const n = new Set(a as number[]).size, t = Array.isArray(v.target) ? v.target : [v.target];
      return t.includes(n);
    }
    case "bars": {
      if (!Array.isArray(a) || a.length !== v.answer.length) return false;
      const tol = v.tol ?? 1e-9; return (a as number[]).every((x, i) => Math.abs(x - v.answer[i]!) <= tol);
    }
    case "circuit": return typeof a === "object" && !Array.isArray(a) ? checkCircuit(v, a.wires, a.closed).ok : false;
    case "lab": return null;
  }
}

/** Short text version of the answer for the history and the weekly export. */
export function visualSummary(v: Visual, a: VisualAnswer | undefined): string {
  if (a === undefined || a === null) return "";
  switch (v.kind) {
    case "numberline": return typeof a === "number" ? `placed at ${+a.toFixed(4)}` : "";
    case "grid": return Array.isArray(a) ? "points " + (a as [number, number][]).map((p) => `(${p[0]}, ${p[1]})`).join(" ") : "";
    case "shade": return Array.isArray(a) ? `shaded ${new Set(a as number[]).size} of ${v.rows * v.cols} squares` : "";
    case "bars": { let k = 0; return Array.isArray(a) ? v.labels.map((l, i) => `${l} ${v.values[i] ?? (a as number[])[k++]}`).join(", ") : ""; }
    case "circuit": return typeof a === "object" && !Array.isArray(a) ? `${a.wires.length} wires: ${a.wires.map((w) => w.join("-")).join(", ")}` : "";
    default: return "";
  }
}
