import { Chess } from "chess.js";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Bulb, IcFlip, IcUndo } from "../../icons";
import { ChessBoard } from "../ChessBoard";
import { MoveList, NavButtons } from "./MoveList";
import { playLine, sideName, uci } from "./util";

export interface PuzzleResult { solved: boolean; clean: boolean; hints: number; mistakes: number }

/**
 * Plays one puzzle: the student makes the solver moves, the app answers with the line's replies.
 * A wrong move is shown, rejected and taken back. On the last move any checkmate is accepted.
 */
export function PuzzlePlayer({ fen, moves, goal, hints, lastMove, title, meta, after, onResult, duel }: {
  fen: string; moves: string[]; goal: string; hints: string[]; lastMove?: string;
  title: string; meta?: ReactNode; after?: (r: { status: "solved" | "skipped"; retry: () => void }) => ReactNode;
  onResult?: (r: PuzzleResult) => void;
  /** Family duel: one go only (no restart, "Give up" instead of skip). */
  duel?: boolean;
}) {
  const solver = useRef(new Chess(fen).turn()).current;
  const [line, setLine] = useState<string[]>([]);
  const [view, setView] = useState(0);
  const [status, setStatus] = useState<"play" | "solved" | "skipped">("play");
  const [msg, setMsg] = useState<{ cls: "ok" | "bad" | "info"; text: string } | null>(null);
  const [hintN, setHintN] = useState(0);
  const [target, setTarget] = useState(false);
  const [mistakes, setMistakes] = useState(0);
  const [flash, setFlash] = useState<"ok" | "bad" | null>(null);
  const [flip, setFlip] = useState(false);
  const [wrongFen, setWrongFen] = useState<string | null>(null);
  const reported = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout>>();
  useEffect(() => () => clearTimeout(timer.current), []);

  const shown = playLine(fen, line.slice(0, view));
  const all = playLine(fen, line);
  const lastUci = view ? line[view - 1]! : (lastMove || null);
  const atEnd = view === line.length;
  const idx = line.length;
  const nextIsSolver = idx % 2 === 0;
  const total = Math.ceil(moves.length / 2);

  const report = (r: PuzzleResult) => { if (!reported.current) { reported.current = true; onResult?.(r); } };
  // "Show where it goes" counts as one more hint.
  const hintsUsed = hintN + (target ? 1 : 0);
  const finish = () => {
    setStatus("solved");
    const clean = hintN === 0 && mistakes === 0;
    setMsg({ cls: "ok", text: clean ? "Solved, with no hints and no mistakes. Excellent calculation!" : "Solved! Now replay the line and make sure you see why it works." });
    report({ solved: true, clean, hints: hintsUsed, mistakes });
  };

  const onMove = (from: string, to: string, promotion?: string) => {
    if (status !== "play" || !atEnd || !nextIsSolver) return;
    const g = new Chess(all.g.fen());
    let mv; try { mv = g.move({ from, to, promotion: promotion || "q" }); } catch { return; }
    const want = moves[idx]!, last = idx === moves.length - 1;
    if (!(uci(mv) === want || (last && g.isCheckmate()))) {
      setMistakes((n) => n + 1); setFlash("bad"); setWrongFen(g.fen());
      setMsg({ cls: "bad", text: `${mv.san} isn't the strongest move here. Look again: what is forcing?` });
      clearTimeout(timer.current); timer.current = setTimeout(() => { setWrongFen(null); setFlash(null); }, 900);
      return;
    }
    const nl = [...line, uci(mv)];
    setFlash("ok"); setTimeout(() => setFlash(null), 400);
    setLine(nl); setView(nl.length);
    if (nl.length >= moves.length) { finish(); return; }
    setMsg({ cls: "ok", text: `${mv.san} is right! Wait for the reply…` });
    clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      const l2 = [...nl, moves[nl.length]!]; setLine(l2); setView(l2.length);
      if (l2.length >= moves.length) { finish(); return; }
      const left = total - Math.ceil(l2.length / 2);
      setMsg({ cls: "info", text: `Good. ${left} more move${left > 1 ? "s" : ""} to find.` });
    }, 650);
  };

  const retry = () => { clearTimeout(timer.current); setLine([]); setView(0); setStatus("play"); setMsg(null); setHintN(0); setTarget(false); setMistakes(0); setWrongFen(null); };
  const undo = () => {
    if (status !== "play" || !line.length) return; clearTimeout(timer.current);
    const n = line.length % 2 === 0 ? line.length - 2 : line.length - 1; const l2 = line.slice(0, Math.max(0, n)); setLine(l2); setView(l2.length); setMsg(null);
  };
  const skip = () => {
    clearTimeout(timer.current); setStatus("skipped");
    setMsg({ cls: "info", text: duel ? "You gave this one up. Good try: see how everyone else did below." : "Skipped for now, no peeking. Come back to it later with fresh eyes: the idea will click." });
    report({ solved: false, clean: false, hints: hintsUsed, mistakes });
  };
  const hintSq = status === "play" && hintN >= Math.min(3, hints.length) && hints.length && nextIsSolver && atEnd ? moves[idx]!.slice(0, 2) : null;

  return (
    <div className="chess-layout">
      <div className="stack">
        <ChessBoard fen={wrongFen || shown.g.fen()} orientation={flip ? (solver === "w" ? "b" : "w") : solver}
          interactive={status === "play" && atEnd && nextIsSolver && !wrongFen}
          lastMove={lastUci ? [lastUci.slice(0, 2), lastUci.slice(2, 4)] : null} hint={hintSq} flash={flash} onMove={onMove}
          marks={target && hintSq ? [moves[idx]!.slice(2, 4)] : undefined} />
        <div className="ctrl" role="group" aria-label="Board controls">
          <NavButtons view={view} len={line.length} setView={setView} />
          <button className="btn" onClick={undo} disabled={status !== "play" || !line.length} title="Take back my last move"><IcUndo /> Undo</button>
          <button className="btn" onClick={() => setFlip(!flip)} title="Flip board"><IcFlip /><span className="sr-only">Flip board</span></button>
        </div>
      </div>
      <div className="stack">
        {meta}
        <h1 style={{ fontSize: "1.6rem" }}>{title}</h1>
        <p><strong>{goal}</strong></p>
        <p className="small muted">You play {sideName(solver)}. Tap a piece, then tap where it goes. Move {Math.min(Math.ceil(line.length / 2) + (status === "play" ? 1 : 0), total)} of {total}.</p>
        {msg ? <div className={`status ${msg.cls}`} role="status">{msg.text}</div> : null}
        {!atEnd && line.length ? <p className="small muted">You're looking at an earlier position. Press ⏭ to return.</p> : null}
        <MoveList sans={all.sans} startFen={fen} cur={view - 1} onPick={(k) => setView(k + 1)} />
        {hints.slice(0, hintN).map((h, k) => <div key={k} className="hint"><b>Hint {k + 1}:</b> {h}</div>)}
        {status === "play" ? (
          <div className="row">
            {hintN < hints.length ? <button className="btn" onClick={() => setHintN(hintN + 1)}><Bulb /> Hint {hintN + 1} of {hints.length}</button>
              : !target ? <button className="btn" onClick={() => setTarget(true)}><Bulb /> Show where it goes</button> : null}
            {duel ? null : <button className="btn ghost" onClick={retry}>Restart</button>}
            <button className="btn ghost" onClick={skip}>{duel ? "Give up" : "Skip for now"}</button>
          </div>
        ) : after?.({ status, retry })}
      </div>
    </div>
  );
}
