import { Chess } from "chess.js";
import { useEffect, useRef, useState } from "react";
import { Bulb, Check, IcBack, IcFwd } from "../../icons";
import { LEARN } from "../../learn";
import { render, saveProfileSoon } from "../../store";
import type { CourseStep, CourseUnit } from "../../types";
import { ChessBoard } from "../ChessBoard";
import { Prompt } from "../Html";
import { arrow, chessProg, go, sanOf, sideName, uci } from "./util";

const toArrows = (a?: string[]) => (a || []).filter((m) => m && m.length >= 4).map((m) => [m.slice(0, 2), m.slice(2, 4)] as [string, string]);

export function unitProgress(u: CourseUnit): { done: number; total: number } {
  const d = chessProg().course?.[u.id] || [];
  return { done: d.length, total: u.steps.length };
}

export function UnitView({ u }: { u: CourseUnit }) {
  const pr = chessProg();
  const doneSet = new Set(pr.course?.[u.id] || []);
  const [i, setI] = useState(() => { const first = u.steps.findIndex((_, k) => !doneSet.has(k)); return first < 0 ? 0 : first; });
  const step = u.steps[i]!;
  const markDone = (k: number) => {
    const c = (pr.course ||= {}); const arr = new Set(c[u.id] || []); if (arr.has(k)) return;
    arr.add(k); c[u.id] = [...arr].sort((a, b) => a - b); saveProfileSoon(); render();
  };
  useEffect(() => { if (step.type === "explain") markDone(i); /* reading counts */ // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [i]);
  const last = i === u.steps.length - 1;
  const idx = LEARN.course.findIndex((x) => x.id === u.id), next = LEARN.course[idx + 1];
  const allDone = u.steps.every((_, k) => (pr.course?.[u.id] || []).includes(k));

  return (
    <main>
      <div className="crumbs"><button className="btn ghost small" onClick={() => go({ ctab: "course" })}><IcBack /> Course</button><span className="chip">{u.category}</span><span className={`chip ${u.level === "advanced" ? "warn" : ""}`}>{u.level}</span><span className="small muted">{u.minutes} min</span></div>
      <div className="stack"><h1>{u.title}</h1>{i === 0 ? <Prompt src={u.intro} /> : null}</div>
      <div className="step-dots" aria-label={`Step ${i + 1} of ${u.steps.length}`}>{u.steps.map((s, k) => (
        <i key={k} className={k === i ? "cur" : (pr.course?.[u.id] || []).includes(k) ? "on" : ""} title={`${k + 1}. ${s.type === "move" ? "Practice" : "Lesson"}`} />
      ))}</div>
      {step.type === "move" ? <MoveStep key={u.id + i} step={step} onSolved={() => markDone(i)} /> : <ExplainStep step={step} />}
      <div className="row">
        <button className="btn" onClick={() => { setI(Math.max(0, i - 1)); window.scrollTo(0, 0); }} disabled={i === 0}><IcBack /> Back</button>
        {!last ? <button className="btn primary" onClick={() => { setI(i + 1); window.scrollTo(0, 0); }}>Next <IcFwd /></button> : null}
        <span className="small muted">Step {i + 1} of {u.steps.length}</span>
      </div>
      {last ? (
        <section className="card stack"><span className="label">Remember</span><Prompt src={u.summary} />
          {allDone ? <span className="done-tick"><Check />Unit complete</span> : <p className="small muted">Finish every practice position to complete the unit.</p>}
          {next ? <div className="row"><button className="btn primary" onClick={() => go({ unit: next.id })}>Next unit: {next.title} <IcFwd /></button></div> : null}
        </section>
      ) : null}
    </main>
  );
}

function ExplainStep({ step }: { step: CourseStep }) {
  let orient: "w" | "b" = step.orientation || "w";
  if (!step.orientation && step.fen) orient = "w";
  return (
    <div className={step.fen ? "chess-layout" : ""}>
      {step.fen ? <div className="stack"><ChessBoard fen={step.fen} orientation={orient} arrows={toArrows(step.arrows)} marks={step.highlight} />
        <p className="small muted">{sideName(new Chess(step.fen).turn())} to move</p></div> : null}
      <article className="card stack"><Prompt src={step.text} /></article>
    </div>
  );
}

function MoveStep({ step, onSolved }: { step: CourseStep; onSolved: () => void }) {
  const fen = step.fen!;
  const side = useRef(new Chess(fen).turn()).current;
  const ok = new Set([step.best!, ...(step.alsoOk || [])]);
  const [state, setState] = useState<"play" | "right" | "shown">("play");
  const [played, setPlayed] = useState<string | null>(null);
  const [wrong, setWrong] = useState<{ fen: string; san: string } | null>(null);
  const [hint, setHint] = useState(false);
  const [flash, setFlash] = useState<"ok" | "bad" | null>(null);
  const t = useRef<ReturnType<typeof setTimeout>>();
  useEffect(() => () => clearTimeout(t.current), []);
  const onMove = (from: string, to: string, promotion?: string) => {
    if (state !== "play" || wrong) return;
    const g = new Chess(fen); let mv; try { mv = g.move({ from, to, promotion: promotion || "q" }); } catch { return; }
    const u = uci(mv);
    if (ok.has(u) || ok.has(u.slice(0, 4))) { setPlayed(u); setState("right"); setFlash("ok"); onSolved(); return; }
    setWrong({ fen: g.fen(), san: mv.san }); setFlash("bad");
    clearTimeout(t.current); t.current = setTimeout(() => { setWrong(null); setFlash(null); }, 1000);
  };
  const boardFen = wrong ? wrong.fen : played ? (() => { const g = new Chess(fen); g.move({ from: played.slice(0, 2), to: played.slice(2, 4), promotion: played[4] }); return g.fen(); })() : fen;
  return (
    <div className="chess-layout">
      <div className="stack">
        <ChessBoard fen={boardFen} orientation={side} interactive={state === "play" && !wrong} onMove={onMove} flash={flash}
          lastMove={played ? [played.slice(0, 2), played.slice(2, 4)] : null}
          hint={hint && state === "play" ? step.best!.slice(0, 2) : null} arrows={state === "shown" ? arrow(step.best) : []} />
      </div>
      <div className="stack">
        <span className="label">Your turn · {sideName(side)} to move</span>
        <Prompt src={step.text} />
        {wrong ? <div className="status bad" role="status">{wrong.san} isn't it. Look again.</div> : null}
        {state === "play" ? (
          <>
            {hint && step.hint ? <div className="hint"><b>Hint:</b> {step.hint}</div> : null}
            <div className="row">
              {!hint ? <button className="btn" onClick={() => setHint(true)}><Bulb /> Hint</button> : null}
              <button className="btn ghost" onClick={() => setState("shown")}>Show answer</button>
            </div>
          </>
        ) : (
          <div className="card stack" style={{ background: "var(--card-2)" }}>
            <div className={`status ${state === "right" ? "ok" : "info"}`}>{state === "right" ? `Yes! ${sanOf(fen, played!)} is right.` : `The answer is ${sanOf(fen, step.best!)} (green arrow).`}</div>
            {step.explain ? <Prompt src={step.explain} /> : null}
            {state === "shown" ? <div className="row"><button className="btn" onClick={() => { setState("play"); setHint(false); }}>Try it myself</button></div> : null}
          </div>
        )}
      </div>
    </div>
  );
}
