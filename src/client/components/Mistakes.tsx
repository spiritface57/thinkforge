import { BANK } from "../bank";
import { SK } from "../content";
import { reviewNow } from "../logic";
import { S } from "../store";
import { dayStr } from "../util";
import { byDate, byText, matchesQuery, stableSort, thenBy, type Cmp } from "../listutil";
import type { Mistake } from "../types";
import { SUBJECT_OPTS } from "./History";
import { Prompt } from "./Html";
import { ListTools, NoMatch, useListState, withAll } from "./ListTools";

const byDue: Cmp<Mistake> = byText((m) => m.due);
const SORTS: [string, string, Cmp<Mistake>][] = [
  ["due", "Due date", byDue],
  ["new", "Newest first", thenBy(byDate((m) => m.created), byDue)],
  ["subj", "Subject", thenBy(byText((m) => m.subj), byDue)],
];

export function Mistakes() {
  const L = useListState("mistakes", { q: "", sort: "due", subj: "all", due: "all" }, {
    filters: [{ id: "subj", label: "Subject", options: SUBJECT_OPTS }, { id: "due", label: "When", options: withAll("Due any time", [["now", "Due now"], ["later", "Later"]]) }],
    sort: SORTS.map(([v, l]) => [v, l] as const),
  });
  const { s } = L;
  const t = dayStr();
  const every = Object.values(S.mistakes);
  const all = stableSort(every.filter((m) => (s.subj === "all" || m.subj === s.subj) && (s.due === "all" || (s.due === "now") === (m.due <= t))
    && matchesQuery([m.title, m.misconception], s.q)), (SORTS.find(([v]) => v === s.sort) || SORTS[0]!)[2]);
  return (
    <main>
      <div className="stack"><h1>Fix-it Notebook</h1><p className="muted">Every mistake is a clue. Each one comes back as a new twin problem after 1, then 3, then 7 days. Beat it three times and it's fixed for good.</p></div>
      {every.length ? <ListTools state={L} label="Fix-it Notebook" search="Search titles and traps" shown={all.length} total={every.length} /> : null}
      {every.length && !all.length ? <NoMatch state={L} /> : null}
      {all.length ? all.map((m) => (
        <div key={m.id} className="card stack">
          <div className="row"><span className={`chip ${m.subj}`}>{SK[m.skillId]?.name || ""}</span><span className={`chip ${m.due <= t ? "bad" : ""}`}>{m.due <= t ? "Due now" : "Due " + m.due}</span><span className="chip">{m.stage}/3 fixed</span></div>
          <h3>{m.title}</h3>{m.misconception ? <p><strong>The trap:</strong> {m.misconception}</p> : null}
          <details className="sol"><summary>The original problem</summary><Prompt src={m.prompt || BANK.byId[m.problemId]?.prompt} /><p className="small muted">No solution here: you'll crack it yourself. When you fix it, your hints and steps are waiting for you.</p></details>
          {m.due <= t ? <div className="row"><button className="btn primary" onClick={() => reviewNow(m.id)}>Fix it now</button></div> : null}
        </div>
      )) : every.length ? null : <div className="card"><h3>Nothing here yet.</h3><p className="muted">When a problem goes wrong, it lands here so you can beat it later.</p></div>}
    </main>
  );
}
