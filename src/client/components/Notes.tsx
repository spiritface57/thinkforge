import { COACH } from "../coach";
import { SK } from "../content";
import { byDate, matchesQuery, stableSort } from "../listutil";
import { S, prof } from "../store";
import { Prompt } from "./Html";
import { ListTools, NoMatch, useListState, withAll } from "./ListTools";
import { FromHome, useHomeInbox, useSeen } from "./Messages";

export function Notes() {
  const kid = S.role === "kid";
  const read = prof().notesRead || {};
  // Notes are marked read when the page opens; keep them counted as unread until the next visit.
  const freshCoach = useSeen(COACH.notes.filter((n) => !read[n.id]).map((n) => n.id));
  const { inbox, fresh } = useHomeInbox(kid);
  const total = COACH.notes.length + inbox.length;
  const L = useListState("notes", { q: "", sort: "new", from: "all", unread: "all" }, {
    off: total < 2,
    filters: [
      // Parents see coach notes only, so the filter has just "all" (hidden, and any stored value falls back).
      { id: "from", label: "From", options: withAll("From everyone", kid ? [["coach", "From your coach"], ["home", "From home"]] : []) },
      { id: "unread", label: "Unread", options: [["all", "Read and unread"], ["unread", "Unread only"]] },
    ],
    sort: [["new", "Newest first"], ["old", "Oldest first"]],
  });
  const { s } = L, dir = s.sort === "old" ? "asc" : "desc";
  const isNew = (id: string) => !read[id] || freshCoach.has(id);

  const notes = stableSort(COACH.notes.filter((n) => {
    if (s.from === "home" || (s.unread === "unread" && !isNew(n.id))) return false;
    const a = n.attemptId ? S.attempts.find((x) => x.id === n.attemptId) : undefined;
    return matchesQuery([n.title, n.text, n.strength, n.nextStep, a?.title], s.q);
  }), byDate((n) => n.date, dir));
  const home = stableSort(inbox.filter((n) => {
    if (s.from === "coach" || (s.unread === "unread" && !fresh.has(n.id))) return false;
    const a = n.data.attemptId ? S.attempts.find((x) => x.id === n.data.attemptId) : undefined;
    return matchesQuery([n.data.text, n.data.from, n.data.problemTitle, a?.title], s.q);
  }), byDate((n) => n.created, dir));
  const shown = notes.length + home.length;

  return (
    <main>
      <div className="stack"><h1>Coach notes</h1><p className="muted">Personal feedback on your explanations and writing. New notes arrive with each week's problems.</p></div>
      {total > 1 ? <ListTools state={L} label="Notes" search="Search notes" shown={shown} total={total} /> : null}
      {total && !shown ? <NoMatch state={L} /> : null}
      <FromHome list={home} fresh={fresh} />
      {notes.length || (!COACH.notes.length && s.from !== "home") ? <h2>From your coach</h2> : null}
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
      }) : !COACH.notes.length && s.from !== "home" ? <div className="card"><h3>No notes yet.</h3><p className="muted">Keep explaining your thinking. Your coach reads it every week.</p></div> : null}
    </main>
  );
}
