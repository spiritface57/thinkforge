// Correspondence chess between family members: the stored game, whose turn it is, and the one-move
// step the server applies. Shared by the worker (which validates every move with chess.js), the client and the tests.
import { Chess } from "chess.js";

export const START_FEN = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1";
export const MAX_PLIES = 600;
export const UCI_RE = /^[a-h][1-8][a-h][1-8][qrbn]?$/;

export type GameStatus = "active" | "checkmate" | "draw" | "resigned";
/** How a finished game ended (draws: by agreement or by the rules). */
export type GameEnd = "checkmate" | "resigned" | "agreed" | "stalemate" | "insufficient" | "fifty";

export interface GameData {
  white: string;
  black: string;
  moves: string[];
  /** Current position, kept by the server so a move never needs a replay. */
  fen: string;
  status: GameStatus;
  /** User id of the winner (checkmate or resignation). */
  winner?: string;
  /** User id of the player offering a draw. */
  offeredDraw?: string;
  end?: GameEnd;
  lastMoveAt: number;
  endedAt?: number;
}

export const colorOf = (g: Pick<GameData, "white" | "black">, id: string): "w" | "b" | null => (g.white === id ? "w" : g.black === id ? "b" : null);
export const opponentOf = (g: Pick<GameData, "white" | "black">, id: string): string => (g.white === id ? g.black : g.white);
/** Colour to move, read from the stored position. */
export const sideToMove = (g: Pick<GameData, "fen">): "w" | "b" => (g.fen.split(" ")[1] === "b" ? "b" : "w");
/** User id of the player to move (only meaningful while the game is active). */
export const toMove = (g: Pick<GameData, "fen" | "white" | "black">): string => (sideToMove(g) === "w" ? g.white : g.black);
export const isMyTurn = (g: GameData, me: string): boolean => g.status === "active" && toMove(g) === me;

export interface MoveOutcome { fen: string; san: string; status: GameStatus; end?: GameEnd }

/** Plays one UCI move on `fen`. Returns null if it isn't legal (or isn't written in exact UCI). */
export function applyMove(fen: string, uci: string): MoveOutcome | null {
  if (!UCI_RE.test(uci)) return null;
  let g: Chess;
  try { g = new Chess(fen); } catch { return null; }
  let mv;
  try { mv = g.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] }); } catch { return null; }
  if (mv.from + mv.to + (mv.promotion || "") !== uci) return null; // e.g. a promotion letter on a normal move
  const out: MoveOutcome = { fen: g.fen(), san: mv.san, status: "active" };
  if (g.isCheckmate()) { out.status = "checkmate"; out.end = "checkmate"; }
  else if (g.isStalemate()) { out.status = "draw"; out.end = "stalemate"; }
  else if (g.isInsufficientMaterial()) { out.status = "draw"; out.end = "insufficient"; }
  else if (g.isDrawByFiftyMoves()) { out.status = "draw"; out.end = "fifty"; }
  return out;
}

/** Short description of how a game ended, from `me`'s point of view when given. */
export function endText(g: GameData, name: (id: string) => string, me?: string): string {
  const who = (id?: string) => (id && id === me ? "You" : name(id || ""));
  switch (g.end) {
    case "checkmate": return `${who(g.winner)} won by checkmate`;
    case "resigned": return `${who(g.winner)} won: ${who(g.winner === g.white ? g.black : g.white).replace(/^You$/, "you")} resigned`;
    case "agreed": return "Draw by agreement";
    case "stalemate": return "Draw by stalemate";
    case "insufficient": return "Draw: not enough pieces to checkmate";
    case "fifty": return "Draw by the 50-move rule";
    default: return g.status === "active" ? "In progress" : "Finished";
  }
}
