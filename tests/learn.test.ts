import { Chess } from "chess.js";
import { existsSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { SKILLS } from "../src/client/content";
import { safeSvg } from "../src/client/bank";
import type { ChessPuzzle, ChessTip, Lesson } from "../src/client/types";

const read = <T,>(p: string): T => JSON.parse(readFileSync(p, "utf8")) as T;

describe("lessons", () => {
  const idx = read<{ files: string[] }>("public/lessons/index.json");
  const lessons = idx.files.flatMap((f) => read<Lesson[]>(`public/lessons/${f}`));
  it("every skill has a core and an advanced lesson", () => {
    for (const s of SKILLS) {
      const ls = lessons.filter((l) => l.skill === s.id);
      expect(ls.map((l) => l.level).sort(), s.id).toEqual(["advanced", "core"]);
    }
  });
  it("lessons are well formed", () => {
    const ids = new Set<string>();
    for (const l of lessons) {
      expect(ids.has(l.id), l.id).toBe(false); ids.add(l.id);
      expect(l.title && l.summary, l.id).toBeTruthy();
      expect(l.sections.length, l.id).toBeGreaterThanOrEqual(3);
      for (const s of l.sections) expect(s.heading && s.body, l.id).toBeTruthy();
      expect(l.checks.length, l.id).toBeGreaterThanOrEqual(2);
      if (l.diagramSvg) expect(safeSvg(l.diagramSvg), l.id + " svg").not.toBe("");
    }
  });
});

describe("chess", () => {
  const puzzles = existsSync("public/chess/puzzles.json") ? read<ChessPuzzle[]>("public/chess/puzzles.json") : [];
  const tips = existsSync("public/chess/tips.json") ? read<ChessTip[]>("public/chess/tips.json") : [];
  it.skipIf(!puzzles.length)("has puzzles and tips", () => { expect(puzzles.length).toBeGreaterThan(20); expect(tips.length).toBeGreaterThan(8); });
  for (const p of puzzles) {
    it(`puzzle ${p.id} is legal and ends on a solver move`, () => {
      const g = new Chess(p.fen);
      expect(p.moves.length % 2, "odd number of plies").toBe(1);
      expect(Math.ceil(p.moves.length / 2), "level matches solver moves").toBe(Math.min(p.level, 4));
      for (const m of p.moves) g.move({ from: m.slice(0, 2), to: m.slice(2, 4), promotion: m[4] });
      if (/\bmate\b/i.test(p.goal)) expect(g.isCheckmate(), "line ends in mate").toBe(true);
      expect(p.hints.length).toBe(3);
      expect(p.keyIdea && p.explanation && p.title && p.theme).toBeTruthy();
    });
  }
  it("tip example positions are legal", () => {
    for (const t of tips) if (t.example) expect(() => new Chess(t.example!.fen), t.id).not.toThrow();
  });
});
