import { useState } from "react";
import { BANK } from "../bank";
import { SK, SUBJ } from "../content";
import { openProblems, openSession, practice } from "../logic";
import { S } from "../store";
import type { Attempt, Subject } from "../types";
import { Prompt } from "./Html";
import { AttemptNotes } from "./Messages";

const FILTERS: { id: Subject | "all"; label: string }[] = [
  { id: "all", label: "All" }, { id: "math", label: "Math" }, { id: "science", label: "Science" }, { id: "english", label: "English" },
];
const PAGE = 40;

/** Has the student ever solved this problem themselves (right answer, or a strong self-checked answer)? */
const solvedIt = (problemId: string) => S.attempts.some((x) => x.problemId === problemId && !x.parked && (x.correct === true || (x.correct === null && (x.parentScore ?? x.score) >= 85)));

export function AttemptCard({ a }: { a: Attempt }) {
  const pr = BANK.byId[a.problemId];
  const sc = a.parentScore ?? a.score, cls = sc >= 85 ? "ok" : sc >= 50 ? "warn" : "bad";
  const when = new Date(a.ts).toLocaleDateString("en-CA", { weekday: "short", month: "short", day: "numeric" });
  return (
    <div className="card stack">
      <div className="row">
        <span className={`chip ${a.subj}`}>{SK[a.skillId]?.name || a.subj}</span>
        <span className={`chip ${cls}`}>{sc}/100</span>
        {a.practice ? <span className="chip">Practice</span> : a.review ? <span className="chip review">Fix-it</span> : null}
        {a.boss ? <span className="chip warn">Boss</span> : null}
        <span className="spacer"></span><span className="small muted">{when}</span>
      </div>
      <h3>{a.title}</h3>
      <details className="sol"><summary>See the problem and your answer</summary>
        {pr ? <Prompt src={pr.prompt} /> : <p className="muted small">This problem is no longer in the bank.</p>}
        {pr?.svg ? <img className="diagram" alt="Diagram for the problem" src={"data:image/svg+xml;charset=utf-8," + encodeURIComponent(pr.svg)} /> : null}
        <hr style={{ border: 0, borderTop: "1px solid var(--line)" }} />
        <span className="label">Your answer</span>
        {a.final ? <p><strong>Final answer:</strong> {a.final}</p> : null}
        {a.work ? <p style={{ whiteSpace: "pre-wrap" }}>{a.work}</p> : null}
        {!a.final && !a.work ? <p className="muted small">(blank)</p> : null}
        {a.missed?.length ? <><span className="label">Checklist points you missed</span><ul>{a.missed.map((m, i) => <li key={i}>{m}</li>)}</ul></> : null}
        {pr && solvedIt(a.problemId) ? <><hr style={{ border: 0, borderTop: "1px solid var(--line)" }} /><span className="label">Another way to see it</span><Prompt src={pr.solution} /></>
          : pr ? <p className="small muted">Solve it to unlock another way to see it. Your parent can see the solution.</p> : null}
      </details>
      <AttemptNotes attemptId={a.id} />
      {pr ? <div className="row"><button className="btn" onClick={() => practice(pr.id)}>Try it again</button><span className="small muted">Practice: no XP, your level stays the same.</span></div> : null}
    </div>
  );
}

export function History() {
  const [f, setF] = useState<Subject | "all">("all");
  const [n, setN] = useState(PAGE);
  const open = openProblems();
  const list = S.attempts.filter((a) => a.problemId && (f === "all" || a.subj === f)).sort((x, y) => y.ts - x.ts);
  return (
    <main>
      <div className="stack"><h1>My problems</h1><p className="muted">Every problem you've worked on. Open one to see the question, your answer and the solution, or try it again.</p></div>
      {open.length ? (
        <section className="stack"><h2>Not finished yet</h2>
          {open.map((ss) => (
            <div key={ss.key} className="card row">
              <span className={`chip ${ss.problem!.subj}`}>{ss.practice ? "Practice" : SUBJ[ss.block].name}</span>
              <strong>{ss.problem!.title}</strong><span className="spacer"></span>
              <button className="btn primary" onClick={() => openSession(ss.key)}>Continue</button>
            </div>
          ))}
        </section>
      ) : null}
      <div className="row" role="group" aria-label="Filter by subject">
        {FILTERS.map((x) => <button key={x.id} className={`btn small ${f === x.id ? "primary" : "ghost"}`} aria-pressed={f === x.id} onClick={() => { setF(x.id); setN(PAGE); }}>{x.label}</button>)}
      </div>
      {list.length ? list.slice(0, n).map((a) => <AttemptCard key={a.id} a={a} />)
        : <div className="card"><h3>Nothing here yet.</h3><p className="muted">Problems you finish show up here, so you can look at them again.</p></div>}
      {list.length > n ? <div className="row"><button className="btn" onClick={() => setN(n + PAGE)}>Show more</button></div> : null}
    </main>
  );
}
