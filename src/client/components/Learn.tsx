import { useEffect, useState } from "react";
import { chooseQuest, inProgress, openSession, startBlock } from "../logic";
import { SK, SKILLS } from "../content";
import { Check, IcBack, IcChess, IcFwd, IcLearn } from "../icons";
import { LEARN, loadLearn } from "../learn";
import { S, prof, render, saveProfileSoon, toast } from "../store";
import type { Lesson } from "../types";
import { UnitView } from "./chess/Course";
import { EndgameView } from "./chess/Endgame";
import { ClassicPuzzle, ChessHub, RatedView, TipView } from "./chess/Hub";
import { OpeningView } from "./chess/Openings";
import { PlayView } from "./chess/Play";
import { Loading, Prompt } from "./Html";
import { StumpStudent } from "./Stump";
import { myTurnGames } from "../duel";

type Tab = typeof S.learn.tab;
const TABS: { id: Tab; label: string }[] = [
  { id: "math", label: "Math" }, { id: "science", label: "Science" }, { id: "english", label: "English" }, { id: "chess", label: "Chess" }, { id: "stump", label: "Stump the parent" },
];
const go = (patch: Partial<typeof S.learn>) => { S.learn = { tab: S.learn.tab, ...patch }; render(); window.scrollTo(0, 0); };

export function Learn() {
  const [, setReady] = useState(LEARN.loaded);
  useEffect(() => { if (!LEARN.loaded) void loadLearn().then(() => setReady(true)); }, []);
  if (!LEARN.loaded) return <main><Loading><p>Opening the library…</p></Loading></main>;
  const L = S.learn, turns = myTurnGames().length;
  if (L.lesson) { const l = LEARN.lessons.find((x) => x.id === L.lesson); if (l) return <LessonView l={l} />; }
  if (L.puzzle) { const p = LEARN.puzzles.find((x) => x.id === L.puzzle); if (p) return <ClassicPuzzle key={p.id} p={p} />; }
  if (L.tip) { const t = LEARN.tips.find((x) => x.id === L.tip); if (t) return <TipView id={t.id} />; }
  if (L.play) return <PlayView />;
  if (L.rated) return <RatedView />;
  if (L.unit) { const u = LEARN.course.find((x) => x.id === L.unit); if (u) return <UnitView key={u.id} u={u} />; }
  if (L.endgame) { const e = LEARN.endgames.find((x) => x.id === L.endgame); if (e) return <EndgameView key={e.id} e={e} />; }
  if (L.opening) { const o = LEARN.openings.find((x) => x.id === L.opening); if (o) return <OpeningView key={o.id} o={o} />; }
  return (
    <main>
      <div className="stack"><h1>Learn</h1><p className="muted">Short lessons for every skill in the app, from the core idea to contest-level tricks. Plus a full chess school: play the computer, a course, puzzles, endgames and openings.</p></div>
      <div className="subtabs" role="group" aria-label="Subject">
        {TABS.map((t) => <button key={t.id} aria-pressed={L.tab === t.id} onClick={() => go({ tab: t.id })}>{t.id === "chess" ? <IcChess /> : null}{t.label}{t.id === "chess" && turns ? <span className="dot-n" aria-label={`your move in ${turns} family game${turns > 1 ? "s" : ""}`}>{turns}</span> : null}</button>)}
      </div>
      {L.tab === "chess" ? <ChessHub /> : L.tab === "stump" ? <StumpStudent /> : <LessonList subj={L.tab} />}
    </main>
  );
}

/* ---------------- lessons ---------------- */
function LessonList({ subj }: { subj: Exclude<Tab, "chess" | "stump"> }) {
  const learned = prof().learned || {};
  const skills = SKILLS.filter((s) => s.s === subj);
  if (!LEARN.lessons.length) return <div className="card"><h3>No lessons yet.</h3><p className="muted">Lessons arrive with the next update.</p></div>;
  return (
    <>{skills.map((s) => {
      const ls = LEARN.bySkill[s.id] || []; if (!ls.length) return null;
      return (
        <section key={s.id} className="stack">
          <div className="row"><h2>{s.name}</h2>{s.stretch ? <span className="chip">stretch</span> : null}</div>
          <div className="grid g2">{ls.map((l) => (
            <button key={l.id} className="card lesson-card" onClick={() => go({ lesson: l.id })}>
              <div className="row"><span className={`chip ${l.level === "advanced" ? "warn" : subj}`}>{l.level === "advanced" ? "Advanced" : "Core"}</span><span className="small muted">{l.minutes} min</span>
                <span className="spacer" />{learned[l.id] ? <span className="done-tick"><Check />Learned</span> : null}</div>
              <h3>{l.title}</h3><span className="small muted">{l.summary}</span>
            </button>
          ))}</div>
        </section>
      );
    })}</>
  );
}

function LessonView({ l }: { l: Lesson }) {
  const [shown, setShown] = useState<Record<number, boolean>>({});
  const p = prof(); const done = !!(p.learned || {})[l.id];
  const sk = SK[l.skill]; const subj = sk?.s || "math";
  const sib = (LEARN.bySkill[l.skill] || []).filter((x) => x.id !== l.id);
  const mark = () => { p.learned = p.learned || {}; if (done) delete p.learned[l.id]; else p.learned[l.id] = Date.now(); saveProfileSoon(); render(); };
  const practise = () => {
    if (inProgress(S.sessions[subj])) { toast("Finish your open problem first."); openSession(subj); return; }
    startBlock(subj); chooseQuest(l.skill);
  };
  return (
    <main>
      <div className="crumbs"><button className="btn ghost small" onClick={() => go({ tab: subj })}><IcBack /> Learn</button>
        <span className={`chip ${subj}`}>{sk?.name}</span><span className={`chip ${l.level === "advanced" ? "warn" : ""}`}>{l.level === "advanced" ? "Advanced" : "Core"}</span><span className="small muted">{l.minutes} min read</span></div>
      <article className="card stack" style={{ gap: 18 }}>
        <div className="stack"><h1>{l.title}</h1><p className="muted">{l.summary}</p></div>
        {l.sections.map((s, i) => <section key={i} className="lesson-sec"><h3>{s.heading}</h3><Prompt src={s.body} /></section>)}
        {l.diagramSvg ? <img className="diagram" alt={"Diagram for " + l.title} src={"data:image/svg+xml;charset=utf-8," + encodeURIComponent(l.diagramSvg)} /> : null}
      </article>
      {l.checks.length ? (
        <section className="card stack"><h2>Check yourself</h2><p className="small muted">Answer in your head or on paper first, then look.</p>
          {l.checks.map((c, i) => (
            <div key={i} className="check-item"><div><strong>{i + 1}.</strong> <span>{c.q}</span></div>
              {shown[i] ? <Prompt src={c.a} /> : <div><button className="btn small" onClick={() => setShown({ ...shown, [i]: true })}>Show answer</button></div>}
            </div>
          ))}
        </section>
      ) : null}
      <div className="row">
        <button className={`btn ${done ? "" : "primary"}`} onClick={mark}>{done ? "Marked as learned ✓" : "I've got it"}</button>
        <button className="btn" onClick={practise}>Practise this skill</button>
        {sib.map((x) => <button key={x.id} className="btn ghost" onClick={() => go({ lesson: x.id })}>{x.level === "advanced" ? "Next: advanced lesson" : "Back to the core lesson"} <IcFwd /></button>)}
      </div>
    </main>
  );
}

export { IcLearn };
