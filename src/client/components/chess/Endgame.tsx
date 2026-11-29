import { Chess } from "chess.js";
import { useEffect, useRef, useState } from "react";
import { engine } from "../../engine";
import { Bulb, Check, IcBack, IcUndo } from "../../icons";
import { render, saveProfileSoon } from "../../store";
import type { EndgameDrill } from "../../types";
import { ChessBoard } from "../ChessBoard";
import { Prompt } from "../Html";
import { MoveList } from "./MoveList";
import { arrow, chessProg, go, playLine, sanOf, sideName, uci } from "./util";

const GOAL_TXT = { win: "Checkmate", promote: "Make a new queen and keep it", draw: "Hold the draw" } as const;

export function EndgameView({ e }: { e: EndgameDrill }) {
  const me = useRef(new Chess(e.fen).turn()).current;
  const [line, setLine] = useState<string[]>([]);
  const [thinking, setThinking] = useState(false);
  const [result, setResult] = useState<{ ok: boolean; text: string } | null>(null);
  const [tips, setTips] = useState(0);
  const [hintAt, setHintAt] = useState<{ fen: string; move: string } | null>(null);
  const setHint = (_: null) => setHintAt(null);
  const [showTech, setShowTech] = useState(false);
  const token = useRef(0);
  const solved = !!chessProg().endgames?.[e.id];
  useEffect(() => () => { token.current++; engine.clear(); }, []);
  const cur = playLine(e.fen, line);
  const g = cur.g;
  const hint = hintAt && hintAt.fen === g.fen() ? hintAt.move : null;
  const usedMoves = Math.floor((line.length + 1) / 2);
  const left = e.maxMoves - usedMoves;

  const succeed = (text: string) => {
    setResult({ ok: true, text });
    const pr = chessProg(); (pr.endgames ||= {})[e.id] = Date.now(); saveProfileSoon(); render();
  };
  const judge = (gg: Chess, nl: string[]): boolean => {
    const used = Math.floor((nl.length + 1) / 2);
    if (gg.isCheckmate()) {
      if (gg.turn() !== me) { if (e.goal === "draw") succeed("You even won it! Great defence."); else succeed(`Checkmate in ${used} moves. Technique mastered!`); }
      else setResult({ ok: false, text: "You got checkmated. Use the technique and try again." });
      return true;
    }
    if (gg.isDraw()) {
      if (e.goal === "draw") succeed("It's a draw. You held it!"); else setResult({ ok: false, text: gg.isStalemate() ? "Stalemate! The defender had no legal move. Always leave the king a square." : "That's a draw. Try again and keep making progress." });
      return true;
    }
    if (e.goal === "promote" && nl.length % 2 === 0 && nl.length >= 2) {
      // After the defender's reply: do we still have a queen we did not start with?
      const startQ = new Chess(e.fen).board().flat().filter((p) => p && p.type === "q" && p.color === me).length;
      const nowQ = gg.board().flat().filter((p) => p && p.type === "q" && p.color === me).length;
      if (nowQ > startQ) { succeed(`New queen in ${used} moves, and it's safe. Well done!`); return true; }
    }
    if (nl.length % 2 === 0 && used >= e.maxMoves) {
      if (e.goal === "draw") succeed(`You defended for ${e.maxMoves} moves. Draw held!`);
      else setResult({ ok: false, text: `Out of moves (${e.maxMoves}). Read the technique and try a more direct plan.` });
      return true;
    }
    return false;
  };

  useEffect(() => {
    if (result || g.turn() === me || g.isGameOver()) return;
    const t = ++token.current; setThinking(true);
    void engine.analyse(g.fen(), { ms: 500 }).then((a) => {
      if (t !== token.current || !a.best) return;
      setThinking(false);
      const nl = [...line, a.best]; setLine(nl); judge(playLine(e.fen, nl).g, nl);
    }).catch(() => { if (t === token.current) setThinking(false); });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [line, result]);

  const onMove = (from: string, to: string, promotion?: string) => {
    if (result || thinking || g.turn() !== me) return;
    const g2 = new Chess(g.fen()); let mv; try { mv = g2.move({ from, to, promotion: promotion || "q" }); } catch { return; }
    setHint(null); const nl = [...line, uci(mv)]; setLine(nl); judge(g2, nl);
  };
  const retry = () => { token.current++; engine.clear(); setThinking(false); setLine([]); setResult(null); setHint(null); };
  const takeback = () => { if (thinking || !line.length) return; token.current++; const n = g.turn() === me ? 2 : 1; setLine(line.slice(0, Math.max(0, line.length - n))); setResult(null); setHint(null); };
  const askHint = async () => { if (g.turn() !== me) return; const fen = g.fen(); const a = await engine.analyse(fen, { ms: 800 }); setHintAt({ fen, move: a.best }); };

  return (
    <main>
      <div className="crumbs"><button className="btn ghost small" onClick={() => go({ ctab: "endgames" })}><IcBack /> Endgames</button><span className={`chip ${e.level === "advanced" ? "warn" : ""}`}>{e.level}</span>{solved ? <span className="done-tick"><Check />Mastered</span> : null}</div>
      <div className="chess-layout">
        <div className="stack">
          <ChessBoard fen={g.fen()} orientation={me} interactive={!result && !thinking && g.turn() === me} onMove={onMove}
            lastMove={line.length ? [line[line.length - 1]!.slice(0, 2), line[line.length - 1]!.slice(2, 4)] : null} arrows={arrow(hint)} />
          <div className="ctrl"><button className="btn" onClick={takeback} disabled={thinking || !line.length}><IcUndo /> Take back</button><button className="btn ghost" onClick={retry}>Restart</button></div>
        </div>
        <div className="stack">
          <h1 style={{ fontSize: "1.6rem" }}>{e.title}</h1>
          <p><strong>{GOAL_TXT[e.goal]}</strong> as {sideName(me)}, within {e.maxMoves} moves. The computer defends with full strength.</p>
          {result ? <div className={`status ${result.ok ? "ok" : "bad"}`} role="status">{result.text}</div>
            : <div className="status info">{thinking ? "Computer is thinking…" : `Your move. Moves left: ${left}.`}</div>}
          <Prompt src={e.intro} />
          {hint ? <div className="hint"><b>Hint:</b> try {sanOf(g.fen(), hint)} (green arrow).</div> : null}
          {e.tips.slice(0, tips).map((t, k) => <div key={k} className="hint"><b>Tip {k + 1}:</b> {t}</div>)}
          <div className="row">
            {tips < e.tips.length ? <button className="btn" onClick={() => setTips(tips + 1)}><Bulb /> Tip {tips + 1} of {e.tips.length}</button> : null}
            <button className="btn" onClick={() => void askHint()} disabled={!!result || thinking || g.turn() !== me}>Engine hint</button>
            <button className="btn ghost" onClick={() => setShowTech(!showTech)}>{showTech ? "Hide" : "Show"} the technique</button>
          </div>
          {showTech ? <div className="card" style={{ background: "var(--card-2)" }}><Prompt src={e.technique} /></div> : null}
          <MoveList sans={cur.sans} startFen={e.fen} cur={cur.sans.length - 1} />
          {result ? <div className="row"><button className="btn primary" onClick={retry}>{result.ok ? "Do it again" : "Try again"}</button></div> : null}
        </div>
      </div>
    </main>
  );
}
