// Answer checking for number/short answers, and the self-check score.
import { checkVisual } from "./visual/check";
import type { VisualAnswer } from "./types";
import type { GuideStep, Problem } from "./types";

type Checkable = Pick<Problem, "finalAnswer" | "answerType" | "accept"> & { tolerance?: number };

/** Parses "4 2/3", "14/3", "-1.5", "1,250", "$12.50", "−70" (unicode minus). Returns null if not a number. */
export function parseNum(raw: unknown): number | null {
  let s = String(raw || "").trim().toLowerCase().replace(/[−–]/g, "-").replace(/,(?=\d{3}\b)/g, "").replace(/[$\s]/g, " ").trim();
  let m = s.match(/^(-?\d+)\s+(\d+)\s*\/\s*(\d+)/);
  if (m) {
    const w = +m[1]!, n = +m[2]!, d = +m[3]!;
    if (d) return (w < 0 ? -1 : 1) * (Math.abs(w) + n / d);
  }
  s = s.replace(/\s+/g, "");
  m = s.match(/^(-?\d*\.?\d+)\/(-?\d*\.?\d+)/);
  if (m && +m[2]!) return +m[1]! / +m[2]!;
  m = s.match(/^-?\d*\.?\d+(e-?\d+)?/);
  if (m && m[0] !== "-") return +m[0];
  return null;
}

export const normText = (s: unknown): string =>
  String(s || "").toLowerCase().replace(/[−–]/g, "-").replace(/[\s'"`.,;:!?()\[\]{}]/g, "");

export function numMatch(given: string, gn: number | null, t: string, tn: number | null): boolean {
  if (gn === null || tn === null) return false;
  // relative tolerance only absorbs float error (was 1e-9, which let ±1 through for targets >= 1e9)
  if (Math.abs(gn - tn) <= 1e-12 * Math.max(1, Math.abs(tn))) return true;
  // a rounded decimal is fine when the exact answer is a fraction like 14/3 (needs 2+ decimal places)
  const dec = (String(given).match(/\.(\d+)/) || [])[1];
  return /\//.test(String(t)) && !!dec && dec.length >= 2 && Math.abs(gn - tn) <= 0.5 * Math.pow(10, -dec.length) + 1e-12;
}

/** true/false for checkable problems (number/short with a final answer), null otherwise. */
export function checkFinal(pr: Checkable, ans: unknown): boolean | null {
  if (!pr.finalAnswer || !(pr.answerType === "number" || pr.answerType === "short")) return null;
  const given = String(ans || "").trim();
  if (!given) return false;
  const targets = [pr.finalAnswer, ...pr.accept];
  const gn = parseNum(given);
  for (const t of targets) {
    const tn = parseNum(t);
    if (pr.answerType === "number" && numMatch(given, gn, t, tn)) return true;
    if (pr.answerType === "number" && pr.tolerance && gn !== null && tn !== null && Math.abs(gn - tn) <= pr.tolerance + 1e-9) return true;
    if (normText(t) && normText(t) === normText(given)) return true;
    if (pr.answerType === "short" && /^-?[\d./\s]+$/.test(String(t).trim()) && numMatch(given, gn, t, tn)) return true;
  }
  return false;
}

export interface ScoreInput {
  problem: { rubric: string[] };
  ticks?: boolean[];
  correct?: boolean | null;
  tries: number;
  /** Guided solution steps the student unlocked. */
  steps?: number;
}

export function scoreFor(ss: ScoreInput): number {
  const pr = ss.problem, ticks = ss.ticks || [], n = pr.rubric.length || 1;
  const frac = ticks.filter(Boolean).length / n;
  const stepCost = 6 * (ss.steps || 0);
  if (ss.correct === null || ss.correct === undefined) return Math.max(0, Math.round(frac * 100 - stepCost));
  if (!ss.correct) return Math.round(frac * 30);
  // Unlimited tries: each extra try and each guided step costs a little, but solving it yourself always beats giving up.
  const base = ss.tries <= 1 ? 70 : ss.tries === 2 ? 55 : ss.tries === 3 ? 45 : 40;
  return Math.round(Math.max(25, base - stepCost) + frac * 30);
}

/** Checks a problem's answer: the visual tool when it is the answer, otherwise the final answer. */
export function checkAnswer(pr: Problem, a: { final: string; vis?: VisualAnswer }): boolean | null {
  if (pr.answerType === "visual" && pr.visual) return checkVisual(pr.visual, a.vis);
  return checkFinal(pr, a.final);
}

/** Checks the student's answer to one guide step: numbers in any equivalent form, or the same words. */
export function checkGuide(step: GuideStep, given: string): boolean {
  if (!step.answer) return true;
  const g = String(given || "").trim(); if (!g) return false;
  const gn = parseNum(g);
  for (const t of [step.answer, ...(step.accept || [])]) {
    const tn = parseNum(t);
    if (gn !== null && tn !== null && numMatch(g, gn, t, tn)) return true;
    if (normText(t) && normText(t) === normText(g)) return true;
  }
  return false;
}
