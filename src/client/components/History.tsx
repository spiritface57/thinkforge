import { BANK } from "../bank";
import { SK, SUBJ } from "../content";
import { openProblems, openSession, practice } from "../logic";
import { S } from "../store";
import type { Attempt } from "../types";
import { Prompt } from "./Html";
import { byDate, byNumber, byText, matchesQuery, stableSort, thenBy, type Cmp } from "../listutil";
import { AttemptNotes } from "./Messages";
import { ListTools, NoMatch, ShowMore, useListState, withAll, type Options } from "./ListTools";

export const SUBJECT_OPTS: Options = withAll("All subjects", [["math", "Math"], ["science", "Science"], ["english", "English"]]);
const RESULT_OPTS: Options = withAll("All results", [["solved", "Solved"], ["notyet", "Not solved yet"], ["parked", "Saved for later"], ["practice", "Practice"]]);
const newest: Cmp<Attempt> = byDate((a) => a.ts);
export const scoreOf = (a: Attempt): number => a.parentScore ?? a.score;
const SORTS: [string, string, Cmp<Attempt>][] = [
  ["new", "Newest first", newest],
  ["old", "Oldest first", byDate((a) => a.ts, "asc")],
  ["scoreUp", "Score: low to high", thenBy(byNumber(scoreOf), newest)],
  ["scoreDown", "Score: high to low", thenBy(byNumber(scoreOf, "desc"), newest)],
  ["title", "Title A–Z", thenBy(byText((a) => a.title), newest)],
  ["diff", "Hardest first", thenBy(byNumber((a) => a.diff, "desc"), newest)],
];
const PAGE = 40;
/** A right answer, or a strong self-checked one, and not saved for later. */
export const isSolved = (a: Attempt): boolean => !a.parked && (a.correct === true || (a.correct === null && scoreOf(a) >= 85));

/** Has the student ever solved this problem themselves (right answer, or a strong self-checked answer)? */
const solvedIt = (problemId: string) => S.attempts.some((x) => x.problemId === problemId && isSolved(x));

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
  const L = useListState("history", { q: "", sort: "new", subj: "all", res: "all" }, {
    page: PAGE,
    filters: [{ id: "subj", label: "Subject", options: SUBJECT_OPTS }, { id: "res", label: "Result", options: RESULT_OPTS }],
    sort: SORTS.map(([v, l]) => [v, l] as const),
  });
  const { s } = L;
  const open = openProblems();
  const all = S.attempts.filter((a) => a.problemId);
  const list = stableSort(all.filter((a) => {
    if (s.subj !== "all" && a.subj !== s.subj) return false;
    if (s.res === "solved" && !isSolved(a)) return false;
    if (s.res === "notyet" && (a.parked || isSolved(a))) return false;
    if (s.res === "parked" && !a.parked) return false;
    if (s.res === "practice" && !a.practice) return false;
    return matchesQuery([a.title, BANK.byId[a.problemId]?.prompt], s.q);
  }), (SORTS.find(([v]) => v === s.sort) || SORTS[0]!)[2]);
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
      {all.length ? <ListTools state={L} label="My problems" search="Search titles and questions" shown={list.length} total={all.length} /> : null}
      {list.length ? list.slice(0, L.limit).map((a) => <AttemptCard key={a.id} a={a} />)
        : all.length ? <NoMatch state={L} />
          : <div className="card"><h3>Nothing here yet.</h3><p className="muted">Problems you finish show up here, so you can look at them again.</p></div>}
      <ShowMore state={L} shown={list.length} />
    </main>
  );
}
