// Pure helpers for the family features (rewards, notes, stumps, talk prompts). No app state here,
// so everything can be unit-tested.
import { checkFinal, parseNum } from "./checker";
import type { Attempt, NoteData, Profile, RewardData, RewardGoal, StumpAnswer, StumpData } from "./types";

export const REWARD_GOALS: { id: RewardGoal; label: string; unit: string }[] = [
  { id: "xp", label: "XP total", unit: "XP" },
  { id: "streak", label: "Day streak", unit: "days in a row" },
  { id: "solved", label: "Problems solved", unit: "problems" },
  { id: "chess", label: "Chess puzzles solved", unit: "chess puzzles" },
  { id: "lessons", label: "Lessons learned", unit: "lessons" },
];
export const REWARD_ICONS = ["🎬", "🍕", "🍦", "🎮", "📚", "🏞️", "⚽", "🎁", "🎨", "🧩", "🛹", "⭐"] as const;
export const STICKERS = ["Great reasoning!", "Never gave up!", "Clever idea!", "So proud of you!"] as const;
export const NOTE_MAX = 300;

type ProgressSource = Pick<Profile, "xp" | "streak" | "stats" | "chess" | "learned">;

/** The student's current count for a reward goal. */
export function goalValue(goal: RewardGoal, p: ProgressSource): number {
  switch (goal) {
    case "xp": return p.xp || 0;
    case "streak": return p.streak || 0;
    case "solved": return p.stats?.solved || 0;
    case "chess": return Object.keys(p.chess?.solved || {}).length;
    case "lessons": return Object.keys(p.learned || {}).length;
  }
}

export type RewardState = "progress" | "earned" | "given";
export interface RewardProgress { value: number; target: number; frac: number; state: RewardState }

/** Does this reward apply to that student? */
export const rewardFor = (r: RewardData, studentId: string): boolean => r.for === "all" || r.for === studentId;

export function rewardProgress(r: RewardData, studentId: string, p: ProgressSource): RewardProgress {
  const target = Math.max(1, Math.round(r.target)), value = goalValue(r.goal, p);
  const given = !!r.givenAt?.[studentId];
  const state: RewardState = given ? "given" : value >= target ? "earned" : "progress";
  return { value, target, frac: given ? 1 : Math.min(1, value / target), state };
}

export const goalText = (r: Pick<RewardData, "goal" | "target">): string =>
  `${r.target} ${REWARD_GOALS.find((g) => g.id === r.goal)?.unit || ""}`.trim();

/* ---------------- notes ---------------- */
export const unreadFor = (notes: { data: NoteData }[], me: string): number => notes.filter((n) => n.data.to === me && !n.data.readAt).length;

/* ---------------- stumps ---------------- */
export interface StumpForm { title: string; text: string; type: "number" | "short"; answer: string; hints: string[]; explain: string }

/** Checks a stump form. Returns a kid-friendly message, or null when it can be saved. */
export function validateStump(f: StumpForm): string | null {
  const t = f.title.trim(), x = f.text.trim(), a = f.answer.trim(), e = f.explain.trim();
  if (t.length < 3) return "Give your problem a title (at least 3 letters).";
  if (t.length > 80) return "Keep the title under 80 characters.";
  if (x.length < 10) return "Write the problem (at least 10 characters).";
  if (x.length > 2000) return "The problem is too long. Keep it under 2000 characters.";
  if (!a) return "Add the correct answer.";
  if (a.length > 60) return "Keep the answer short (60 characters or less).";
  if (f.type === "number" && parseNum(a) === null) return "The answer should be a number, like 42, 3.5 or 2/3.";
  const hints = f.hints.map((h) => h.trim()).filter(Boolean);
  if (hints.length > 3) return "Up to 3 hints.";
  if (hints.some((h) => h.length > 200)) return "Keep each hint under 200 characters.";
  if (e.length < 10) return "Explain how you solved it (at least 10 characters).";
  if (e.length > 2000) return "The explanation is too long. Keep it under 2000 characters.";
  return null;
}

/** Turns a valid form into stored data (keeps existing answers when editing). */
export function stumpData(f: StumpForm, answers: StumpAnswer[] = []): StumpData {
  return { title: f.title.trim(), text: f.text.trim(), type: f.type, answer: f.answer.trim(), hints: f.hints.map((h) => h.trim()).filter(Boolean).slice(0, 3), explain: f.explain.trim(), answers };
}

/** Is this a correct answer to the stump? Same rules as the app's own number/short answers. */
export const checkStump = (s: Pick<StumpData, "answer" | "type">, value: string): boolean =>
  checkFinal({ finalAnswer: s.answer, answerType: s.type, accept: [] }, value) === true;

export interface StumpStatus { tries: number; hintsUsed: number; solved: boolean; gaveUp: boolean; stumped: boolean; tried: boolean; done: boolean }
/** How the parents did on a stump. "Stumped" means they gave up, or used every hint and still haven't got it. */
export function stumpStatus(s: Pick<StumpData, "hints" | "answers">, by?: string): StumpStatus {
  const xs = (s.answers || []).filter((a) => !by || a.by === by);
  const tries = xs.filter((a) => !a.gaveUp).length;
  const hintsUsed = xs.reduce((m, a) => Math.max(m, a.hintsUsed || 0), 0);
  const solved = xs.some((a) => a.correct), gaveUp = !solved && xs.some((a) => a.gaveUp);
  const stumped = !solved && (gaveUp || (s.hints.length > 0 && hintsUsed >= s.hints.length && tries > 0));
  return { tries, hintsUsed, solved, gaveUp, stumped, tried: xs.length > 0, done: solved || gaveUp };
}

/* ---------------- weekly talk prompt ---------------- */
export interface TalkPick { a: Attempt; ask: string }
const scoreOf = (a: Attempt) => a.parentScore ?? a.score;

/** This week's hardest solved problem and the one they struggled with most, each with a question to ask. */
export function talkPicks(attempts: Attempt[], now = Date.now()): { hardest: TalkPick | null; struggled: TalkPick | null } {
  const wk = attempts.filter((a) => now - a.ts < 7 * 864e5 && a.problemId && !a.practice);
  const hard = wk.filter((a) => scoreOf(a) >= 70 && !a.parked).sort((x, y) => y.diff - x.diff || scoreOf(y) - scoreOf(x) || y.ts - x.ts)[0] || null;
  const tough = wk.filter((a) => a !== hard && (scoreOf(a) < 70 || (a.hints || 0) > 0 || a.parked))
    .sort((x, y) => scoreOf(x) - scoreOf(y) || (y.hints || 0) - (x.hints || 0) || y.ts - x.ts)[0] || null;
  return {
    hardest: hard ? { a: hard, ask: `How did you figure out "${hard.title}"? Can you show me your first step?` } : null,
    struggled: tough ? { a: tough, ask: `"${tough.title}" looked tricky. What was the hard part, and what would you try next time?` } : null,
  };
}
