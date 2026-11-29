import { Chess, type Square } from "chess.js";
import { useMemo, useState } from "react";

const FILES = "abcdefgh";
// Solid glyphs for both colours (styled by CSS); U+FE0E keeps them as text, not emoji.
const GLYPH: Record<string, string> = { k: "♚︎", q: "♛︎", r: "♜︎", b: "♝︎", n: "♞︎", p: "♟︎" };
const NAME: Record<string, string> = { k: "king", q: "queen", r: "rook", b: "bishop", n: "knight", p: "pawn" };

export interface BoardProps {
  fen: string;
  orientation: "w" | "b";
  interactive?: boolean;
  lastMove?: [string, string] | null;
  hint?: string | null;
  flash?: "ok" | "bad" | null;
  onMove?: (from: string, to: string, promotion?: string) => void;
}

/** Click-to-move board. Shows legal targets for the selected piece; asks which piece on promotion. */
export function ChessBoard({ fen, orientation, interactive, lastMove, hint, flash, onMove }: BoardProps) {
  const game = useMemo(() => { try { return new Chess(fen); } catch { return null; } }, [fen]);
  const [sel, setSel] = useState<string | null>(null);
  const [promo, setPromo] = useState<{ from: string; to: string } | null>(null);
  if (!game) return <p className="muted">This position could not be shown.</p>;
  const board = game.board();
  const turn = game.turn();
  const targets = sel ? game.moves({ square: sel as Square, verbose: true }) : [];
  const targetSet = new Set(targets.map((m) => m.to));
  const checkSq = game.inCheck() ? board.flat().find((p) => p && p.type === "k" && p.color === turn)?.square : null;

  const click = (sq: string) => {
    if (!interactive) return;
    const piece = game.get(sq as Square);
    if (sel && targetSet.has(sq as Square)) {
      const isPromo = targets.some((m) => m.to === sq && m.promotion);
      if (isPromo) { setPromo({ from: sel, to: sq }); return; }
      onMove?.(sel, sq); setSel(null); return;
    }
    if (piece && piece.color === turn) setSel(sq === sel ? null : sq); else setSel(null);
  };

  const rows = orientation === "w" ? [0, 1, 2, 3, 4, 5, 6, 7] : [7, 6, 5, 4, 3, 2, 1, 0];
  const cols = orientation === "w" ? [0, 1, 2, 3, 4, 5, 6, 7] : [7, 6, 5, 4, 3, 2, 1, 0];
  return (
    <div className={`board-wrap ${flash ? "flash-" + flash : ""}`}>
      <div className="board" role="grid" aria-label="Chess board">
        {rows.map((r, ri) => cols.map((c, ci) => {
          const sq = FILES[c]! + (8 - r);
          const p = board[r]![c];
          const dark = (r + c) % 2 === 1;
          const cls = ["sq", dark ? "d" : "l",
            sel === sq ? "sel" : "", lastMove && (lastMove[0] === sq || lastMove[1] === sq) ? "last" : "",
            hint === sq ? "hint" : "", checkSq === sq ? "check" : "", interactive && p && p.color === turn ? "mine" : ""].filter(Boolean).join(" ");
          return (
            <button key={sq} type="button" className={cls} onClick={() => click(sq)} tabIndex={interactive ? 0 : -1}
              aria-label={`${sq}${p ? ", " + (p.color === "w" ? "white " : "black ") + NAME[p.type] : ""}`}>
              {p ? <span className={`pc ${p.color === "w" ? "w" : "b"}`} aria-hidden="true">{GLYPH[p.type]}</span> : null}
              {targetSet.has(sq as Square) ? <span className={p ? "cap" : "mv"} aria-hidden="true" /> : null}
              {ci === 0 ? <span className="coord rank" aria-hidden="true">{8 - r}</span> : null}
              {ri === 7 ? <span className="coord file" aria-hidden="true">{FILES[c]}</span> : null}
            </button>
          );
        }))}
      </div>
      {promo ? (
        <div className="promo" role="dialog" aria-label="Choose a piece">
          <span className="small">Promote to</span>
          {["q", "r", "b", "n"].map((t) => (
            <button key={t} type="button" className="btn small" onClick={() => { onMove?.(promo.from, promo.to, t); setPromo(null); setSel(null); }}>
              <span className={`pc ${turn}`}>{GLYPH[t]}</span><span className="sr-only">{NAME[t]}</span>
            </button>
          ))}
          <button type="button" className="btn ghost small" onClick={() => setPromo(null)}>Cancel</button>
        </div>
      ) : null}
    </div>
  );
}
