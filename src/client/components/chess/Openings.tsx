import { Chess } from "chess.js";
import { useEffect, useRef, useState } from "react";
import { Check, IcBack } from "../../icons";
import { render, saveProfileSoon } from "../../store";
import type { OpeningLine } from "../../types";
import { ChessBoard } from "../ChessBoard";
import { Prompt } from "../Html";
import { MoveList, NavButtons } from "./MoveList";
import { arrow, chessProg, go, playLine, sideName, uci } from "./util";

const START = new Chess().fen();

export function OpeningView({ o }: { o: OpeningLine }) {
  const [mode, setMode] = useState<"learn" | "practice" | "traps">("learn");
  const p = chessProg().openings?.[o.id];
  return (
    <main>
      <div className="crumbs"><button className="btn ghost small" onClick={() => go({ ctab: "openings" })}><IcBack /> Openings</button><span className="chip">You play {sideName(o.side)}</span><span className={`chip ${o.level === "advanced" ? "warn" : ""}`}>{o.level}</span>
        {p?.practised ? <span className="done-tick"><Check />Practised {p.practised}×</span> : null}</div>
      <div className="stack"><h1>{o.name}</h1><Prompt src={o.intro} /></div>
      <div className="subtabs" role="group" aria-label="Mode">
        <button aria-pressed={mode === "learn"} onClick={() => setMode("learn")}>Learn the moves</button>
        <button aria-pressed={mode === "practice"} onClick={() => setMode("practice")}>Play from memory</button>
        {o.traps?.length ? <button aria-pressed={mode === "traps"} onClick={() => setMode("traps")}>Traps</button> : null}
      </div>
      {mode === "traps" ? <Traps o={o} /> : <Trainer key={mode} o={o} practice={mode === "practice"} />}
    </main>
  );
}

function Trainer({ o, practice }: { o: OpeningLine; practice: boolean }) {
  const [n, setN] = useState(0); // moves played so far
  const [miss, setMiss] = useState(0);
  const [wrong, setWrong] = useState<{ fen: string; san: string } | null>(null);
  const [reveal, setReveal] = useState(false);
  const [flash, setFlash] = useState<"ok" | "bad" | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>();
  useEffect(() => () => clearTimeout(timer.current), []);
  const moves = o.line.map((m) => m.uci);
  const cur = playLine(START, moves.slice(0, n));
  const done = n >= moves.length;
  const myTurn = !done && cur.g.turn() === o.side;
  const next = o.line[n];

  // The app plays the other side.
  useEffect(() => {
    if (done || myTurn) return;
    timer.current = setTimeout(() => setN((k) => k + 1), practice ? 450 : 700);
    return () => clearTimeout(timer.current);
  }, [n, done, myTurn, practice]);
  useEffect(() => {
    if (!done) return;
    const pr = chessProg(); const rec = ((pr.openings ||= {})[o.id] ||= {});
    if (practice) { rec.practised = (rec.practised || 0) + 1; rec.best = Math.min(rec.best ?? 99, miss); } else rec.learned = Date.now();
    saveProfileSoon(); render();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [done]);

  const onMove = (from: string, to: string, promotion?: string) => {
    if (!myTurn || wrong) return;
    const g = new Chess(cur.g.fen()); let mv; try { mv = g.move({ from, to, promotion: promotion || "q" }); } catch { return; }
    if (uci(mv) === next!.uci || uci(mv).slice(0, 4) === next!.uci.slice(0, 4)) { setReveal(false); setFlash("ok"); setTimeout(() => setFlash(null), 300); setN(n + 1); return; }
    setMiss(miss + 1); setWrong({ fen: g.fen(), san: mv.san }); setFlash("bad");
    if (practice && miss >= 1) setReveal(true);
    timer.current = setTimeout(() => { setWrong(null); setFlash(null); }, 900);
  };
  const showArrow = myTurn && (!practice || reveal);
  const lastNote = n ? o.line[n - 1]!.note : "";
  return (
    <div className="chess-layout">
      <div className="stack">
        <ChessBoard fen={wrong ? wrong.fen : cur.g.fen()} orientation={o.side} interactive={myTurn && !wrong} onMove={onMove} flash={flash}
          lastMove={n ? [moves[n - 1]!.slice(0, 2), moves[n - 1]!.slice(2, 4)] : null} arrows={showArrow ? arrow(next!.uci) : []} />
        <div className="ctrl"><button className="btn ghost" onClick={() => { setN(0); setMiss(0); setReveal(false); }}>Restart</button></div>
      </div>
      <div className="stack">
        {done ? <div className="status ok">{practice ? (miss ? `Line finished with ${miss} slip${miss > 1 ? "s" : ""}. Play it again until it's perfect.` : "Perfect: the whole line from memory!") : "You've seen the whole line. Now try Play from memory."}</div>
          : wrong ? <div className="status bad">{wrong.san} is not the move in this line.{practice && reveal ? " The green arrow shows it." : ""}</div>
            : <div className="status info">{myTurn ? (practice ? "Your move. Play the line move from memory." : `Your move: play ${next!.san} (green arrow).`) : "Opponent is moving…"}</div>}
        {!practice && lastNote ? <div className="card" style={{ background: "var(--card-2)" }}><span className="label">Why {o.line[n - 1]!.san}?</span><p>{lastNote}</p></div> : null}
        {practice && done ? <div className="stack small">{o.line.map((m, k) => <div key={k}><strong className="mono">{Math.floor(k / 2) + 1}{k % 2 ? "…" : "."} {m.san}</strong> <span className="muted">{m.note}</span></div>)}</div> : null}
        <MoveList sans={cur.sans} startFen={START} cur={n - 1} />
        <p className="small muted">Move {Math.min(n + 1, moves.length)} of {moves.length}</p>
      </div>
    </div>
  );
}

function Traps({ o }: { o: OpeningLine }) {
  const [k, setK] = useState(0);
  const [view, setView] = useState(0);
  const t = o.traps![k]!;
  const shown = playLine(t.fen, t.moves.slice(0, view)), all = playLine(t.fen, t.moves);
  return (
    <>
      {o.traps!.length > 1 ? <div className="row">{o.traps!.map((x, i) => <button key={i} className={`btn small ${i === k ? "primary" : "ghost"}`} onClick={() => { setK(i); setView(0); }}>{x.name}</button>)}</div> : null}
      <div className="chess-layout">
        <div className="stack">
          <ChessBoard fen={shown.g.fen()} orientation={o.side} lastMove={view ? [t.moves[view - 1]!.slice(0, 2), t.moves[view - 1]!.slice(2, 4)] : null} />
          <div className="ctrl"><NavButtons view={view} len={t.moves.length} setView={setView} /></div>
        </div>
        <div className="stack"><h2>{t.name}</h2><Prompt src={t.explain} /><MoveList sans={all.sans} startFen={t.fen} cur={view - 1} onPick={(i) => setView(i + 1)} />
          <p className="small muted">Step through with ▶ and guess each move before you see it.</p></div>
      </div>
    </>
  );
}
