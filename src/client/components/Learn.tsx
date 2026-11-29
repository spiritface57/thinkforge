import { Chess } from "chess.js";
import { useEffect, useRef, useState } from "react";
import { chooseQuest, inProgress, openSession, startBlock } from "../logic";
import { SK, SKILLS } from "../content";
import { Bulb, Check, IcBack, IcChess, IcFlip, IcFwd, IcLearn, IcUndo } from "../icons";
import { LEARN, loadLearn } from "../learn";
import { S, prof, render, saveProfileSoon, toast } from "../store";
import type { ChessPuzzle, Lesson } from "../types";
import { ChessBoard } from "./ChessBoard";
import { Loading, Prompt } from "./Html";

type Tab = typeof S.learn.tab;
const TABS: { id: Tab; label: string }[] = [
  { id: "math", label: "Math" }, { id: "science", label: "Science" }, { id: "english", label: "English" }, { id: "chess", label: "Chess" },
];
const go = (patch: Partial<typeof S.learn>) => { S.learn = { tab: S.learn.tab, ...patch }; render(); window.scrollTo(0, 0); };

export function Learn() {
  const [, setReady] = useState(LEARN.loaded);
  useEffect(() => { if (!LEARN.loaded) void loadLearn().then(() => setReady(true)); }, []);
  if (!LEARN.loaded) return <main><Loading><p>Opening the library…</p></Loading></main>;
  const L = S.learn;
  if (L.lesson) { const l = LEARN.lessons.find((x) => x.id === L.lesson); if (l) return <LessonView l={l} />; }
  if (L.puzzle) { const p = LEARN.puzzles.find((x) => x.id === L.puzzle); if (p) return <PuzzleView key={p.id} p={p} />; }
  if (L.tip) { const t = LEARN.tips.find((x) => x.id === L.tip); if (t) return <TipView id={t.id} />; }
  return (
    <main>
      <div className="stack"><h1>Learn</h1><p className="muted">Short lessons for every skill in the app, from the core idea to contest-level tricks. Plus chess: tactics puzzles and advanced strategy.</p></div>
      <div className="subtabs" role="group" aria-label="Subject">
        {TABS.map((t) => <button key={t.id} aria-pressed={L.tab === t.id} onClick={() => go({ tab: t.id })}>{t.id === "chess" ? <IcChess /> : null}{t.label}</button>)}
      </div>
      {L.tab === "chess" ? <ChessHub /> : <LessonList subj={L.tab} />}
    </main>
  );
}

/* ---------------- lessons ---------------- */
function LessonList({ subj }: { subj: Exclude<Tab, "chess"> }) {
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

/* ---------------- chess ---------------- */
const chessProg = () => { const p = prof(); return (p.chess ||= { solved: {}, tries: 0 }); };
const Dots = ({ n }: { n: number }) => <span className="lvl-dots" aria-label={`Level ${n} of 5`}>{[1, 2, 3, 4, 5].map((i) => <i key={i} className={i <= n ? "on" : ""} />)}</span>;
const LEVEL_TXT = ["", "1 move", "2 moves", "3 moves", "4 moves", "4 moves · expert"];

function ChessHub() {
  const pr = chessProg(); const P = LEARN.puzzles;
  const solved = P.filter((p) => pr.solved[p.id]).length, clean = P.filter((p) => pr.solved[p.id]?.clean).length;
  const next = P.find((p) => !pr.solved[p.id]);
  if (!P.length && !LEARN.tips.length) return (
    <section className="card stack"><span className="label">Chess</span><h2>Puzzles are on their way.</h2>
      <p className="muted">Tactics puzzles (find the best move, up to 4 moves deep) and advanced chess lessons arrive in the next update.</p></section>
  );
  return (
    <>
      <section className="card mission-head">
        <div className="stack" style={{ flex: 1, minWidth: 220 }}>
          <span className="label">Chess tactics</span>
          <h2>See 4 moves ahead.</h2>
          <p className="muted">Each puzzle is a critical moment: one move (or one line of up to 4 moves) wins. Find it, use hints if you need them, and step back and forward through the line.</p>
          <div className="row small"><span><strong className="mono">{solved}</strong>/{P.length} solved</span><span><strong className="mono">{clean}</strong> without hints or mistakes</span></div>
        </div>
        {next ? <button className="btn primary" onClick={() => go({ puzzle: next.id })}>{solved ? "Next puzzle" : "Start puzzles"}</button> : null}
      </section>
      {[1, 2, 3, 4, 5].map((lv) => {
        const list = P.filter((p) => p.level === lv); if (!list.length) return null;
        return (
          <section key={lv} className="stack"><div className="row"><h3>Level {lv}</h3><Dots n={lv} /><span className="small muted">{LEVEL_TXT[lv]}</span></div>
            <div className="grid g4">{list.map((p) => (
              <button key={p.id} className="card lesson-card" onClick={() => go({ puzzle: p.id })}>
                <div className="row"><span className="chip">{p.theme}</span><span className="spacer" />{pr.solved[p.id] ? <span className="done-tick"><Check />{pr.solved[p.id]!.clean ? "Clean" : "Solved"}</span> : null}</div>
                <h3>{p.title}</h3><span className="small muted">{p.goal}</span>
              </button>
            ))}</div></section>
        );
      })}
      {LEARN.tips.length ? (
        <section className="stack"><h2>Advanced chess ideas</h2><p className="muted">How strong players think: calculating, judging a position, and winning endgames.</p>
          <div className="grid g3">{LEARN.tips.map((t) => (
            <button key={t.id} className="card lesson-card" onClick={() => go({ tip: t.id })}>
              <div className="row"><span className="chip">{t.category}</span><span className={`chip ${t.level === "advanced" ? "warn" : ""}`}>{t.level}</span></div>
              <h3>{t.title}</h3>
            </button>
          ))}</div></section>
      ) : null}
    </>
  );
}

function TipView({ id }: { id: string }) {
  const i = LEARN.tips.findIndex((x) => x.id === id), t = LEARN.tips[i]!, nx = LEARN.tips[i + 1];
  const side = t.example ? (t.example.fen.split(" ")[1] === "b" ? "b" : "w") : "w";
  return (
    <main>
      <div className="crumbs"><button className="btn ghost small" onClick={() => go({ tab: "chess" })}><IcBack /> Chess</button><span className="chip">{t.category}</span><span className={`chip ${t.level === "advanced" ? "warn" : ""}`}>{t.level}</span></div>
      <article className="card stack" style={{ gap: 16 }}>
        <h1>{t.title}</h1>
        <Prompt src={t.body} />
        {t.example ? <div className="stack"><div className="mini-board"><ChessBoard fen={t.example.fen} orientation={side} /></div><p className="small muted">{t.example.caption} ({side === "w" ? "White" : "Black"} to move)</p></div> : null}
      </article>
      {nx ? <div className="row"><button className="btn" onClick={() => go({ tip: nx.id })}>Next: {nx.title} <IcFwd /></button></div> : null}
    </main>
  );
}

const uci = (m: { from: string; to: string; promotion?: string }) => m.from + m.to + (m.promotion || "");

function PuzzleView({ p }: { p: ChessPuzzle }) {
  const start = useRef(new Chess(p.fen)).current;
  const solver = start.turn();
  // `line` = moves played on the board (correct ones only). `view` = how many of them are shown (for back/forward).
  const [line, setLine] = useState<string[]>([]);
  const [view, setView] = useState(0);
  const [status, setStatus] = useState<"play" | "solved" | "shown">("play");
  const [msg, setMsg] = useState<{ cls: "ok" | "bad" | "info"; text: string } | null>(null);
  const [hints, setHints] = useState(0);
  const [mistakes, setMistakes] = useState(0);
  const [flash, setFlash] = useState<"ok" | "bad" | null>(null);
  const [flip, setFlip] = useState(false);
  const [wrongFen, setWrongFen] = useState<string | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>();
  useEffect(() => () => clearTimeout(timer.current), []);

  const play = (moves: string[]) => { const g = new Chess(p.fen); const sans: string[] = [];
    for (const m of moves) sans.push(g.move({ from: m.slice(0, 2), to: m.slice(2, 4), promotion: m[4] }).san); return { g, sans }; };
  const shown = play(line.slice(0, view));
  const all = play(line);
  const lastUci = view ? line[view - 1]! : null;
  const atEnd = view === line.length;
  const solverMovesTotal = Math.ceil(p.moves.length / 2);
  const solverDone = Math.ceil(line.length / 2);
  const idx = line.length; // next index into p.moves
  const nextIsSolver = idx % 2 === 0;

  const finish = (kind: "solved" | "shown") => {
    setStatus(kind);
    if (kind === "solved") {
      const pr = chessProg(); const clean = hints === 0 && mistakes === 0;
      const prev = pr.solved[p.id]; pr.solved[p.id] = { ts: Date.now(), clean: clean || !!prev?.clean }; pr.tries++; saveProfileSoon();
      setMsg({ cls: "ok", text: clean ? "Solved, with no hints and no mistakes. Excellent calculation!" : "Solved! Now replay the line and make sure you see why it works." });
    }
  };

  const onMove = (from: string, to: string, promotion?: string) => {
    if (status !== "play" || !atEnd || !nextIsSolver) return;
    const g = new Chess(all.g.fen());
    let mv; try { mv = g.move({ from, to, promotion: promotion || "q" }); } catch { return; }
    const want = p.moves[idx]!;
    const lastSolverMove = idx === p.moves.length - 1;
    const ok = uci(mv) === want || (lastSolverMove && g.isCheckmate());
    if (!ok) {
      setMistakes(mistakes + 1); setFlash("bad"); setWrongFen(g.fen());
      setMsg({ cls: "bad", text: `${mv.san} isn't the strongest move here. Look again: what is forcing?` });
      clearTimeout(timer.current); timer.current = setTimeout(() => { setWrongFen(null); setFlash(null); }, 900);
      return;
    }
    const played = uci(mv) === want ? want : uci(mv);
    const nl = [...line, played];
    setFlash("ok"); setTimeout(() => setFlash(null), 400);
    if (nl.length >= p.moves.length) { setLine(nl); setView(nl.length); finish("solved"); return; }
    setLine(nl); setView(nl.length);
    setMsg({ cls: "ok", text: `${mv.san} is right! Wait for the reply…` });
    clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      const reply = p.moves[nl.length]!; const l2 = [...nl, reply]; setLine(l2); setView(l2.length);
      if (l2.length >= p.moves.length) { finish("solved"); return; }
      setMsg({ cls: "info", text: `Good. ${Math.ceil(p.moves.length / 2) - Math.ceil(l2.length / 2)} more move${p.moves.length - l2.length > 1 ? "s" : ""} to find.` });
    }, 650);
  };

  const retry = () => { clearTimeout(timer.current); setLine([]); setView(0); setStatus("play"); setMsg(null); setHints(0); setMistakes(0); setWrongFen(null); };
  const undo = () => { // take back the last solver move and its reply
    if (status !== "play" || !line.length) return; clearTimeout(timer.current);
    const n = line.length % 2 === 0 ? line.length - 2 : line.length - 1; const l2 = line.slice(0, Math.max(0, n)); setLine(l2); setView(l2.length); setMsg(null);
  };
  const showSolution = () => { clearTimeout(timer.current); setLine(p.moves); setView(line.length); setStatus("shown"); setMsg({ cls: "info", text: "Here's the solution. Step through it with ▶ and read the explanation below." }); };
  const hintSq = status === "play" && hints >= 3 && nextIsSolver && atEnd ? p.moves[idx]!.slice(0, 2) : null;
  const allSans = all.sans;
  const i = LEARN.puzzles.findIndex((x) => x.id === p.id), nx = LEARN.puzzles.slice(i + 1).find((x) => !chessProg().solved[x.id]) || LEARN.puzzles[i + 1];
  const startNo = Number(p.fen.split(" ")[5] || 1);

  return (
    <main>
      <div className="crumbs"><button className="btn ghost small" onClick={() => go({ tab: "chess" })}><IcBack /> Chess</button><span className="chip">{p.theme}</span><Dots n={p.level} /><span className="small muted">{LEVEL_TXT[p.level]}</span></div>
      <div className="chess-layout">
        <div className="stack">
          <ChessBoard fen={wrongFen || shown.g.fen()} orientation={flip ? (solver === "w" ? "b" : "w") : solver} interactive={status === "play" && atEnd && nextIsSolver && !wrongFen}
            lastMove={lastUci ? [lastUci.slice(0, 2), lastUci.slice(2, 4)] : null} hint={hintSq} flash={flash} onMove={onMove} />
          <div className="ctrl" role="group" aria-label="Board controls">
            <button className="btn" onClick={() => setView(0)} disabled={!view} title="Go to start">⏮<span className="sr-only">Start</span></button>
            <button className="btn" onClick={() => setView(Math.max(0, view - 1))} disabled={!view} title="Back one move"><IcBack /><span className="sr-only">Back</span></button>
            <button className="btn" onClick={() => setView(Math.min(line.length, view + 1))} disabled={atEnd} title="Forward one move"><IcFwd /><span className="sr-only">Forward</span></button>
            <button className="btn" onClick={() => setView(line.length)} disabled={atEnd} title="Go to latest">⏭<span className="sr-only">Latest</span></button>
            <button className="btn" onClick={undo} disabled={status !== "play" || !line.length} title="Take back my last move"><IcUndo /> Undo</button>
            <button className="btn" onClick={() => setFlip(!flip)} title="Flip board"><IcFlip /><span className="sr-only">Flip board</span></button>
          </div>
        </div>
        <div className="stack">
          <h1 style={{ fontSize: "1.6rem" }}>{p.title}</h1>
          <p><strong>{p.goal}</strong></p>
          <p className="small muted">You play {solver === "w" ? "White" : "Black"}. Tap a piece, then tap where it goes. Move {Math.min(solverDone + (status === "play" ? 1 : 0), solverMovesTotal)} of {solverMovesTotal}.</p>
          {msg ? <div className={`status ${msg.cls}`} role="status">{msg.text}</div> : null}
          {!atEnd && line.length ? <p className="small muted">You're looking at an earlier position. Press ⏭ to return.</p> : null}
          {allSans.length ? (
            <div className="movelist" aria-label="Moves played">{allSans.map((s, k) => {
              const ply = k + (solver === "b" ? 1 : 0); const no = startNo + Math.floor(ply / 2);
              return <span key={k} className={k === view - 1 ? "cur" : ""}>{ply % 2 === 0 ? no + ". " : k === 0 ? no + "… " : ""}{s}</span>;
            })}</div>
          ) : null}
          {p.hints.slice(0, hints).map((h, k) => <div key={k} className="hint"><b>Hint {k + 1}:</b> {h}</div>)}
          {status === "play" ? (
            <div className="row">
              {hints < p.hints.length ? <button className="btn" onClick={() => setHints(hints + 1)}><Bulb /> Hint {hints + 1} of {p.hints.length}</button> : null}
              <button className="btn ghost" onClick={retry}>Restart</button>
              <button className="btn ghost" onClick={showSolution}>Show solution</button>
            </div>
          ) : (
            <>
              <div className="card stack" style={{ background: "var(--card-2)" }}>
                <span className="label">The critical idea</span><p><strong>{p.keyIdea}</strong></p>
                <Prompt src={p.explanation} />
              </div>
              <div className="row">
                <button className="btn" onClick={retry}>Try it again</button>
                {nx ? <button className="btn primary" onClick={() => go({ puzzle: nx.id })}>Next puzzle <IcFwd /></button> : null}
              </div>
            </>
          )}
        </div>
      </div>
    </main>
  );
}

export { IcLearn };
