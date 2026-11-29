import { useEffect, useState } from "react";
import { BANK } from "../bank";
import { LEVEL_NAME, SKILLS, SUBJ } from "../content";
import { IcFwd } from "../icons";
import { LEARN, loadLearn } from "../learn";
import { chooseQuest, inProgress, openSession, startBlock } from "../logic";
import { S, prof, render, toast } from "../store";
import type { Attempt, Subject } from "../types";
import { AttemptCard } from "./History";
import { cvar } from "./Html";

type Filter = "all" | "wrong" | "notyet";
let lastSubj: Subject = "math";

/** Topics: every subject and skill with its level, lessons and every question done so far, for review. */
export function Skills() {
  const p = prof();
  const [subj, setSubj] = useState<Subject>(lastSubj);
  const [sort, setSort] = useState<"order" | "weak">("order");
  const [filter, setFilter] = useState<Filter>("all");
  const [open, setOpen] = useState<string | null>(null);
  const [, setReady] = useState(LEARN.loaded);
  useEffect(() => { if (!LEARN.loaded) void loadLearn().then(() => setReady(true)); }, []);
  lastSubj = subj;

  const bySkill: Record<string, Attempt[]> = {};
  for (const a of S.attempts) if (a.problemId) (bySkill[a.skillId] ||= []).push(a);
  const skills = SKILLS.filter((s) => s.s === subj).slice();
  if (sort === "weak") skills.sort((a, b) => p.skills[a.id]!.level - p.skills[b.id]!.level);

  const practise = (skill: string) => {
    if (inProgress(S.sessions[subj])) { toast("Finish your open problem first."); openSession(subj); return; }
    startBlock(subj); chooseQuest(skill);
  };
  const lesson = (id: string) => { S.view = "learn"; S.learn = { tab: subj, lesson: id }; render(); window.scrollTo(0, 0); };

  return (
    <main>
      <div className="stack"><h1>Topics</h1><p className="muted">Every topic, from the basics to contest level. Open one to review its lessons and every question you've done. Levels go from 1 (Grade 6 core) to 5 (Olympiad).</p></div>
      <div className="row">
        <div className="subtabs" role="group" aria-label="Subject">{(["math", "science", "english"] as const).map((s) => (
          <button key={s} aria-pressed={subj === s} onClick={() => { setSubj(s); setOpen(null); }}>{SUBJ[s].short}</button>
        ))}</div>
        <span className="spacer" />
        <label className="small row" style={{ gap: 6 }}>Sort
          <select value={sort} onChange={(e) => setSort(e.target.value as "order" | "weak")}><option value="order">Course order</option><option value="weak">Weakest first</option></select></label>
      </div>
      <div className="stack">{skills.map((s) => {
        const k = p.skills[s.id]!;
        const atts = (bySkill[s.id] || []).slice().sort((a, b) => b.ts - a.ts);
        // Best result per problem (not counting practice rounds for "done").
        const best: Record<string, Attempt> = {};
        for (const a of atts) { const cur = best[a.problemId]; const sc = a.parentScore ?? a.score; if (!cur || sc > (cur.parentScore ?? cur.score)) best[a.problemId] = a; }
        const doneIds = new Set(atts.filter((a) => !a.practice).map((a) => a.problemId));
        const total = BANK.all.filter((x) => x.skillId === s.id && !x.boss).length;
        const waiting = BANK.all.filter((x) => x.skillId === s.id && !x.boss && !doneIds.has(x.id)).length;
        const mastered = Object.values(best).filter((a) => (a.parentScore ?? a.score) >= 85).length;
        const wrong = Object.values(best).filter((a) => (a.parentScore ?? a.score) < 60).length;
        const lessons = LEARN.bySkill[s.id] || [];
        const isOpen = open === s.id;
        const shown = Object.values(best).filter((a) => { const sc = a.parentScore ?? a.score; return filter === "all" || (filter === "wrong" ? sc < 60 : sc < 85); }).sort((a, b) => b.ts - a.ts);
        return (
          <section key={s.id} className="card stack" style={cvar(SUBJ[subj].c)}>
            <button className="topic-head" aria-expanded={isOpen} onClick={() => setOpen(isOpen ? null : s.id)}>
              <div style={{ minWidth: 0, flex: 1, textAlign: "left" }}>
                <div className="row" style={{ gap: 8 }}><strong>{s.name}</strong>{s.stretch ? <span className="chip">stretch</span> : null}{wrong ? <span className="chip bad">{wrong} to fix</span> : null}</div>
                <div className="small muted">{LEVEL_NAME[Math.round(k.level)]} · {doneIds.size} done · {mastered} mastered · {waiting} waiting</div>
              </div>
              <span className="meter" title={`Level ${k.level.toFixed(1)} of 5`}><i style={{ width: ((k.level - 1) / 4) * 100 + "%" }}></i></span>
              <span className="mono small">{k.level.toFixed(1)}/5</span>
              <span className={`chev ${isOpen ? "open" : ""}`} aria-hidden="true">▾</span>
            </button>
            {isOpen ? (
              <div className="stack">
                <p className="small muted">{s.d.charAt(0).toUpperCase() + s.d.slice(1)}. {total} questions in the bank so far.</p>
                <div className="row">
                  {lessons.map((l) => <button key={l.id} className="btn small" onClick={() => lesson(l.id)}>{l.level === "advanced" ? "Advanced lesson" : "Core lesson"} <IcFwd /></button>)}
                  <button className="btn small primary" onClick={() => practise(s.id)} disabled={!waiting}>{waiting ? "New question" : "All done this week"}</button>
                </div>
                {Object.keys(best).length ? (
                  <>
                    <div className="row" role="group" aria-label="Show">
                      {([["all", "All"], ["notyet", "Not mastered"], ["wrong", "Got wrong"]] as const).map(([id, label]) => (
                        <button key={id} className={`btn small ${filter === id ? "primary" : "ghost"}`} aria-pressed={filter === id} onClick={() => setFilter(id)}>{label}</button>
                      ))}
                    </div>
                    {shown.length ? shown.map((a) => <AttemptCard key={a.id} a={a} />) : <p className="small muted">Nothing here with this filter.</p>}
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
