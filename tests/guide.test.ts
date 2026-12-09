// Every bank question has a step-by-step guide, and no guide step gives the final answer away.
import { existsSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import type { BankIndex, RawProblem } from "../src/client/types";

const idx = JSON.parse(readFileSync("public/bank/index.json", "utf8")) as BankIndex;
const all: RawProblem[] = [];
for (const w of idx.weeks || []) for (const f of w.files || []) { const p = `public/bank/${w.id}/${f}`; if (existsSync(p)) all.push(...(JSON.parse(readFileSync(p, "utf8")) as RawProblem[])); }
const norm = (x: unknown) => String(x ?? "").toLowerCase().replace(/[\s,  ]/g, "");

describe("guides", () => {
  for (const p of all) {
    it(`${p.id} has a 2-6 step guide without the final answer`, () => {
      const g = p.guide as { ask: string; answer?: string; accept?: string[] }[] | undefined;
      expect(Array.isArray(g), "missing guide").toBe(true);
      expect(g!.length).toBeGreaterThanOrEqual(2); expect(g!.length).toBeLessThanOrEqual(6);
      const finals = [p.finalAnswer, ...(p.accept || [])].map(norm).filter((x) => x.length >= 2);
      for (const s of g!) {
        expect(s.ask.trim().length, "empty ask").toBeGreaterThan(0);
        if (p.answerType === "number" || p.answerType === "short") {
          for (const f of finals) {
            expect(norm(s.answer) === f, `step answer equals final answer ${f}`).toBe(false);
            if (/^\d+(\.\d+)?$/.test(f) && f.length >= 3) expect(norm(s.ask).includes(f), `ask contains final answer ${f}`).toBe(false);
          }
        }
      }
    });
  }
});
