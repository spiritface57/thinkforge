// Every visual question in every bank week must load with its tool, and its own stored answer must pass the checker.
import { existsSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { normalizeProblem } from "../src/client/bank";
import { checkAnswer } from "../src/client/checker";
import type { BankIndex, RawProblem, VisualAnswer } from "../src/client/types";

const idx = JSON.parse(readFileSync("public/bank/index.json", "utf8")) as BankIndex;
const raw: { week: string; p: RawProblem }[] = [];
for (const w of idx.weeks || []) for (const f of w.files || []) {
  const path = `public/bank/${w.id}/${f}`; if (!existsSync(path)) continue;
  for (const p of JSON.parse(readFileSync(path, "utf8")) as RawProblem[]) raw.push({ week: w.id, p });
}
const visual = raw.filter((r) => r.p.visual);

describe("visual bank questions", () => {
  it("bank loads", () => expect(raw.length).toBeGreaterThan(0));
  for (const { week, p } of visual) {
    it(`${p.id} loads its tool and accepts its own answer`, () => {
      const pr = normalizeProblem(p, week)!;
      expect(pr.visual, "tool failed validation").toBeTruthy();
      if (p.answerType === "visual") {
        expect(pr.answerType).toBe("visual");
        const v = pr.visual!;
        let ans: VisualAnswer = null;
        if (v.kind === "numberline") ans = v.target;
        if (v.kind === "grid") ans = v.answer;
        if (v.kind === "shade") ans = [...Array(Array.isArray(v.target) ? v.target[0] : v.target).keys()];
        if (v.kind === "bars") ans = v.answer;
        if (v.kind === "circuit") ans = (p as { solutionCircuit?: VisualAnswer }).solutionCircuit ?? null;
        expect(checkAnswer(pr, { final: "", vis: ans }), "own answer rejected").toBe(true);
      } else {
        expect(checkAnswer(pr, { final: String(p.finalAnswer) })).toBe(true);
      }
    });
  }
});
