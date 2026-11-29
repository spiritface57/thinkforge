import { Chess } from "chess.js";
import { S, prof, render } from "../../store";
import type { ChessProgress } from "../../types";

export const go = (patch: Partial<typeof S.learn>): void => {
  S.learn = { tab: "chess", ctab: S.learn.ctab, ...patch }; render(); window.scrollTo(0, 0);
};
export const chessProg = (): ChessProgress => { const p = prof(); return (p.chess ||= { solved: {}, tries: 0 }); };
export const uci = (m: { from: string; to: string; promotion?: string }): string => m.from + m.to + (m.promotion || "");
export const sideName = (c: "w" | "b"): string => (c === "w" ? "White" : "Black");

/** Play UCI moves from a FEN; returns the game and the SAN of each move. Stops at the first illegal move. */
export function playLine(fen: string, moves: string[]): { g: Chess; sans: string[] } {
  const g = new Chess(fen); const sans: string[] = [];
  for (const m of moves) { try { sans.push(g.move({ from: m.slice(0, 2), to: m.slice(2, 4), promotion: m[4] }).san); } catch { break; } }
  return { g, sans };
}
/** SAN for one UCI move in a position ("" if illegal). */
export function sanOf(fen: string, m: string): string {
  try { return new Chess(fen).move({ from: m.slice(0, 2), to: m.slice(2, 4), promotion: m[4] }).san; } catch { return ""; }
}
export const arrow = (m?: string | null): [string, string][] => (m && m.length >= 4 ? [[m.slice(0, 2), m.slice(2, 4)]] : []);
