import { useState } from "react";
import { override } from "../actions";
import { BANK } from "../bank";
import { COACH } from "../coach";
import { SK, SKILLS } from "../content";
import { inline } from "../format";
import { S } from "../store";
import type { Attempt, Subject } from "../types";
import { Prompt } from "./Html";
import { AttemptNotes, SendNote } from "./Messages";

type Result = "all" | "solved" | "wrong" | "stuck" | "review" | "helped";
type Kind = "all" | "number" | "written" | "visual";
const RESULTS: [Result, string][] = [["all", "All results"], ["solved", "Solved correctly"], ["wrong", "Low score (under 60)"], ["stuck", "Saved for later (stuck)"], ["review", "Needs your review"], ["helped", "Used hints or steps"]];
const KINDS: [Kind, string][] = [["all", "All types"], ["number", "Number / short answer"], ["written", "Explain / writing"], ["visual", "Visual tools"]];
const score = (a: Attempt) => a.parentScore ?? a.score;

/** Parent dashboard: every attempt with the correct answer and the full solution, with filters. */
export function ParentAttempts() {
  const [subj, setSubj] = useState<Subject | "all">("all");
  const [skill, setSkill] = useState("all");
  const [res, setRes] = useState<Result>("all");
  const [kind, setKind] = useState<Kind>("all");
  const [days, setDays] = useState<"7" | "30" | "all">("30");
  const [text, setText] = useState("");
  const [n, setN] = useState(20);
  const now = Date.now();

  const list = S.attempts.filter((a) => {
    const pr = BANK.byId[a.problemId];
    if (subj !== "all" && a.subj !== subj) return false;
    if (skill !== "all" && a.skillId !== skill) return false;
    if (days !== "all" && now - a.ts > Number(days) * 864e5) return false;
    if (text.trim() && !(a.title + " " + (pr?.prompt || "")).toLowerCase().includes(text.trim().toLowerCase())) return false;
    const t = pr?.answerType;
    if (kind === "number" && !(t === "number" || t === "short")) return false;
    if (kind === "written" && !(t === "explain" || t === "writing")) return false;
    if (kind === "visual" && !pr?.visual) return false;
    switch (res) {
      case "solved": return a.correct === true || (a.correct === null && score(a) >= 85 && !a.parked);
      case "wrong": return score(a) < 60;
      case "stuck": return !!a.parked;
      case "review": return a.correct === null && a.parentScore == null && !a.parked;
      case "helped": return (a.hints || 0) > 0 || (a.steps || 0) > 0;
      default: return true;
    }
  });
  const skills = SKILLS.filter((s) => subj === "all" || s.s === subj);

  return (
    <section className="card stack"><h3>All attempts, with answers and solutions</h3>
      <p className="small muted">Only you see the correct answers and full solutions. Your child gets hints and guided steps instead, and sees another way to solve a problem only after solving it.</p>
      <div className="filters">
        <select aria-label="Subject" value={subj} onChange={(e) => { setSubj(e.target.value as Subject | "all"); setSkill("all"); setN(20); }}>
          <option value="all">All subjects</option><option value="math">Math</option><option value="science">Science</option><option value="english">English</option></select>
        <select aria-label="Topic" value={skill} onChange={(e) => { setSkill(e.target.value); setN(20); }}>
          <option value="all">All topics</option>{skills.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</select>
        <select aria-label="Result" value={res} onChange={(e) => { setRes(e.target.value as Result); setN(20); }}>{RESULTS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>
        <select aria-label="Question type" value={kind} onChange={(e) => { setKind(e.target.value as Kind); setN(20); }}>{KINDS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>
        <select aria-label="Period" value={days} onChange={(e) => { setDays(e.target.value as "7" | "30" | "all"); setN(20); }}><option value="7">Last 7 days</option><option value="30">Last 30 days</option><option value="all">All time</option></select>
        <input type="search" aria-label="Search" placeholder="Search a title or word" value={text} onChange={(e) => { setText(e.target.value); setN(20); }} />
      </div>
      <p className="small muted">{list.length} attempt{list.length === 1 ? "" : "s"}</p>
      {list.slice(0, n).map((a) => {
        const pr = BANK.byId[a.problemId], sc = score(a);
        return (
          <details key={a.id} className="att"><summary><span className={`chip ${a.subj}`}>{SK[a.skillId]?.name || a.skillId}</span><span>{a.title}</span>{a.parked ? <span className="chip warn">stuck</span> : null}<span className="spacer"></span><span className={`chip ${sc >= 85 ? "ok" : sc >= 50 ? "warn" : "bad"} mono`}>{sc}</span><span className="small muted mono">{a.day}</span></summary>
            <div className="body">
              <div className="small muted">Level {a.diff} · tries {a.tries} · hints {(a.hints || 0) - (a.steps || 0)} · guide steps {a.guideDone || 0}{a.boss ? " · Boss" : ""}{a.review ? " · review" : ""}{a.practice ? " · practice" : ""}{a.parentScore != null ? " · you reviewed it" : ""}</div>
              <span className="label">Question</span>
              {pr ? <Prompt src={pr.prompt} /> : <p className="muted small">This question is no longer in the bank.</p>}
              {pr?.svg ? <img className="diagram" alt="Diagram for the problem" src={"data:image/svg+xml;charset=utf-8," + encodeURIComponent(pr.svg)} /> : null}
              <span className="label">Your child's answer</span>
              {a.final ? <div><strong>Answer:</strong> {a.final}</div> : null}<div className="box">{a.work || "(no written work)"}</div>
              {a.missed && a.missed.length ? <div className="small"><strong>Self-check missed:</strong> {a.missed.join(" · ")}</div> : null}
              {a.correct === false && !a.parked ? <div className="small"><strong>Not solved correctly.</strong></div> : null}
              {pr ? <>
                {pr.finalAnswer ? <div className="status info"><strong>Correct answer:</strong> {pr.finalAnswer}</div> : null}
                <details className="sol"><summary>Full solution</summary><Prompt src={pr.solution} /></details>
                {pr.guide.length ? <details className="sol"><summary>The step-by-step guide your child can open{a.guideDone ? ` (answered ${a.guideDone} of ${pr.guide.length})` : ""}</summary><ol className="small">{pr.guide.map((g, i) => <li key={i}><span dangerouslySetInnerHTML={{ __html: inline(g.ask) }} />{g.answer ? <> <strong>→ {g.answer}</strong></> : null}</li>)}</ol></details> : null}
                {pr.hints.length ? <details className="sol"><summary>The hints your child can unlock</summary><ol className="small">{pr.hints.map((h, i) => <li key={i} dangerouslySetInnerHTML={{ __html: inline(h) }} />)}</ol></details> : null}
              </> : null}
              {COACH.byAttempt[a.id] ? <div className="hint" dangerouslySetInnerHTML={{ __html: "<b>Coach:</b> " + inline(COACH.byAttempt[a.id]!.text) }} /> : null}
              <div className="row"><span className="small muted">Your review:</span>
                <button className="btn small" onClick={() => override(a.id, 100)}>Full</button>
                <button className="btn small" onClick={() => override(a.id, 60)}>Partial</button>
                <button className="btn small" onClick={() => override(a.id, 20)}>Wrong</button>
                {a.parentScore != null ? <span className="chip ok">Reviewed: {a.parentScore}</span> : null}{a.coachScore != null ? <span className="chip">Coach score: {a.coachScore}</span> : null}</div>
              <AttemptNotes attemptId={a.id} />
              {S.as ? <SendNote to={S.as} attemptId={a.id} problemTitle={a.title} /> : null}
            </div></details>
        );
      })}
      {!list.length ? <p className="muted">No attempts match these filters.</p> : null}
      {list.length > n ? <div className="row"><button className="btn" onClick={() => setN(n + 20)}>Show more</button></div> : null}
    </section>
  );
}
