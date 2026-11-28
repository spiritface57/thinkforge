import { BANK } from "../bank";
import { SK } from "../content";
import { reviewNow } from "../logic";
import { S } from "../store";
import { dayStr } from "../util";
import { Prompt } from "./Html";

export function Mistakes() {
  const all = Object.values(S.mistakes).sort((a, b) => (a.due < b.due ? -1 : 1)); const t = dayStr();
  return (
    <main>
      <div className="stack"><h1>Fix-it Notebook</h1><p className="muted">Every mistake is a clue. Each one comes back as a new twin problem after 1, then 3, then 7 days. Beat it three times and it's fixed for good.</p></div>
      {all.length ? all.map((m) => (
        <div key={m.id} className="card stack">
          <div className="row"><span className={`chip ${m.subj}`}>{SK[m.skillId]?.name || ""}</span><span className={`chip ${m.due <= t ? "bad" : ""}`}>{m.due <= t ? "Due now" : "Due " + m.due}</span><span className="chip">{m.stage}/3 fixed</span></div>
          <h3>{m.title}</h3>{m.misconception ? <p><strong>The trap:</strong> {m.misconception}</p> : null}
          <details className="sol"><summary>Original problem and solution</summary><Prompt src={m.prompt || BANK.byId[m.problemId]?.prompt} /><hr style={{ border: 0, borderTop: "1px solid var(--line)" }} /><Prompt src={m.solution || BANK.byId[m.problemId]?.solution} /></details>
          {m.due <= t ? <div className="row"><button className="btn primary" onClick={() => reviewNow(m.id)}>Fix it now</button></div> : null}
        </div>
      )) : <div className="card"><h3>Nothing here yet.</h3><p className="muted">When a problem goes wrong, it lands here so you can beat it later.</p></div>}
    </main>
  );
}
