import { useState } from "react";
import { Check, IcBack, IcFwd } from "../../icons";
import { LEARN } from "../../learn";
import { S, render, saveProfileSoon } from "../../store";
import type { ChessPuzzle, RatedPuzzle } from "../../types";
import { ChessBoard } from "../ChessBoard";
import { Prompt } from "../Html";
import { unitProgress } from "./Course";
import { myTurnGames } from "../../duel";
import { FamilyGames } from "./FamilyGames";
import { PuzzlePlayer, type PuzzleResult } from "./Puzzle";
import { chessProg, go, sideName } from "./util";

type CTab = NonNullable<typeof S.learn.ctab>;
const CTABS: { id: CTab; label: string }[] = [
  { id: "play", label: "Play" }, { id: "course", label: "Course" }, { id: "puzzles", label: "Puzzles" },
  { id: "endgames", label: "Endgames" }, { id: "openings", label: "Openings" }, { id: "ideas", label: "Ideas" }, { id: "family", label: "Family" },
];
const Dots = ({ n }: { n: number }) => <span className="lvl-dots" aria-label={`Level ${n} of 5`}>{[1, 2, 3, 4, 5].map((i) => <i key={i} className={i <= n ? "on" : ""} />)}</span>;
const LEVEL_TXT = ["", "1 move", "2 moves", "3 moves", "4 moves", "4 moves · expert"];

export function ChessHub() {
  const ct: CTab = S.learn.ctab || "play";
  const setCt = (c: CTab) => { S.learn = { tab: "chess", ctab: c }; render(); };
  const turns = myTurnGames().length;
  return (
    <>
      <div className="subtabs" role="group" aria-label="Chess section">
        {CTABS.map((t) => <button key={t.id} aria-pressed={ct === t.id} onClick={() => setCt(t.id)}>{t.label}{t.id === "family" && turns ? <span className="dot-n" aria-label={`your move in ${turns} game${turns > 1 ? "s" : ""}`}>{turns}</span> : null}</button>)}
      </div>
      {ct === "family" ? <FamilyGames /> : ct === "play" ? <PlayCard /> : ct === "course" ? <CourseList /> : ct === "puzzles" ? <Puzzles /> : ct === "endgames" ? <Endgames /> : ct === "openings" ? <Openings /> : <Ideas />}
    </>
  );
}

function PlayCard() {
  const g = chessProg().games || [];
  const wins = g.filter((x) => x.result === "win").length;
  return (
    <section className="card mission-head">
      <div className="stack" style={{ flex: 1, minWidth: 220 }}>
        <span className="label">Play the computer</span><h2>Real games, then a coach's review.</h2>
        <p className="muted">8 strength levels from beginner to full Stockfish. After every game the engine finds your mistakes and shows the better move.</p>
        {g.length ? <p className="small">{g.length} games played · {wins} won</p> : null}
      </div>
      <button className="btn primary" onClick={() => go({ play: true })}>Play a game</button>
    </section>
  );
}

function CourseList() {
  const U = LEARN.course;
  if (!U.length) return <Empty what="The chess course" />;
  const cats = [...new Set(U.map((u) => u.category))];
  return (
    <>{cats.map((c) => (
      <section key={c} className="stack"><h2>{c}</h2>
        <div className="grid g3">{U.filter((u) => u.category === c).map((u) => {
          const p = unitProgress(u), full = p.done >= p.total;
          return (
            <button key={u.id} className="card lesson-card" onClick={() => go({ unit: u.id })}>
              <div className="row"><span className={`chip ${u.level === "advanced" ? "warn" : ""}`}>{u.level}</span><span className="small muted">{u.minutes} min</span><span className="spacer" />{full ? <span className="done-tick"><Check />Done</span> : null}</div>
              <h3>{u.title}</h3>
              <div className="progressbar"><i style={{ width: Math.round((p.done / Math.max(1, p.total)) * 100) + "%" }} /></div>
            </button>
          );
        })}</div></section>
    ))}</>
  );
}

function Puzzles() {
  const pr = chessProg(); const P = LEARN.puzzles;
  const rating = pr.rating ?? 1000, ratedDone = Object.keys(pr.rated || {}).length;
  return (
    <>
      {LEARN.rated.length ? (
        <section className="card mission-head">
          <div className="stack" style={{ flex: 1, minWidth: 220 }}>
            <span className="label">Rated puzzles</span><h2>Your puzzle rating: <span className="mono">{rating}</span></h2>
            <p className="muted">{LEARN.rated.length} puzzles from real games. Each one is picked near your rating; solve it cleanly and your rating goes up.</p>
            <p className="small muted">{ratedDone} done · Puzzles from the Lichess.org open database (CC0)</p>
          </div>
          <button className="btn primary" onClick={() => go({ rated: true })}>Solve rated puzzles</button>
        </section>
      ) : null}
      <h2>Classic puzzles</h2>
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
    </>
  );
}

function Endgames() {
  const E = LEARN.endgames; const done = chessProg().endgames || {};
  if (!E.length) return <Empty what="Endgame drills" />;
  return (
    <section className="stack"><p className="muted">Win (or save) these endings against the full-strength computer. Each one is a technique strong players know by heart.</p>
      <div className="grid g3">{E.map((e) => (
        <button key={e.id} className="card lesson-card" onClick={() => go({ endgame: e.id })}>
          <div className="row"><span className="chip">{e.goal === "draw" ? "Hold the draw" : e.goal === "promote" ? "Promote" : "Checkmate"}</span><span className={`chip ${e.level === "advanced" ? "warn" : ""}`}>{e.level}</span><span className="spacer" />{done[e.id] ? <span className="done-tick"><Check />Mastered</span> : null}</div>
          <h3>{e.title}</h3>
        </button>
      ))}</div></section>
  );
}

function Openings() {
  const O = LEARN.openings; const pr = chessProg().openings || {};
  if (!O.length) return <Empty what="The opening trainer" />;
  return (
    <>{(["w", "b"] as const).map((side) => (
      <section key={side} className="stack"><h2>As {sideName(side)}</h2>
        <div className="grid g3">{O.filter((o) => o.side === side).map((o) => (
          <button key={o.id} className="card lesson-card" onClick={() => go({ opening: o.id })}>
            <div className="row"><span className={`chip ${o.level === "advanced" ? "warn" : ""}`}>{o.level}</span><span className="small muted">{o.line.length} moves</span><span className="spacer" />{pr[o.id]?.practised ? <span className="done-tick"><Check />{pr[o.id]!.practised}×</span> : null}</div>
            <h3>{o.name}</h3>
          </button>
        ))}</div></section>
    ))}</>
  );
}

function Ideas() {
  if (!LEARN.tips.length) return <Empty what="Chess ideas" />;
  return (
    <section className="stack"><p className="muted">How strong players think: calculating, judging a position, and winning endgames.</p>
      <div className="grid g3">{LEARN.tips.map((t) => (
        <button key={t.id} className="card lesson-card" onClick={() => go({ tip: t.id })}>
          <div className="row"><span className="chip">{t.category}</span><span className={`chip ${t.level === "advanced" ? "warn" : ""}`}>{t.level}</span></div>
          <h3>{t.title}</h3>
        </button>
      ))}</div></section>
  );
}

const Empty = ({ what }: { what: string }) => <section className="card stack"><h3>{what} is on its way.</h3><p className="muted">It arrives with the next update.</p></section>;

export function TipView({ id }: { id: string }) {
  const i = LEARN.tips.findIndex((x) => x.id === id), t = LEARN.tips[i]!, nx = LEARN.tips[i + 1];
  const side = t.example ? (t.example.fen.split(" ")[1] === "b" ? "b" : "w") : "w";
  return (
    <main>
      <div className="crumbs"><button className="btn ghost small" onClick={() => go({ ctab: "ideas" })}><IcBack /> Ideas</button><span className="chip">{t.category}</span><span className={`chip ${t.level === "advanced" ? "warn" : ""}`}>{t.level}</span></div>
      <article className="card stack" style={{ gap: 16 }}>
        <h1>{t.title}</h1><Prompt src={t.body} />
        {t.example ? <div className="stack"><div className="mini-board"><ChessBoard fen={t.example.fen} orientation={side} /></div><p className="small muted">{t.example.caption} ({sideName(side)} to move)</p></div> : null}
      </article>
      {nx ? <div className="row"><button className="btn" onClick={() => go({ tip: nx.id })}>Next: {nx.title} <IcFwd /></button></div> : null}
    </main>
  );
}

export function ClassicPuzzle({ p }: { p: ChessPuzzle }) {
  const i = LEARN.puzzles.findIndex((x) => x.id === p.id), nx = LEARN.puzzles.slice(i + 1).find((x) => !chessProg().solved[x.id]) || LEARN.puzzles[i + 1];
  const onResult = (r: PuzzleResult) => {
    if (!r.solved) return; const pr = chessProg(); const prev = pr.solved[p.id];
    pr.solved[p.id] = { ts: Date.now(), clean: r.clean || !!prev?.clean }; pr.tries++; saveProfileSoon();
  };
  return (
    <main>
      <div className="crumbs"><button className="btn ghost small" onClick={() => go({ ctab: "puzzles" })}><IcBack /> Puzzles</button><span className="chip">{p.theme}</span><Dots n={p.level} /><span className="small muted">{LEVEL_TXT[p.level]}</span></div>
      <PuzzlePlayer key={p.id} fen={p.fen} moves={p.moves} goal={p.goal} hints={p.hints} title={p.title} onResult={onResult}
        after={({ status, retry }) => (
          <>
            {status === "solved" ? <div className="card stack" style={{ background: "var(--card-2)" }}><span className="label">The critical idea</span><p><strong>{p.keyIdea}</strong></p><Prompt src={p.explanation} /></div> : null}
            <div className="row"><button className="btn" onClick={retry}>Try it again</button>{nx ? <button className="btn primary" onClick={() => go({ puzzle: nx.id })}>Next puzzle <IcFwd /></button> : null}</div>
          </>
        )} />
    </main>
  );
}

const THEME_NAME = (t: string) => t.replace(/([A-Z])/g, " $1").replace(/^./, (c) => c.toUpperCase()).replace(/\bIn(\d)/, " in $1");
const SKIP_THEMES = new Set(["short", "long", "veryLong", "oneMove", "middlegame", "endgame", "opening", "master", "masterVsMaster", "superGM", "crushing", "advantage", "equality"]);

function pickRated(rating: number): RatedPuzzle | null {
  const done = chessProg().rated || {};
  const pool = LEARN.rated.filter((p) => !done[p.id]);
  if (!pool.length) return null;
  pool.sort((a, b) => Math.abs(a.rating - rating) - Math.abs(b.rating - rating));
  const near = pool.slice(0, 12);
  return near[Math.floor(Math.random() * near.length)]!;
}

export function RatedView() {
  const pr = chessProg();
  const [p, setP] = useState<RatedPuzzle | null>(() => pickRated(pr.rating ?? 1000));
  const [delta, setDelta] = useState<number | null>(null);
  if (!p) return <main><div className="crumbs"><button className="btn ghost small" onClick={() => go({ ctab: "puzzles" })}><IcBack /> Puzzles</button></div><section className="card"><h2>You've done every rated puzzle!</h2><p className="muted">More arrive with the next update.</p></section></main>;
  const onResult = (r: PuzzleResult) => {
    const rating = pr.rating ?? 1000, n = Object.keys(pr.rated || {}).length;
    const ok = r.solved && r.clean;
    const exp = 1 / (1 + Math.pow(10, (p.rating - rating) / 400));
    const k = n < 20 ? 40 : 24;
    const d = Math.round(k * ((ok ? 1 : 0) - exp));
    pr.rating = Math.max(400, rating + d); (pr.rated ||= {})[p.id] = { ts: Date.now(), ok }; saveProfileSoon(); setDelta(d);
  };
  const next = () => { setDelta(null); setP(pickRated(pr.rating ?? 1000)); };
  const themes = p.themes.filter((t) => !SKIP_THEMES.has(t)).slice(0, 3);
  return (
    <main>
      <div className="crumbs"><button className="btn ghost small" onClick={() => go({ ctab: "puzzles" })}><IcBack /> Puzzles</button>
        <span className="chip">Your rating <span className="mono">&nbsp;{pr.rating ?? 1000}</span></span>
        {delta !== null ? <span className={`chip ${delta >= 0 ? "ok" : "bad"}`}>{delta >= 0 ? "+" : ""}{delta}</span> : null}
        <span className="small muted">Puzzle {p.rating}</span></div>
      <PuzzlePlayer key={p.id} fen={p.fen} moves={p.moves} goal={p.goal} hints={p.hints} lastMove={p.lastMove} title={`${sideName(p.fen.split(" ")[1] === "b" ? "b" : "w")} to move`} onResult={onResult}
        meta={<p className="small muted">Your opponent just played the highlighted move. Clean solves (no hints, no wrong moves) raise your rating.</p>}
        after={({ retry }) => (
          <>
            {themes.length ? <p className="small">Themes: {themes.map(THEME_NAME).join(", ")}</p> : null}
            <div className="row"><button className="btn primary" onClick={next}>Next puzzle <IcFwd /></button><button className="btn" onClick={retry}>Replay it</button></div>
            <p className="small muted">Puzzles from the Lichess.org open database (CC0).</p>
          </>
        )} />
    </main>
  );
}
