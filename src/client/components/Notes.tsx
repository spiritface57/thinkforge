import { COACH } from "../coach";
import { SK } from "../content";
import { S, prof } from "../store";
import { Prompt } from "./Html";
import { FromHome } from "./Messages";

export function Notes() {
  const read = prof().notesRead || {};
  const notes = COACH.notes.slice().sort((a, b) => Number(b.date > a.date) - Number(b.date < a.date));
  return (
    <main>
      <div className="stack"><h1>Coach notes</h1><p className="muted">Personal feedback on your explanations and writing. New notes arrive with each week's problems.</p></div>
      {S.role === "kid" ? <FromHome /> : null}
      <h2>From your coach</h2>
      {notes.length ? notes.map((n) => {
        const a = n.attemptId ? S.attempts.find((x) => x.id === n.attemptId) : undefined;
        return (
          <article key={n.id} className="card stack" style={read[n.id] ? undefined : { borderColor: "var(--accent)" }}>
            <div className="row">{read[n.id] ? null : <span className="chip warn">New</span>}{a ? <span className={`chip ${a.subj}`}>{SK[a.skillId]?.name || ""}</span> : null}<span className="small muted mono">{n.date}</span></div>
            <h3>{n.title || (a && a.title) || "Coach note"}</h3>
            {a && a.work ? <details className="sol"><summary>What you wrote</summary><div className="box" style={{ whiteSpace: "pre-wrap" }}>{a.work}</div></details> : null}
            {n.strength ? <p><strong>What's working:</strong> {n.strength}</p> : null}
            <Prompt src={n.text} />
            {n.nextStep ? <p><strong>Try this next:</strong> {n.nextStep}</p> : null}
          </article>
        );
      }) : <div className="card"><h3>No notes yet.</h3><p className="muted">Keep explaining your thinking. Your coach reads it every week.</p></div>}
    </main>
  );
}
