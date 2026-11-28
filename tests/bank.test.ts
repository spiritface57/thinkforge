// Every checkable problem in the week-01 bank must accept its own finalAnswer and every accept[] value.
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { checkFinal } from "../src/client/checker";
import type { AnswerType, RawProblem } from "../src/client/types";

const dir = join(__dirname, "..", "public", "bank", "week-01");
const problems = readdirSync(dir).filter((f) => f.endsWith(".json"))
  .flatMap((f) => JSON.parse(readFileSync(join(dir, f), "utf8")) as RawProblem[])
  .filter((p) => (p.answerType === "number" || p.answerType === "short") && String(p.finalAnswer ?? "").trim());

describe("week-01 bank answers", () => {
  it("has checkable problems", () => expect(problems.length).toBeGreaterThan(50));
  for (const p of problems) {
    const pr = { finalAnswer: String(p.finalAnswer), answerType: p.answerType as AnswerType, accept: (p.accept || []).map(String) };
    it(`${p.id} accepts ${JSON.stringify([pr.finalAnswer, ...pr.accept])}`, () => {
      for (const ans of [pr.finalAnswer, ...pr.accept]) expect(checkFinal(pr, ans), ans).toBe(true);
    });
  }
});
