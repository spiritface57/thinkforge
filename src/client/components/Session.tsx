import { useState } from "react";
import { nav } from "../actions";
import { BANK, redoProblem, remaining, unseen } from "../bank";
import { LEVEL_NAME, SK, SKILLS, SUBJ } from "../content";
import { inline } from "../format";
import { Bulb, Mic } from "../icons";
import {
  afterProblem, answerGuide, boss, chooseQuest, dueMistakes, lvl, nextHelp, saveForLater, questOptions, redo, review, saveResult, submitAnswer, surprise, syncDraft,
} from "../logic";
import { scoreFor } from "../checker";
import { checkCircuit } from "../visual/check";
import { loadLearn } from "../learn";
import { S, ask, prof, render, tick, today } from "../store";
import type { BlockId, Session as SessionT } from "../types";
import { dayStr, fmt, pick } from "../util";
import { LevelBar, Loading, Prompt } from "./Html";
import { VisualTool } from "./visual/VisualTool";
import { Today } from "./Today";

const timerText = (sec: number, mins: number) => { const left = mins * 60 - sec; return left >= 0 ? fmt(left) + " left" : "+" + fmt(-left) + " bonus"; };

function BlockTimer({ block }: { block: BlockId }) {
  tick.use();
  return <span className="timer" id="blockTimer">{timerText(today().sec[block] || 0, prof().settings.blocks[block])}</span>;
}

/** Focus the answer field after React has committed the new phase. */
/** Ask before submitting: say what happens next, since it can't be undone. */
function confirmSubmit(ss: SessionT): void {
  const a = ss.answer;
  if (!(a.final || "").trim() && !(a.work || "").trim()) { submitAnswer(); return; } // shows "write something first"
  const pr = ss.problem!, checkable = pr.answerType === "number" || pr.answerType === "short" || pr.answerType === "visual";
  const last = ss.tries >= 1;
  ask(checkable
    ? { title: last ? "Check again?" : "Check this answer?", text: "If it's not right yet, you can keep trying. Each extra try costs a few points, and hints and guided steps are there when you need them.", ok: "Yes, check it", onOk: submitAnswer }
    : last
      ? { title: "Submit your improved answer?", text: "Next you'll tick the checklist and save. Your parent can read a model answer and may review your work.", ok: "Yes, submit", onOk: submitAnswer }
      : { title: "Submit your answer?", text: "Next you'll check it against a checklist, and you can improve it once.", ok: "Yes, submit", onOk: submitAnswer });
}
function confirmPark(): void {
  ask({ title: "Save this problem for later?", text: "It goes to your Fix-it Notebook unsolved and comes back tomorrow, with the hints and steps you've unlocked. You won't see the answer: you'll crack it yourself.", ok: "Save for later", onOk: saveForLater });
}
/** The next rung on the help ladder: hints first, then "Guide me" (small questions he answers himself). */
function HelpButton({ ss }: { ss: SessionT }) {
  const pr = ss.problem!;
  if (ss.hintsShown < pr.hints.length) return <button className="btn" onClick={nextHelp}><Bulb /> Hint {ss.hintsShown + 1} of {pr.hints.length}</button>;
  if (pr.guide.length && !(ss.steps || 0)) return <button className="btn" onClick={nextHelp}><Bulb /> Guide me step by step</button>;
  return null;
}

/** Step-by-step guide: one small question at a time; he answers it, then the next opens. Never shows the solution. */
function GuidePanel({ ss }: { ss: SessionT }) {
  const pr = ss.problem!, open = Math.min(ss.steps || 0, pr.guide.length), done = ss.guideDone || 0;
  const [val, setVal] = useState("");
  const [miss, setMiss] = useState(0);
  if (!open) return null;
  const cur = done < open ? pr.guide[done] : null;
  const submit = (e: React.FormEvent) => {
    e.preventDefault(); if (!cur) return;
    if (answerGuide(val)) { setVal(""); setMiss(0); } else setMiss(miss + 1);
  };
  return (
    <section className="guide" aria-label="Step-by-step guide">
      <div className="row"><span className="label">Guide · step {Math.min(done + 1, pr.guide.length)} of {pr.guide.length}</span><span className="spacer" /><span className="small muted">You do the thinking; each step is one small question.</span></div>
      {pr.guide.slice(0, done).map((g, i) => (
        <div key={i} className="guide-step done"><span className="gnum">✓</span><div><Prompt src={g.ask} />{g.answer ? <span className="small mono">You: {ss.guideAns?.[i] || "✓"}</span> : null}</div></div>
      ))}
      {cur ? (
        <form className="guide-step cur" onSubmit={submit}><span className="gnum">{done + 1}</span>
          <div className="stack" style={{ gap: 8, flex: 1, minWidth: 0 }}>
            <Prompt src={cur.ask} />
            {cur.answer ? (
              <div className="row">
                <input aria-label={`Answer to guide step ${done + 1}`} value={val} onChange={(e) => setVal(e.target.value)} autoComplete="off" style={{ maxWidth: 260 }} />
                <button className="btn small primary" type="submit">Check</button>
              </div>
            ) : <div><button className="btn small primary" type="submit">Got it, next</button></div>}
            {miss ? <p className="small" role="status" style={{ color: "var(--bad)" }}>{cur.nudge ? cur.nudge : "Not yet. Read the question again and try once more."}{miss >= 3 ? " Tip: work it out on paper, one small piece at a time." : ""}</p> : null}
          </div>
        </form>
      ) : <div className="status ok">You've worked through the whole guide. Now you have everything you need: answer the main question yourself.</div>}
    </section>
  );
}
function confirmSave(ss: SessionT): void {
  const ticks = ss.problem!.rubric.map((_, i) => !!(ss.ticks || [])[i]);
  const n = ticks.filter(Boolean).length, score = scoreFor({ problem: ss.problem!, ticks, correct: ss.correct, tries: ss.tries });
  ask({ title: "Save your result?", text: `You ticked ${n} of ${ticks.length} checklist points, so your score will be ${score}/100. You can't change it after saving.`, ok: "Yes, save it", onOk: saveResult });
}

/** "Learn this" link to the skill's core lesson (the open problem stays saved). */
function LEARN_SKILL(skill: string) {
  const open = () => { S.view = "learn"; S.learn = { tab: SK[skill]?.s || "math", lesson: `les-${skill}-core` }; void loadLearn().then(render); render(); window.scrollTo(0, 0); };
  return <button className="btn ghost small" style={{ minHeight: 30, padding: "4px 10px" }} onClick={open}>Learn this</button>;
}

const focusAnswer = () => setTimeout(() => { const w = document.getElementById("ansFinal") || document.getElementById("ansWork"); if (w) w.focus(); }, 0);

export function Session() {
  const ss = S.session; if (!ss) return <Today />;
  const b = ss.block;
  return (
    <main>
      <div className="session-top">
        <button className="btn ghost" onClick={() => nav(ss.practice ? "history" : "today")}>{ss.practice ? "← My problems" : "← Mission"}</button>
        <span className={`chip ${ss.practice && ss.problem ? ss.problem.subj : b}`}>{SUBJ[ss.practice && ss.problem ? ss.problem.subj : b].name}</span>
        {ss.boss ? <span className="chip warn">Boss Puzzle</span> : null}
        {ss.mistakeId ? <span className="chip review">Fix-it review</span> : null}
        {ss.practice ? <span className="chip">Practice · no XP</span> : null}
        <span className="spacer"></span>
        <BlockTimer block={b} />
      </div>
      {ss.phase === "pick" ? <Pick ss={ss} /> : ss.phase === "loading" ? (
        <Loading><h3>Building your {ss.boss ? "Boss Puzzle" : "next problem"}…</h3><p className="muted small">{pick(["Fresh problems take a few seconds to write.", "Tip: read the whole problem before you start writing.", "Tip: if you are stuck, try a smaller version of the problem.", "Tip: draw a picture or a table. It almost always helps.", "Tip: check your answer against the question. Did you answer what was asked?"])}</p></Loading>
      ) : <ProblemCard ss={ss} />}
    </main>
  );
}

function Pick({ ss }: { ss: SessionT }) {
  if (ss.block === "review") {
    const due = dueMistakes().filter((m) => BANK.byId[m.problemId]); const p = prof(); const bossDone = p.boss.day === dayStr() && p.boss.done;
    const bossLeft = unseen((x) => x.boss).length;
    const weakest = SKILLS.filter((s) => unseen((x) => x.skillId === s.id && !x.boss).length).sort((a, b) => lvl(a.id) - lvl(b.id))[0];
    return (
      <section className="stack"><h2>Fix it, then fight the Boss.</h2><p className="muted">A problem you missed comes back after 1, then 3, then 7 days. Solve it three times and it leaves your notebook for good.</p>
        <div className="grid g3">
          <button className="quest" disabled={bossDone || !bossLeft} style={{ borderColor: "var(--mark)" }} onClick={boss}>
            <span className="label">Daily Boss Puzzle · 3× XP</span><h3>{bossDone ? "Defeated today" : bossLeft ? "Take on the Boss" : "No bosses left this week"}</h3>
            <span className="small muted">{bossLeft} boss puzzle{bossLeft === 1 ? "" : "s"} left in this week's bank.</span>
          </button>
          {due.slice(0, 4).map((m) => (
            <button key={m.id} className="quest" onClick={() => review(m.id)}><span className="label">Fix-it · {SK[m.skillId]?.name || ""}</span><h3>{m.title}</h3><span className="small muted">{m.misconception || "Try it again from scratch"}</span></button>
          ))}
          {weakest ? (
            <button className="quest" onClick={() => chooseQuest(weakest.id)}><span className="label">Workout · weakest skill</span><h3>{weakest.name}</h3><LevelBar level={lvl(weakest.id)} c={SUBJ[weakest.s].c} /></button>
          ) : null}
        </div></section>
    );
  }
  const opts = questOptions(ss.block);
  if (!opts.length) {
    const rp = redoProblem(ss.block);
    return (
      <section className="card stack"><h2>You finished every {SUBJ[ss.block].short} problem in this week's bank!</h2><p className="muted">New problems arrive with next week's bank.{rp ? " Until then, try again the ones that were tricky." : ""}</p>
        <div className="row">{rp ? <button className="btn primary" onClick={redo}>Redo a tricky one</button> : null}<button className="btn" onClick={() => nav("today")}>Back to the mission</button></div></section>
    );
  }
  return (
    <section className="stack"><h2>Choose your quest.</h2><p className="muted">The first one is where you'll grow the most right now. Problems match your level.</p>
      <div className="grid g3">{opts.map((s, i) => (
        <button key={s.id} className="quest" onClick={() => chooseQuest(s.id)}><span className="label">{i === 0 ? "Recommended" : s.stretch ? "Stretch skill" : "Skill"} · {LEVEL_NAME[Math.round(lvl(s.id))]}</span><h3>{s.name}</h3><span className="small muted">{s.d}</span><LevelBar level={lvl(s.id)} c={SUBJ[s.s].c} /></button>
      ))}</div>
      <div className="row"><button className="btn ghost" onClick={surprise}>Surprise me</button><span className="small muted">{remaining(ss.block as Exclude<BlockId, "review">)} {SUBJ[ss.block].short} problems left this week</span></div></section>
  );
}

function ProblemCard({ ss }: { ss: SessionT }) {
  const pr = ss.problem!, a = ss.answer, locked = ss.phase !== "solve";
  const checkable = pr.answerType === "number" || pr.answerType === "short";
  const isVisual = pr.answerType === "visual";
  const reveal = false; // the correct answer is never drawn on the tool for the student
  const workLabel = isVisual ? "Explain how you know (optional, but it helps your score)" : pr.answerType === "writing" ? "Your writing" : pr.answerType === "explain" ? "Your answer (explain your thinking)" : "Show your thinking (how did you get it?)";
  const words = (a.work || "").trim().split(/\s+/).filter(Boolean).length;
  const onKey = (e: React.KeyboardEvent) => { if (e.key === "Enter" && (e.ctrlKey || e.metaKey) && ss.phase === "solve") { e.preventDefault(); confirmSubmit(ss); } };
  const mic = () => {
    const d = S.cap.dictation; if (!d) return;
    if (S.dictState === "listening") { d.stop(); return; }
    S.dictTarget = "ansWork"; d.start();
  };
  return (
    <article className="card problem">
      <div className="row"><span className={`chip ${pr.subj}`}>{SK[pr.skillId]!.name}</span>{LEARN_SKILL(pr.skillId)}<span className="chip">Level {pr.diff} · {LEVEL_NAME[pr.diff]}</span>{ss.mistakeId ? <span className="chip review">Second chance</span> : null}</div>
      <h2>{pr.title}</h2>
      <Prompt src={pr.prompt} />
      {pr.svg ? <img className="diagram" alt="Diagram for the problem" src={"data:image/svg+xml;charset=utf-8," + encodeURIComponent(pr.svg)} /> : null}
      {pr.hints.slice(0, ss.hintsShown).map((h, i) => <div key={i} className="hint" dangerouslySetInnerHTML={{ __html: `<b>Hint ${i + 1}:</b> ${inline(h)}` }} />)}
      {ss.phase === "solve" || ss.phase === "retry" ? <GuidePanel ss={ss} /> : null}
      {pr.visual ? <VisualTool v={pr.visual} value={a.vis} locked={locked && pr.visual.kind !== "lab"} reveal={reveal}
        onChange={(nv) => { a.vis = nv; syncDraft(ss); render(); }} /> : null}
      <div className="answer">
        {checkable ? (
          <div className="field"><label htmlFor="ansFinal">{pr.answerLabel || "Final answer"}</label>
            <input id="ansFinal" type="text" autoComplete="off" value={a.final} disabled={locked} onKeyDown={onKey} onChange={(e) => { a.final = e.target.value; syncDraft(ss); render(); }} /></div>
        ) : null}
        <div className="field"><label htmlFor="ansWork">{workLabel}</label>
          <div className="ta-wrap">
            <textarea id="ansWork" className={pr.answerType === "writing" ? "big" : ""} disabled={locked} value={a.work} onKeyDown={onKey} onChange={(e) => { a.work = e.target.value; syncDraft(ss); render(); }}
              placeholder={pr.answerType === "writing" ? "Write here…" : "Write your steps, a table, or your reasoning in sentences…"} />
            <button type="button" className={`mic ${S.dictState === "listening" ? "on" : ""}`} hidden={!S.cap.dictation || !!S.dictOff} onClick={mic} title="Speak your answer" aria-label="Speak your answer"><Mic /></button>
          </div>
          {pr.answerType === "writing" ? <span className="small muted mono" id="wc">{words} words</span> : null}
        </div>
      </div>
      {ss.phase === "solve" ? (
        <div className="row">
          <button className="btn primary" onClick={() => confirmSubmit(ss)}>{ss.tries ? "Submit again" : "Check my answer"}</button>
          <HelpButton ss={ss} />
          <span className="spacer"></span>
          <button className="btn ghost" onClick={confirmPark}>Save for later</button>
        </div>
      ) : <Feedback ss={ss} />}
    </article>
  );
}

function RubricBoxes({ ss, editable }: { ss: SessionT; editable: boolean }) {
  const ticks = ss.ticks || (ss.ticks = []);
  return (
    <div className="stack" role="group" aria-label="Checklist">{ss.problem!.rubric.map((r, i) => (
      <label key={i} className="row" style={{ gap: 10, alignItems: "flex-start", cursor: editable ? "pointer" : "default" }}>
        <input type="checkbox" id={"rb" + i} checked={!!ticks[i]} disabled={!editable} onChange={(e) => { ticks[i] = e.target.checked; syncDraft(ss); render(); }} style={{ width: 20, height: 20, marginTop: 2 }} />
        <span dangerouslySetInnerHTML={{ __html: inline(r) }} />
      </label>
    ))}</div>
  );
}

function Feedback({ ss }: { ss: SessionT }) {
  const pr = ss.problem!;
  const tryAgain = () => { ss.phase = "solve"; syncDraft(ss); render(); focusAnswer(); };
  if (ss.phase === "retry") {
    const more = ss.hintsShown < pr.hints.length;
    const cv = pr.visual?.kind === "circuit" && ss.answer.vis && typeof ss.answer.vis === "object" && !Array.isArray(ss.answer.vis) ? ss.answer.vis : null;
    const why = cv && pr.visual?.kind === "circuit" ? checkCircuit(pr.visual, cv.wires, cv.closed).why : "";
    const helpLeft = more || (pr.guide.length > 0 && !(ss.steps || 0));
    return (
      <div className="feedback bad"><h3>Not quite yet{ss.tries > 1 ? ` (try ${ss.tries})` : ""}</h3><p>{pr.answerType === "visual" ? "That's not it yet. Re-read the question and look at the tool again: what exactly does it ask you to show?" : "Your answer doesn't match yet. Re-read the question: did you answer exactly what it asks? Check each step of your work, and try a smaller example if you're unsure."}{helpLeft ? " The help button gives you the next clue." : (ss.steps || 0) ? " Work through the guide below, one small question at a time." : ""}</p>{why ? <p><strong>What the circuit tester found:</strong> {why}</p> : null}
        <div className="row"><button className="btn primary" onClick={tryAgain}>Try again</button><HelpButton ss={ss} /><span className="spacer" /><button className="btn ghost" onClick={confirmPark}>Save for later</button></div></div>
    );
  }
  if (ss.phase === "selfcheck") {
    return (
      <div className="feedback partial"><h3>Check your own work first</h3><p>A full-marks answer does all of these. Does yours? You can improve it once.</p>
        <ul>{pr.rubric.map((r, i) => <li key={i} dangerouslySetInnerHTML={{ __html: inline(r) }} />)}</ul>
        <div className="row"><button className="btn primary" onClick={tryAgain}>Improve my answer</button><button className="btn" onClick={() => ask({ title: "Is your answer final?", text: "You can't change it after this. Next you tick the checklist and save.", ok: "Yes, it's final", onOk: () => { ss.phase = "review"; syncDraft(ss); render(); } })}>It's final</button></div></div>
    );
  }
  if (ss.phase === "review") {
    const c = ss.correct;
    return (
      <>
        {c === true ? <div className="feedback ok"><h3><span className="stamp" style={{ color: "var(--ok)" }}>CORRECT</span></h3><p>{ss.tries > 1 ? "You kept going and cracked it. " : ""}{pr.answerType === "visual" ? "That's right." : "Your answer is right."} You earned it: compare your method with another way to see it.</p></div>
          : <div className="feedback partial"><p>Your parent can read a model answer and may review your work. Use the checklist to judge your own answer honestly.</p></div>}
        {c === true ? <details className="sol"><summary>Another way to see it</summary><Prompt src={pr.solution} /></details> : null}
        <div className="feedback partial"><h3>Be honest: what did YOUR answer include?</h3><p className="small">Tick only what your own answer really did. This is how the app picks your next problems.</p><RubricBoxes ss={ss} editable />
          <div className="row"><button className="btn primary" onClick={() => confirmSave(ss)}>Save my result</button></div></div>
      </>
    );
  }
  // feedback (final)
  const sc = ss.result!.score, cls = sc >= 85 ? "ok" : sc >= 50 ? "partial" : "bad";
  const backPick = () => { ss.phase = "pick"; render(); };
  return (
    <>
      <div className={`feedback ${cls}`}><div className="row"><h3>{ss.parked ? "Paused, not finished" : sc >= 85 ? "Excellent work" : sc >= 50 ? "Good progress" : "You learned something hard today"}</h3><span className="spacer"></span><span className="xp-pop">+{ss.xp || 0} XP</span></div>
        <p>Score: <strong className="mono">{sc}/100</strong>.{ss.practice ? " Practice round: no XP, and your level stays the same." : sc < 60 && !ss.parked ? " This problem goes into your Fix-it Notebook and comes back tomorrow." : ""}</p></div>
      {ss.parked ? <div className="feedback partial"><p><strong>Saved for later.</strong> It's in your Fix-it Notebook with the hints and steps you unlocked, and it comes back tomorrow. Sleep on it: fresh eyes often see it at once.</p></div>
        : ss.correct === true ? <details className="sol"><summary>Another way to see it</summary><Prompt src={pr.solution} /></details> : null}
      {pr.funFact ? <p className="fact"><span className="label">Did you know?</span><br />{pr.funFact}</p> : null}
      <div className="row"><button className="btn primary" onClick={() => { afterProblem(); }}>{ss.practice ? "Back to My problems" : ss.mistakeId || ss.boss ? "Back to Fix-it" : "Next problem"}</button>{!ss.mistakeId && !ss.boss && !ss.practice ? <button className="btn" onClick={backPick}>Change quest</button> : null}</div>
    </>
  );
}
