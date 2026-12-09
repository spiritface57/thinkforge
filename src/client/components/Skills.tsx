import { useEffect, useState } from "react";
import { BANK } from "../bank";
import { LEVEL_NAME, SKILLS, SUBJ } from "../content";
import { IcFwd } from "../icons";
import { LEARN, loadLearn } from "../learn";
import { practiseSkill } from "../logic";
import { S, prof, render } from "../store";
import { byDate, byNumber, byText, matchesQuery, stableSort, thenBy, type Cmp } from "../listutil";
import type { Attempt, SkillDef, Subject } from "../types";
import { AttemptCard, scoreOf } from "./History";
import { cvar } from "./Html";
import { ListTools, NoMatch, useListState, withAll } from "./ListTools";
import { WorldMap } from "./WorldMap";

let lastSubj: Subject = "math";

interface TopicRow {
  s: SkillDef; level: number; order: number;
  /** Best attempt per problem, newest first. */
  best: Attempt[];
  done: number; total: number; waiting: number; mastered: number; wrong: number;
  status: "notstarted" | "progress" | "mastered";
}
const STATUS_OPTS = withAll("Any status", [["fix", "To fix"], ["notstarted", "Not started"], ["progress", "In progress"], ["mastered", "Mastered"]]);
const byOrder: Cmp<TopicRow> = byNumber((r) => r.order);
const TOPIC_SORTS: [string, string, Cmp<TopicRow>][] = [
  ["order", "Course order", byOrder],
  ["weak", "Weakest first", thenBy(byNumber((r) => r.level), byOrder)],
  ["strong", "Strongest first", thenBy(byNumber((r) => r.level, "desc"), byOrder)],
  ["waiting", "Most questions waiting", thenBy(byNumber((r) => r.waiting, "desc"), byOrder)],
  ["az", "A–Z", byText((r) => r.s.name)],
];
const Q_SORTS: [string, string, Cmp<Attempt>][] = [
  ["new", "Newest first", byDate((a) => a.ts)],
  ["scoreUp", "Score: low to high", thenBy(byNumber(scoreOf), byDate((a) => a.ts))],
  ["scoreDown", "Score: high to low", thenBy(byNumber(scoreOf, "desc"), byDate((a) => a.ts))],
];
const pick = <T,>(xs: [string, string, Cmp<T>][], v: string): Cmp<T> => (xs.find(([k]) => k === v) || xs[0]!)[2];
const opts = <T,>(xs: [string, string, Cmp<T>][]) => xs.map(([v, l]) => [v, l] as const);

function topicRow(s: SkillDef, order: number, level: number, atts: Attempt[]): TopicRow {
  // Best result per problem (not counting practice rounds for "done").
  const best: Record<string, Attempt> = {};
  for (const a of atts) { const cur = best[a.problemId]; if (!cur || scoreOf(a) > scoreOf(cur)) best[a.problemId] = a; }
  const doneIds = new Set(atts.filter((a) => !a.practice).map((a) => a.problemId));
  const bank = BANK.all.filter((x) => x.skillId === s.id && !x.boss);
  const waiting = bank.filter((x) => !doneIds.has(x.id)).length;
  const bs = stableSort(Object.values(best), byDate((a) => a.ts));
  const mastered = bs.filter((a) => scoreOf(a) >= 85).length, wrong = bs.filter((a) => scoreOf(a) < 60).length;
  // Mastered: every question in the bank done, and every best result at 85 or more.
  const status = !bs.length ? "notstarted" : !waiting && mastered === bs.length ? "mastered" : "progress";
  return { s, level, order, best: bs, done: doneIds.size, total: bank.length, waiting, mastered, wrong, status };
}

/** Topics: every subject and skill with its level, lessons and every question done so far, for review. */
export function Skills() {
  const p = prof();
  const [subj, setSubj] = useState<Subject>(lastSubj);
  const [open, setOpen] = useState<string | null>(null);
  const L = useListState("topics", { q: "", sort: "order", status: "all" }, {
    filters: [{ id: "status", label: "Status", options: STATUS_OPTS }], sort: opts(TOPIC_SORTS),
  });
  const QL = useListState("topic-questions", { q: "", sort: "new", show: "all" }, {
    filters: [{ id: "show", label: "Show", options: [["all", "All questions"], ["notyet", "Not mastered"], ["wrong", "Got wrong"]] }], sort: opts(Q_SORTS),
  });
  const [, setReady] = useState(LEARN.loaded);
  useEffect(() => { if (!LEARN.loaded) void loadLearn().then(() => setReady(true)); }, []);
  lastSubj = subj;

  const bySkill: Record<string, Attempt[]> = {};
  for (const a of S.attempts) if (a.problemId) (bySkill[a.skillId] ||= []).push(a);
  const rows = SKILLS.filter((s) => s.s === subj).map((s, i) => topicRow(s, i, p.skills[s.id]!.level, bySkill[s.id] || []));
  const st = L.s.status;
  const shownRows = stableSort(rows.filter((r) => (st === "all" || (st === "fix" ? r.wrong > 0 : r.status === st)) && matchesQuery([r.s.name, r.s.d], L.s.q)), pick(TOPIC_SORTS, L.s.sort));

  const practise = (skill: string) => practiseSkill(skill);
  const lesson = (id: string) => { S.view = "learn"; S.learn = { tab: subj, lesson: id }; render(); window.scrollTo(0, 0); };

  return (
    <main>
      <div className="stack"><h1>Topics</h1><p className="muted">Every topic, from the basics to contest level, as a world to explore. Win medals on the map, or open a topic below to review its lessons and every question you've done. Levels go from 1 (Grade 6 core) to 5 (Olympiad).</p></div>
      <WorldMap />
      <h2 style={{ marginTop: 8 }}>All topics</h2>
      <div className="subtabs" role="group" aria-label="Subject">{(["math", "science", "english"] as const).map((s) => (
        <button key={s} aria-pressed={subj === s} onClick={() => { setSubj(s); setOpen(null); }}>{SUBJ[s].short}</button>
      ))}</div>
      <ListTools state={L} label="Topics" search="Search topics" shown={shownRows.length} total={rows.length} />
      {!shownRows.length ? <NoMatch state={L} /> : null}
      <div className="stack">{shownRows.map(({ s, level, best, done, total, waiting, mastered, wrong }) => {
        const lessons = LEARN.bySkill[s.id] || [];
        const isOpen = open === s.id;
        const qf = QL.s.show;
        const shown = stableSort(best.filter((a) => qf === "all" || (qf === "wrong" ? scoreOf(a) < 60 : scoreOf(a) < 85)), pick(Q_SORTS, QL.s.sort));
        return (
          <section key={s.id} className="card stack" style={cvar(SUBJ[subj].c)}>
            <button className="topic-head" aria-expanded={isOpen} onClick={() => setOpen(isOpen ? null : s.id)}>
              <div style={{ minWidth: 0, flex: 1, textAlign: "left" }}>
                <div className="row" style={{ gap: 8 }}><strong>{s.name}</strong>{s.stretch ? <span className="chip">stretch</span> : null}{wrong ? <span className="chip bad">{wrong} to fix</span> : null}</div>
                <div className="small muted">{LEVEL_NAME[Math.round(level)]} · {done} done · {mastered} mastered · {waiting} waiting</div>
              </div>
              <span className="meter" title={`Level ${level.toFixed(1)} of 5`}><i style={{ width: ((level - 1) / 4) * 100 + "%" }}></i></span>
              <span className="mono small">{level.toFixed(1)}/5</span>
              <span className={`chev ${isOpen ? "open" : ""}`} aria-hidden="true">▾</span>
            </button>
            {isOpen ? (
              <div className="stack">
                <p className="small muted">{s.d.charAt(0).toUpperCase() + s.d.slice(1)}. {total} questions in the bank so far.</p>
                <div className="row">
                  {lessons.map((l) => <button key={l.id} className="btn small" onClick={() => lesson(l.id)}>{l.level === "advanced" ? "Advanced lesson" : "Core lesson"} <IcFwd /></button>)}
                  <button className="btn small primary" onClick={() => practise(s.id)} disabled={!waiting}>{waiting ? "New question" : "All done this week"}</button>
                </div>
                {best.length ? (
                  <>
                    <ListTools state={QL} label={`${s.name} questions`} shown={shown.length} total={best.length} />
                    {shown.length ? shown.map((a) => <AttemptCard key={a.id} a={a} />) : <NoMatch state={QL} card={false} />}
                  </>
                ) : <p className="small muted">No questions done in this topic yet. Read the core lesson, then try a new question.</p>}
              </div>
            ) : null}
          </section>
        );
      })}</div>
    </main>
  );
}
