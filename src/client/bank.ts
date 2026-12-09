// Problems come from weekly JSON files in /bank (see /bank/index.json). No AI at runtime.
import { validateVisual } from "./visual/check";
import { SEED, SK } from "./content";
import { S } from "./store";
import type { AnswerType, GuideStep, BankIndex, Problem, RawProblem, Subject } from "./types";
import { clamp, uid } from "./util";

export const BANK: { all: Problem[]; byId: Record<string, Problem>; weeks: string[]; loaded: boolean } = {
  all: [], byId: {}, weeks: [], loaded: false,
};

export function rubricList(r: unknown): string[] {
  if (Array.isArray(r)) return r.map(String).filter(Boolean).slice(0, 6);
  return String(r || "").split("\n").map((x) => x.replace(/^\s*[-*•]\s*/, "").trim()).filter(Boolean).slice(0, 6);
}

const TYPES: AnswerType[] = ["number", "short", "explain", "writing", "visual"];

/** Validates one bank entry. Diagrams must be a plain <svg> with no scripts, event handlers or links. */
/** A plain <svg> with no scripts, event handlers or links; anything else becomes "". */
export function safeSvg(v: unknown): string {
  const svg = typeof v === "string" ? v.trim() : "";
  return !/^<svg[\s>]/i.test(svg) || svg.length > 20000 || /<script|\son\w+\s*=|href\s*=|<foreignObject/i.test(svg) ? "" : svg;
}

/** Validates a problem's guiding questions (2 to 6 steps, each with a question). */
function normGuide(v: unknown): GuideStep[] {
  if (!Array.isArray(v)) return [];
  return v.filter((g) => g && typeof g === "object" && typeof (g as GuideStep).ask === "string" && (g as GuideStep).ask.trim()).slice(0, 6).map((g) => {
    const x = g as Record<string, unknown>;
    const ans = typeof x.answer === "number" || typeof x.answer === "string" ? String(x.answer).trim() : "";
    return { ask: String(x.ask).slice(0, 400), answer: ans || undefined, accept: Array.isArray(x.accept) ? x.accept.map(String).slice(0, 8) : [], nudge: typeof x.nudge === "string" ? x.nudge.slice(0, 300) : undefined };
  });
}

export function normalizeProblem(o: RawProblem | null | undefined, week?: string): Problem | null {
  if (!o || typeof o !== "object" || typeof o.prompt !== "string" || !o.prompt.trim() || !SK[o.skill as string]) return null;
  const svg = safeSvg(o.diagramSvg);
  const skill = SK[o.skill as string]!;
  const visual = validateVisual(o.visual);
  const type = TYPES.includes(o.answerType as AnswerType) ? (o.answerType as AnswerType) : "explain";
  return {
    id: String(o.id || uid()), week: week || "", skillId: skill.id, subj: skill.s, diff: clamp(Math.round(Number(o.diff) || 2), 1, 5), boss: !!o.boss,
    title: String(o.title || skill.name).slice(0, 80), prompt: o.prompt,
    answerType: type === "visual" && !visual ? "explain" : type,
    answerLabel: String(o.answerLabel || "Final answer").slice(0, 80),
    finalAnswer: String(o.finalAnswer ?? ""), accept: (Array.isArray(o.accept) ? o.accept : []).map(String),
    solution: String(o.solution || ""), rubric: rubricList(o.rubric),
    hints: (Array.isArray(o.hints) ? o.hints : []).map(String).slice(0, 3), svg, funFact: String(o.funFact || ""),
    guide: normGuide(o.guide), visual, tolerance: Number(o.tolerance) > 0 ? Number(o.tolerance) : undefined,
  };
}

export async function loadBank(): Promise<void> {
  try {
    const idx = await fetch("/bank/index.json", { cache: "no-cache" }).then((r) => { if (!r.ok) throw 0; return r.json() as Promise<BankIndex>; });
    for (const w of idx.weeks || []) {
      BANK.weeks.push(w.id);
      const files = await Promise.all((w.files || []).map((f) =>
        fetch(`/bank/${encodeURIComponent(w.id)}/${encodeURIComponent(f)}`, { cache: "no-cache" })
          .then((r) => (r.ok ? (r.json() as Promise<RawProblem[]>) : []))
          .catch((): RawProblem[] => [])));
      files.flat().forEach((o) => { const n = normalizeProblem(o, w.id); if (n && !BANK.byId[n.id]) { BANK.all.push(n); BANK.byId[n.id] = n; } });
    }
  } catch (e) { console.warn("bank load failed", e); }
  if (!BANK.all.length) {
    Object.values(SEED).flat().forEach((o, i) => {
      const n = normalizeProblem(Object.assign({ id: "seed-" + i }, o, { skill: o.skill }), "seed");
      if (n) { BANK.all.push(n); BANK.byId[n.id] = n; }
    });
    S.notice = "The problem bank could not be loaded, so only a few starter problems are available.";
  }
  BANK.loaded = true;
}

export function seenIds(): Set<string> { return new Set(S.attempts.filter((a) => !a.review).map((a) => a.problemId).filter(Boolean)); }
export function unseen(filter: (p: Problem) => boolean): Problem[] { const seen = seenIds(); return BANK.all.filter((p) => !seen.has(p.id) && filter(p)); }
export function pickProblem(skillId: string, target: number): Problem | null {
  const c = unseen((p) => p.skillId === skillId && !p.boss);
  if (!c.length) return null;
  const latest = BANK.weeks[BANK.weeks.length - 1];
  c.sort((a, b) => (Math.abs(a.diff - target) - Math.abs(b.diff - target)) || (Number(b.week === latest) - Number(a.week === latest)) || (Math.random() - 0.5));
  return c[0]!;
}
/** All problems done: bring back the lowest-scored ones. */
export function redoProblem(subj: string): Problem | null {
  const best: Record<string, number> = {};
  S.attempts.forEach((a) => { if (a.problemId && a.subj === subj) best[a.problemId] = Math.max(best[a.problemId] ?? 0, a.score); });
  const ids = Object.keys(best).filter((id) => BANK.byId[id] && best[id]! < 85).sort((a, b) => best[a]! - best[b]!);
  return ids.length ? BANK.byId[ids[0]!]! : null;
}
export function remaining(subj: Subject): number { return unseen((p) => p.subj === subj && !p.boss).length; }
