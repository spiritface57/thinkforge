import { override } from "../actions";
import { BANK } from "../bank";
import { COACH } from "../coach";
import { SK, SKILLS } from "../content";
import { inline } from "../format";
import { S } from "../store";
import { byDate, byNumber, matchesQuery, stableSort, thenBy, type Cmp } from "../listutil";
import type { Attempt } from "../types";
import { SUBJECT_OPTS, scoreOf as score } from "./History";
import { Prompt } from "./Html";
import { ListTools, NoMatch, ShowMore, useListState, withAll, type Options } from "./ListTools";
import { AttemptNotes, SendNote } from "./Messages";

const RESULTS: Options = [["all", "All results"], ["solved", "Solved correctly"], ["wrong", "Low score (under 60)"], ["stuck", "Saved for later (stuck)"], ["review", "Needs your review"], ["helped", "Used hints or steps"]];
const KINDS: Options = [["all", "All types"], ["number", "Number / short answer"], ["written", "Explain / writing"], ["visual", "Visual tools"]];
const PERIODS: Options = [["7", "Last 7 days"], ["30", "Last 30 days"], ["all", "All time"]];
const newest: Cmp<Attempt> = byDate((a) => a.ts);
const SORTS: [string, string, Cmp<Attempt>][] = [
  ["new", "Newest first", newest],
  ["old", "Oldest first", byDate((a) => a.ts, "asc")],
  ["scoreUp", "Score: low to high", thenBy(byNumber(score), newest)],
  ["scoreDown", "Score: high to low", thenBy(byNumber(score, "desc"), newest)],
  ["diff", "Hardest first", thenBy(byNumber((a) => a.diff, "desc"), newest)],
  ["help", "Most help used", thenBy(byNumber((a) => (a.hints || 0) + (a.guideDone || 0), "desc"), newest)],
];

/** Parent dashboard: every attempt with the correct answer and the full solution, with filters. */
export function ParentAttempts() {
  const L = useListState("parent-attempts", { q: "", sort: "new", subj: "all", skill: "all", res: "all", kind: "all", days: "30" }, {
    page: 20,
    // Topics follow the chosen subject; a topic from another subject falls back to "All topics".
    filters: (cur) => [
      { id: "subj", label: "Subject", options: SUBJECT_OPTS },
      { id: "skill", label: "Topic", options: withAll("All topics", SKILLS.filter((s) => cur.subj === "all" || s.s === cur.subj).map((s) => [s.id, s.name] as const)) },
      { id: "res", label: "Result", options: RESULTS },
      { id: "kind", label: "Question type", options: KINDS },
      { id: "days", label: "Period", options: PERIODS },
    ],
    sort: SORTS.map(([v, l]) => [v, l] as const),
  });
  const { subj, skill, res, kind, days, q } = L.s;
  const now = Date.now();

  const list = stableSort(S.attempts.filter((a) => {
    const pr = BANK.byId[a.problemId];
    if (subj !== "all" && a.subj !== subj) return false;
    if (skill !== "all" && a.skillId !== skill) return false;
    if (days !== "all" && now - a.ts > Number(days) * 864e5) return false;
    if (!matchesQuery([a.title, pr?.prompt], q)) return false;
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
  }), (SORTS.find(([v]) => v === L.s.sort) || SORTS[0]!)[2]);

  return (
    <section className="card stack"><h3>All attempts, with answers and solutions</h3>
      <p className="small muted">Only you see the correct answers and full solutions. Your child gets hints and guided steps instead, and sees another way to solve a problem only after solving it.</p>
      <ListTools state={L} label="Attempts" search="Search a title or word" shown={list.length} total={S.attempts.length} />
      {list.slice(0, L.limit).map((a) => {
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
      {!list.length ? S.attempts.length ? <NoMatch state={L} card={false} /> : <p className="muted">No attempts yet.</p> : null}
      <ShowMore state={L} shown={list.length} />
    </section>
  );
}
