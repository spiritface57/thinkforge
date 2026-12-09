// Weekly family scoreboard (Monday to Sunday): duel wins and games won for everyone, plus puzzles,
// problems and XP for students. Pure, so the client and the tests share it.
import type { GameData } from "./chessgame";
import { duelWinners, type DuelData } from "./duel";

export interface WeekMember { id: string; display: string; role: "parent" | "student"; xp?: number; problems?: number; puzzles?: number }
export interface ScoreRow {
  id: string; display: string; role: "parent" | "student";
  duelWins: number; gamesWon: number;
  /** null for parents (they have no practice of their own). */
  puzzles: number | null; problems: number | null; xp: number | null;
  points: number;
}
export interface Week { from: string; to: string; start: number; end: number }

/** Points for the champion line: 3 per duel or game won, 1 per puzzle or problem solved. XP is shown, not counted. */
export const pointsOf = (r: Pick<ScoreRow, "duelWins" | "gamesWon" | "puzzles" | "problems">): number =>
  3 * (r.duelWins + r.gamesWon) + (r.puzzles || 0) + (r.problems || 0);

export function scoreboard(members: WeekMember[], duels: DuelData[], games: GameData[], wk: Week): ScoreRow[] {
  const wins: Record<string, number> = {}, won: Record<string, number> = {};
  for (const d of duels) if (d.date >= wk.from && d.date <= wk.to) for (const id of duelWinners(d.results)) wins[id] = (wins[id] || 0) + 1;
  for (const g of games) if (g.winner && g.endedAt !== undefined && g.endedAt >= wk.start && g.endedAt < wk.end) won[g.winner] = (won[g.winner] || 0) + 1;
  return members.map((m) => {
    const kid = m.role === "student";
    const row: ScoreRow = {
      id: m.id, display: m.display, role: m.role, duelWins: wins[m.id] || 0, gamesWon: won[m.id] || 0,
      puzzles: kid ? m.puzzles || 0 : null, problems: kid ? m.problems || 0 : null, xp: kid ? m.xp || 0 : null, points: 0,
    };
    row.points = pointsOf(row);
    return row;
  }).sort((a, b) => b.points - a.points || b.duelWins - a.duelWins || a.display.localeCompare(b.display));
}

/** Everyone with the top score, if anyone scored at all. */
export function champions(rows: ScoreRow[]): ScoreRow[] {
  const top = rows[0]?.points || 0;
  return top > 0 ? rows.filter((r) => r.points === top) : [];
}

/** "Family champion this week: Maya!" style line. */
export function championLine(rows: ScoreRow[], me?: string): string {
  const c = champions(rows);
  const name = (r: ScoreRow) => (r.id === me ? "you" : r.display);
  if (!c.length) return "No champion yet this week. Play today's duel to get on the board!";
  if (c.length === 1) return c[0]!.id === me ? "Family champion this week: you! 🏆" : `Family champion this week: ${c[0]!.display}! 🏆`;
  const names = c.map(name);
  return `Joint family champions this week: ${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}! 🏆`;
}
