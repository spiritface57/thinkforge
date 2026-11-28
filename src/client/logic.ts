// Learning logic (levels, XP, badges, spaced review) and the session flow.
import { BANK, pickProblem, redoProblem, unseen } from "./bank";
import { checkFinal, scoreFor } from "./checker";
import { BADGES, BLOCK_ORDER, BREAK_TIPS, RANKS, SKILLS, SK } from "./content";
import { S, hud, prof, render, saveProfileSoon, store, tick, toast, today } from "./store";
import type { BlockId, Problem, Session, SkillDef } from "./types";
import { addDays, clamp, dayStr, pick, uid } from "./util";

export function lvl(skillId: string): number { return prof().skills[skillId]!.level; }
export function diffFor(skillId: string, boss?: boolean): number { return clamp(Math.round(lvl(skillId)) + (boss ? 1 : 0), 1, 5); }

export function questOptions(subj: BlockId): SkillDef[] {
  const now = Date.now();
  const list = SKILLS.filter((s) => s.s === subj).map((s) => {
    const k = prof().skills[s.id]!; const days = k.last ? (now - k.last) / 864e5 : 7;
    const avail = unseen((p) => p.skillId === s.id && !p.boss).length;
    const open = Object.values(S.mistakes).some((m) => m.skillId === s.id);
    return { s, avail, score: (5 - k.level) * 0.5 + Math.min(days, 7) * 0.3 + (open ? 1 : 0) + Math.random() * 1.6 + (s.stretch && k.n < 3 ? 0.6 : 0) };
  }).filter((x) => x.avail > 0).sort((a, b) => b.score - a.score);
  return list.slice(0, 3).map((x) => x.s);
}

export function rank() {
  const x = prof().xp; const i = Math.floor(Math.sqrt(x / 60));
  return { i, name: RANKS[Math.min(i, RANKS.length - 1)]!, cur: 60 * i * i, next: 60 * (i + 1) * (i + 1) };
}
export function award(id: string): void { const p = prof(); if (p.badges[id]) return; p.badges[id] = Date.now(); toast("Badge unlocked: " + BADGES[id]!.n); }
function touchStreak(): void {
  const p = prof(), t = dayStr(); if (p.lastDay === t) return;
  p.streak = (p.lastDay === dayStr(-1)) ? p.streak + 1 : 1; p.lastDay = t;
  if (p.streak >= 3) award("streak3"); if (p.streak >= 7) award("streak7");
}

export function recordResult(ss: Session, res: { score: number }): number {
  const p = prof(), pr = ss.problem!, k = p.skills[pr.skillId]!, s = res.score / 100, h = ss.hintsShown;
  let delta: number;
  if (s >= 0.85 && ss.tries === 1) delta = h === 0 ? 0.4 : h === 1 ? 0.2 : 0.05;
  else if (s >= 0.85) delta = 0.1; else if (s >= 0.5) delta = 0; else delta = -0.3;
  if (pr.diff < Math.round(k.level) && delta > 0) delta /= 2;
  if (pr.diff > Math.round(k.level) && delta < 0) delta /= 2;
  if (ss.mistakeId) delta = Math.max(0, delta) / 2;
  k.level = Math.round(clamp(k.level + delta, 1, 5) * 100) / 100; k.n++; if (s >= 0.85) k.good++; k.last = Date.now();
  const effort = ((ss.answer.work || "").trim().length >= 20 || (ss.answer.final || "").trim()) ? 3 : 0;
  const xp = Math.round((8 + 6 * pr.diff) * s * Math.pow(0.8, h) * (ss.tries > 1 ? 0.8 : 1) * (ss.boss ? 3 : 1)) + effort;
  p.xp += xp; const d = today(); d.xp += xp; if (s >= 0.5) { d.solved++; p.stats.solved++; }
  touchStreak();
  if (p.stats.solved >= 1) award("first");
  if (s >= 0.85 && h === 0 && pr.diff >= 3) { p.stats.nohint++; if (p.stats.nohint >= 10) award("nohint"); }
  if (pr.answerType === "writing" && s >= 0.8) { p.stats.writing++; if (p.stats.writing >= 5) award("writer"); }
  if (k.level >= 5) award("olympiad");
  if (ss.boss && s >= 0.7) { p.boss = { day: dayStr(), done: true }; award("boss"); }
  const missed = pr.rubric.filter((_, i) => !(ss.ticks || [])[i]);
  const misconception = ss.correct === false ? "Wrong final answer" + (missed.length ? "; missed: " + missed[0] : "") : (missed.length && s < 0.85 ? "Missed: " + missed[0] : "");
  if (ss.mistakeId && S.mistakes[ss.mistakeId]) {
    const m = S.mistakes[ss.mistakeId]!;
    if (s >= 0.8) {
      m.stage++;
      if (m.stage >= 3) { store.dropMistake(m.id); p.stats.fixed++; if (p.stats.fixed >= 5) award("fixer"); toast("Mistake fixed for good!"); }
      else { m.due = addDays(dayStr(), [1, 3, 7][m.stage]!); store.mistake(m); }
    } else { m.stage = 0; m.due = addDays(dayStr(), 1); if (misconception) m.misconception = misconception; store.mistake(m); }
  } else if (s < 0.6) {
    store.mistake({ id: uid(), problemId: pr.id, skillId: pr.skillId, subj: pr.subj, title: pr.title, misconception, created: Date.now(), due: addDays(dayStr(), 1), stage: 0 });
  }
  store.attempt({
    id: uid(), ts: Date.now(), day: dayStr(), problemId: pr.id, week: pr.week, skillId: pr.skillId, subj: pr.subj, block: ss.block, diff: pr.diff, title: pr.title,
    final: (ss.answer.final || "").slice(0, 300), work: (ss.answer.work || "").slice(0, 6000), score: res.score, correct: ss.correct ?? null,
    missed, misconception, hints: h, tries: ss.tries, boss: !!ss.boss, review: !!ss.mistakeId, xp, self: true,
  });
  store.day(dayStr()); saveProfileSoon();
  return xp;
}

export function dueMistakes() { const t = dayStr(); return Object.values(S.mistakes).filter((m) => m.due <= t).sort((a, b) => (a.due < b.due ? -1 : 1)); }
export function blockDone(b: BlockId): boolean { return (today().sec[b] || 0) >= prof().settings.blocks[b] * 60; }
export function missionMin(): number { const b = prof().settings.blocks; return BLOCK_ORDER.reduce((a, k) => a + b[k], 0); }
export function todaySec(): number { const s = today().sec; return BLOCK_ORDER.reduce((a, k) => a + Math.min(s[k] || 0, prof().settings.blocks[k] * 60), 0); }

/* ============ session flow ============ */
const top = () => window.scrollTo(0, 0);
const newSession = (b: BlockId): Session => ({ block: b, phase: "pick", answer: { final: "", work: "" }, tries: 0, hintsShown: 0, dirty: 0 });

export function startBlock(b: BlockId): void {
  if (S.session && S.session.block === b && S.session.phase !== "pick") { S.view = "session"; render(); return; }
  S.session = newSession(b);
  S.view = "session"; render(); top();
}
export function beginProblem(pr: Problem | null, opts: { boss?: boolean; mistakeId?: string } = {}): void {
  const ss = S.session!;
  if (!pr) { toast("No problem available for that one right now."); ss.phase = "pick"; render(); return; }
  Object.assign(ss, { phase: "solve", problem: pr, skillId: pr.skillId, boss: !!opts.boss, mistakeId: opts.mistakeId || null, answer: { final: "", work: "" }, tries: 0, hintsShown: 0, result: null, ticks: [], correct: null, xp: 0 });
  render(); top();
}
export function submitAnswer(): void {
  const ss = S.session!, pr = ss.problem!;
  const a = ss.answer;
  if (!(a.final || "").trim() && !(a.work || "").trim()) { toast("Write something first. Even a first idea counts."); return; }
  ss.tries++;
  const ok = checkFinal(pr, a.final);
  if (ok === null) { ss.correct = null; ss.phase = ss.tries < 2 ? "selfcheck" : "review"; }
  else if (ok) { ss.correct = true; ss.phase = "review"; }
  else { ss.correct = false; ss.phase = ss.tries < 2 ? "retry" : "review"; }
  render();
}
export function saveResult(): void {
  const ss = S.session!;
  ss.ticks = ss.problem!.rubric.map((_, i) => !!(ss.ticks || [])[i]);
  const score = scoreFor({ problem: ss.problem!, ticks: ss.ticks, correct: ss.correct, tries: ss.tries });
  ss.result = { score }; ss.phase = "feedback"; ss.xp = recordResult(ss, ss.result);
  hud.emit();
  render();
}
export function giveUp(): void {
  const ss = S.session!, pr = ss.problem!; ss.tries = Math.max(ss.tries, 2); ss.hintsShown = pr.hints.length;
  const ok = checkFinal(pr, ss.answer.final); ss.correct = ok === null ? null : ok;
  ss.phase = "review"; render();
}
export function afterProblem(): void {
  const ss = S.session!;
  if (blockDone(ss.block)) { startBreak(ss.block); return; }
  if (ss.mistakeId || ss.boss || ss.block === "review") { ss.phase = "pick"; render(); return; }
  const next = pickProblem(ss.skillId!, diffFor(ss.skillId!));
  if (next) beginProblem(next); else { toast("That skill is finished for this week. Pick another quest!"); ss.phase = "pick"; render(); }
}

let breakInt: ReturnType<typeof setInterval> | undefined;
export function startBreak(block: BlockId): void {
  S.session = null;
  const all = BLOCK_ORDER.every(blockDone);
  if (all) { award("mission"); saveProfileSoon(); S.view = "done"; render(); return; }
  S.brk = { block, left: prof().settings.breakMin * 60, tip: pick(BREAK_TIPS) }; S.view = "break"; render();
  clearInterval(breakInt);
  breakInt = setInterval(() => {
    if (!S.brk) { clearInterval(breakInt); return; }
    S.brk.left--; tick.emit();
    if (S.brk.left <= 0) { clearInterval(breakInt); if (S.view === "break") render(); }
  }, 1000);
}
export function endBreak(): void {
  S.brk = null; clearInterval(breakInt);
  const next = BLOCK_ORDER.find((b) => !blockDone(b));
  if (next) startBlock(next); else { S.view = "today"; render(); }
}

/* ---- quest choices ---- */
export function chooseQuest(skillId: string): void { const s = SK[skillId]!; beginProblem(pickProblem(s.id, diffFor(s.id))); }
export function surprise(): void {
  const o = SKILLS.filter((s) => s.s === S.session!.block && unseen((x) => x.skillId === s.id && !x.boss).length);
  if (!o.length) return; const s = pick(o); beginProblem(pickProblem(s.id, diffFor(s.id)));
}
export function boss(): void {
  const c = unseen((x) => x.boss); if (!c.length) return;
  c.sort((a, b) => Math.abs(a.diff - (lvl(a.skillId) + 1)) - Math.abs(b.diff - (lvl(b.skillId) + 1)));
  beginProblem(c[0]!, { boss: true });
}
export function review(id: string): void {
  const m = S.mistakes[id]; if (!m || !BANK.byId[m.problemId]) return;
  beginProblem(BANK.byId[m.problemId]!, { mistakeId: m.id });
}
export function reviewNow(id: string): void { S.session = newSession("review"); S.view = "session"; review(id); }
export function redo(): void { const p = redoProblem(S.session!.block); if (p) beginProblem(p); }

