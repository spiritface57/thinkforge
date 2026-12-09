// Learning logic (levels, XP, badges, spaced review) and the session flow.
import { BANK, pickProblem, redoProblem, unseen } from "./bank";
import { checkAnswer, checkGuide, scoreFor } from "./checker";
import { visualSummary } from "./visual/check";
import { BADGES, BLOCK_ORDER, BREAK_TIPS, RANKS, SKILLS, SK } from "./content";
import { S, ask, hud, prof, render, saveProfileSoon, store, tick, toast, today } from "./store";
import type { BlockId, Draft, Phase, Problem, Session, SkillDef, Subject } from "./types";
import { addDays, clamp, dayStr, pick, uid } from "./util";

/** The answer as text: the typed final answer, or a summary of what was built with a visual tool. */
const finalText = (ss: Session): string => {
  const pr = ss.problem!; const v = pr.visual && pr.answerType === "visual" ? visualSummary(pr.visual, ss.answer.vis) : "";
  return (v || ss.answer.final || "").slice(0, 300);
};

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
  const p = prof(), pr = ss.problem!, k = p.skills[pr.skillId]!, s = res.score / 100, h = ss.hintsShown + (ss.steps || 0);
  if (ss.practice) {
    // Try-again from My problems: kept in the history, but no XP, level, streak or notebook changes.
    const missedP = pr.rubric.filter((_, i) => !(ss.ticks || [])[i]);
    store.attempt({
      id: uid(), ts: Date.now(), day: dayStr(), problemId: pr.id, week: pr.week, skillId: pr.skillId, subj: pr.subj, block: ss.block, diff: pr.diff, title: pr.title,
      final: finalText(ss), work: (ss.answer.work || "").slice(0, 6000), score: res.score, correct: ss.correct ?? null,
      missed: missedP, misconception: "", hints: h, tries: ss.tries, steps: ss.steps || 0, guideDone: ss.guideDone || 0, parked: !!ss.parked, boss: false, review: true, practice: true, xp: 0, self: true,
    });
    return 0;
  }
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
  if (ss.boss && s >= 0.7) { p.boss = { day: dayStr(), done: true }; award("boss"); (p.bossWins ||= {})[pr.subj] = (p.bossWins[pr.subj] || 0) + 1; }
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
    final: finalText(ss), work: (ss.answer.work || "").slice(0, 6000), score: res.score, correct: ss.correct ?? null,
    missed, misconception: ss.parked ? "Saved for later (stuck)" + (misconception ? "; " + misconception : "") : misconception, hints: h, tries: ss.tries, steps: ss.steps || 0, guideDone: ss.guideDone || 0, parked: !!ss.parked, boss: !!ss.boss, review: !!ss.mistakeId, xp, self: true,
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
const newSession = (b: BlockId, key: string = b): Session => ({ key, block: b, phase: "pick", answer: { final: "", work: "" }, tries: 0, hintsShown: 0, dirty: 0 });

const ACTIVE: Phase[] = ["solve", "retry", "selfcheck", "review"];
/** True while a problem is open and not yet saved. */
export const inProgress = (ss: Session | null | undefined): boolean => !!ss && !!ss.problem && ACTIVE.includes(ss.phase);

/** Save the unfinished problem (or forget it once it's done) so it survives reloads and other devices. */
export function syncDraft(ss: Session): void {
  const p = prof(); p.drafts = p.drafts || {};
  if (inProgress(ss)) {
    const d: Draft = {
      key: ss.key, block: ss.block, problemId: ss.problem!.id, boss: !!ss.boss, mistakeId: ss.mistakeId || null, practice: !!ss.practice,
      phase: ss.phase, answer: { final: ss.answer.final.slice(0, 300), work: ss.answer.work.slice(0, 6000), vis: ss.answer.vis ?? null }, tries: ss.tries, hintsShown: ss.hintsShown, steps: ss.steps || 0, guideDone: ss.guideDone || 0,
      ticks: (ss.ticks || []).map(Boolean), correct: ss.correct ?? null, ts: Date.now(),
    };
    p.drafts[ss.key] = d;
  } else if (p.drafts[ss.key]) delete p.drafts[ss.key];
  else return;
  saveProfileSoon();
}

/** Rebuild open sessions from saved drafts after sign-in. */
export function restoreDrafts(): void {
  S.sessions = {}; S.session = null;
  const drafts = S.profile?.drafts || {};
  for (const d of Object.values(drafts)) {
    const pr = BANK.byId[d.problemId]; if (!pr) continue;
    S.sessions[d.key] = {
      key: d.key, block: d.block, practice: d.practice, phase: ACTIVE.includes(d.phase) ? d.phase : "solve", problem: pr, skillId: pr.skillId,
      boss: d.boss, mistakeId: d.mistakeId && S.mistakes[d.mistakeId] ? d.mistakeId : null, answer: { ...d.answer }, tries: d.tries,
      hintsShown: d.hintsShown, steps: d.guideDone !== undefined ? Math.min(d.steps || 0, pr.guide.length) : 0, guideDone: d.guideDone || 0, guideAns: Array.from({ length: d.guideDone || 0 }, () => "✓"), ticks: [...d.ticks], correct: d.correct, result: null, xp: 0, dirty: 0,
    };
  }
}

/** Open sessions with an unfinished problem, newest first. */
export function openProblems(): Session[] { return Object.values(S.sessions).filter(inProgress); }

/** Leave the current session; it stays in S.sessions to come back to. */
export function openSession(key: string): void {
  const ss = S.sessions[key]; if (!ss) return;
  S.session = ss; S.view = "session"; render(); top();
}

export function startBlock(b: BlockId): void {
  S.session = S.sessions[b] || (S.sessions[b] = newSession(b));
  S.view = "session"; render(); top();
}
export function beginProblem(pr: Problem | null, opts: { boss?: boolean; mistakeId?: string } = {}): void {
  const ss = S.session!;
  if (!pr) { toast("No problem available for that one right now."); ss.phase = "pick"; render(); return; }
  Object.assign(ss, { phase: "solve", problem: pr, skillId: pr.skillId, boss: !!opts.boss, mistakeId: opts.mistakeId || null, answer: { final: "", work: "" }, tries: 0, hintsShown: 0, steps: 0, guideDone: 0, guideAns: [], parked: false, result: null, ticks: [], correct: null, xp: 0 });
  if (opts.mistakeId) {
    // Fix-it review: the help unlocked last time is still there.
    const last = S.attempts.find((x) => x.problemId === pr.id);
    if (last) {
      // Only attempts from the guide era carry guide progress (older ones counted solution steps).
      const fromGuide = last.guideDone !== undefined;
      ss.steps = fromGuide ? Math.min(last.steps || 0, pr.guide.length) : 0; ss.guideDone = fromGuide ? Math.min(last.guideDone || 0, ss.steps) : 0;
      ss.guideAns = Array.from({ length: ss.guideDone }, () => "✓");
      ss.hintsShown = Math.min(pr.hints.length, Math.max(0, (last.hints || 0) - (last.steps || 0)));
    }
  }
  syncDraft(ss); render(); top();
}
export function submitAnswer(): void {
  const ss = S.session!, pr = ss.problem!;
  const a = ss.answer;
  const built = pr.answerType === "visual" && a.vis !== undefined && a.vis !== null;
  if (!built && !(a.final || "").trim() && !(a.work || "").trim()) { toast(pr.answerType === "visual" ? "Use the tool first, then check." : "Write something first. Even a first idea counts."); return; }
  ss.tries++;
  const ok = checkAnswer(pr, a);
  if (ok === null) { ss.correct = null; ss.phase = ss.tries < 2 ? "selfcheck" : "review"; }
  else if (ok) { ss.correct = true; ss.phase = "review"; }
  else { ss.correct = false; ss.phase = "retry"; } // no answer reveal: try again with hints and guided steps
  syncDraft(ss); render();
}
export function saveResult(): void {
  const ss = S.session!;
  ss.ticks = ss.problem!.rubric.map((_, i) => !!(ss.ticks || [])[i]);
  const score = ss.parked ? 0 : scoreFor({ problem: ss.problem!, ticks: ss.ticks, correct: ss.correct, tries: ss.tries, steps: ss.steps });
  ss.result = { score }; ss.phase = "feedback"; ss.xp = recordResult(ss, ss.result);
  syncDraft(ss); hud.emit();
  render();
}
/** Stuck: save the problem for later without seeing the solution. It goes to the Fix-it Notebook. */
export function saveForLater(): void {
  const ss = S.session!; ss.parked = true; ss.correct = ss.correct === true ? true : false; ss.ticks = [];
  saveResult();
}
/** Next rung on the help ladder: a hint, then the step-by-step guide (small questions, never the solution). */
export function nextHelp(): void {
  const ss = S.session!, pr = ss.problem!;
  if (ss.hintsShown < pr.hints.length) ss.hintsShown++;
  else if (pr.guide.length && !(ss.steps || 0)) ss.steps = 1;
  if (ss.phase === "retry") ss.phase = "solve";
  syncDraft(ss); render();
}
/** Answers the current guide step. Right: it is ticked and the next one opens. */
export function answerGuide(given: string): boolean {
  const ss = S.session!, pr = ss.problem!, k = ss.guideDone || 0, step = pr.guide[k];
  if (!step || !checkGuide(step, given)) return false;
  ss.guideAns = [...(ss.guideAns || []).slice(0, k), step.answer ? given.trim() : "✓"];
  ss.guideDone = k + 1; ss.steps = Math.min(pr.guide.length, k + 2);
  syncDraft(ss); render(); return true;
}
export function afterProblem(): void {
  const ss = S.session!;
  if (ss.practice) { delete S.sessions[ss.key]; S.session = null; S.view = "history"; render(); top(); return; }
  if (blockDone(ss.block)) { startBreak(ss.block); return; }
  if (ss.mistakeId || ss.boss || ss.block === "review") { ss.phase = "pick"; render(); return; }
  const next = pickProblem(ss.skillId!, diffFor(ss.skillId!));
  if (next) beginProblem(next); else { toast("That skill is finished for this week. Pick another quest!"); ss.phase = "pick"; render(); }
}

let breakInt: ReturnType<typeof setInterval> | undefined;
export function startBreak(block: BlockId): void {
  delete S.sessions[block]; S.session = null;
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
/** Region boss on the map: today's Boss Puzzle from that subject (in the review block). */
export function regionBoss(subj: Subject): { ok: boolean; why: string } {
  const p = prof();
  if (p.boss.day === dayStr() && p.boss.done) return { ok: false, why: "You already beat today's Boss Puzzle. A new boss wakes up tomorrow!" };
  const c = unseen((x) => x.boss && x.subj === subj);
  if (!c.length) return { ok: false, why: "No Boss Puzzles left for this subject this week. Check back next week!" };
  return { ok: true, why: "" };
}
export function startRegionBoss(subj: Subject): void {
  const chk = regionBoss(subj); if (!chk.ok) { toast(chk.why); return; }
  if (inProgress(S.sessions.review)) { toast("Finish your open problem first."); openSession("review"); return; }
  const c = unseen((x) => x.boss && x.subj === subj);
  c.sort((a, b) => Math.abs(a.diff - (lvl(a.skillId) + 1)) - Math.abs(b.diff - (lvl(b.skillId) + 1)));
  startBlock("review"); beginProblem(c[0]!, { boss: true });
}
/** Practise one topic (as Topics does): never replaces an open problem. */
export function practiseSkill(skillId: string): void {
  const subj = SK[skillId]!.s;
  if (inProgress(S.sessions[subj])) { toast("Finish your open problem first."); openSession(subj); return; }
  startBlock(subj); chooseQuest(skillId);
}
export function review(id: string): void {
  const m = S.mistakes[id]; if (!m || !BANK.byId[m.problemId]) return;
  beginProblem(BANK.byId[m.problemId]!, { mistakeId: m.id });
}
export function reviewNow(id: string): void {
  const cur = S.sessions.review;
  const go = () => { S.session = S.sessions.review = newSession("review"); S.view = "session"; review(id); };
  if (inProgress(cur) && cur!.mistakeId !== id) { ask(replaceAsk(cur!, go)); return; }
  if (inProgress(cur)) { openSession("review"); return; }
  go();
}

const replaceAsk = (cur: Session, go: () => void) => ({
  title: "Leave your unfinished problem?",
  text: `You haven't finished "${cur.problem!.title}" yet. If you start this one, that answer will be lost.`,
  ok: "Start this one", onOk: go,
});

/** Try a problem again from My problems (practice: no XP or level change). */
export function practice(problemId: string): void {
  const pr = BANK.byId[problemId]; if (!pr) { toast("That problem isn't in the bank anymore."); return; }
  const cur = S.sessions.practice;
  if (inProgress(cur) && cur!.problem!.id === problemId) { openSession("practice"); return; }
  const go = () => {
    const ss = newSession("review", "practice"); ss.practice = true;
    S.sessions.practice = S.session = ss; S.view = "session"; beginProblem(pr);
  };
  if (inProgress(cur)) { ask(replaceAsk(cur!, go)); return; }
  go();
}
export function redo(): void { const p = redoProblem(S.session!.block); if (p) beginProblem(p); }

