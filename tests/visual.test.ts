import { describe, expect, it } from "vitest";
import { checkCircuit, checkVisual, isLit, simulate, validateVisual } from "../src/client/visual/check";
import type { CircuitPart, Visual } from "../src/client/types";

const parts: CircuitPart[] = [
  { id: "B", type: "battery", x: 0, y: 0 }, { id: "L1", type: "bulb", x: 1, y: 0 }, { id: "L2", type: "bulb", x: 2, y: 0 }, { id: "S1", type: "switch", x: 3, y: 0 },
];
type W = [string, string][];

describe("circuit simulator", () => {
  it("series: both bulbs lit, half the current, removing one darkens the other", () => {
    const w: W = [["B.a", "L1.a"], ["L1.b", "L2.a"], ["L2.b", "B.b"]];
    const r = simulate(parts, w, {});
    expect(r.current.L1).toBeCloseTo(0.5); expect(r.current.L2).toBeCloseTo(0.5);
    expect(isLit(simulate(parts, w, {}, ["L1"]), "L2")).toBe(false);
  });
  it("parallel: full current each, independent", () => {
    const w: W = [["B.a", "L1.a"], ["B.a", "L2.a"], ["L1.b", "B.b"], ["L2.b", "B.b"]];
    const r = simulate(parts, w, {});
    expect(r.current.L1).toBeCloseTo(1); expect(r.current.L2).toBeCloseTo(1);
    expect(isLit(simulate(parts, w, {}, ["L1"]), "L2")).toBe(true);
  });
  it("short circuit is detected", () => {
    expect(simulate(parts, [["B.a", "B.b"], ["B.a", "L1.a"], ["L1.b", "B.b"]], {}).short).toBe(true);
  });
  it("open switch breaks the loop; closed switch completes it", () => {
    const w: W = [["B.a", "S1.a"], ["S1.b", "L1.a"], ["L1.b", "B.b"]];
    expect(isLit(simulate(parts, w, { S1: false }), "L1")).toBe(false);
    expect(isLit(simulate(parts, w, { S1: true }), "L1")).toBe(true);
  });
  it("a bulb with a wire across it is bypassed", () => {
    const r = simulate(parts, [["B.a", "L1.a"], ["L1.b", "L2.a"], ["L2.b", "B.b"], ["L2.a", "L2.b"]], {});
    expect(isLit(r, "L2")).toBe(false); expect(r.current.L1).toBeCloseTo(1);
  });
  it("goal: switch controls only L2 in a parallel circuit", () => {
    const v = { kind: "circuit", parts, goal: { lit: ["L1", "L2"], parallel: true, controls: { sw: "S1", bulbs: ["L2"] } } } as Extract<Visual, { kind: "circuit" }>;
    const good: W = [["B.a", "L1.a"], ["L1.b", "B.b"], ["B.a", "S1.a"], ["S1.b", "L2.a"], ["L2.b", "B.b"]];
    expect(checkCircuit(v, good, { S1: true }).ok).toBe(true);
    const bad: W = [["B.a", "S1.a"], ["S1.b", "L1.a"], ["S1.b", "L2.a"], ["L1.b", "B.b"], ["L2.b", "B.b"]];
    expect(checkCircuit(v, bad, { S1: true }).ok).toBe(false);
  });
});

describe("visual answers", () => {
  it("number line within half a step", () => {
    const v = validateVisual({ kind: "numberline", min: 0, max: 2, step: 0.0625, target: 0.875 })!;
    expect(checkVisual(v, 0.875)).toBe(true); expect(checkVisual(v, 0.9375)).toBe(false);
  });
  it("grid points in any order", () => {
    const v = validateVisual({ kind: "grid", min: -5, max: 5, pick: 3, answer: [[-1, 1], [-4, 1], [-2, 4]] })!;
    expect(checkVisual(v, [[-2, 4], [-1, 1], [-4, 1]])).toBe(true); expect(checkVisual(v, [[1, 1], [-4, 1], [-2, 4]])).toBe(false);
  });
  it("shade counts", () => {
    const v = validateVisual({ kind: "shade", rows: 2, cols: 10, target: 12 })!;
    expect(checkVisual(v, [...Array(12).keys()])).toBe(true); expect(checkVisual(v, [1, 2])).toBe(false);
  });
  it("bars with only the missing values", () => {
    const v = validateVisual({ kind: "bars", labels: ["M", "T", "W", "Th"], values: [2, 4, 3, null], max: 8, step: 0.5, answer: [5] })!;
    expect(checkVisual(v, [5])).toBe(true); expect(checkVisual(v, [4.5])).toBe(false);
  });
  it("rejects malformed tools", () => {
    expect(validateVisual({ kind: "grid", pick: 2, answer: [[1, 1]] })).toBeUndefined();
    expect(validateVisual({ kind: "nope" })).toBeUndefined();
  });
});
