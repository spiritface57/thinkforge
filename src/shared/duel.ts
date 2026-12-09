// Daily family duel: one chess puzzle per family per day. Pure helpers shared by the worker, the client and the tests.

export interface DuelEntry {
  solved: boolean;
  hints: number;
  mistakes: number;
  /** Time from opening the puzzle to the result. */
  ms: number;
  ts: number;
  /** Set by the server instead of the numbers while the reader hasn't played this duel yet. */
  hidden?: boolean;
}
export interface DuelData {
  date: string;
  puzzleId: string;
  results: Record<string, DuelEntry>;
}

export interface DuelPlace { id: string; entry: DuelEntry; place: number }

/** Solved beats not solved, then fewer hints, then faster. Equal entries share a place. Hidden entries are left out. */
export function rankDuel(results: Record<string, DuelEntry>): DuelPlace[] {
  const xs = Object.entries(results).filter(([, e]) => !e.hidden)
    .sort(([ia, a], [ib, b]) => Number(b.solved) - Number(a.solved) || a.hints - b.hints || a.ms - b.ms || ia.localeCompare(ib));
  const out: DuelPlace[] = [];
  xs.forEach(([id, entry], i) => {
    const prev = out[i - 1];
    const tie = prev && prev.entry.solved === entry.solved && prev.entry.hints === entry.hints && prev.entry.ms === entry.ms;
    out.push({ id, entry, place: tie ? prev.place : i + 1 });
  });
  return out;
}

/**
 * Who won the duel: everyone in first place, if at least two people played, nothing is hidden and the
 * leader actually solved it. Otherwise nobody (a duel needs an opponent).
 */
export function duelWinners(results: Record<string, DuelEntry>): string[] {
  const all = Object.values(results);
  if (all.length < 2 || all.some((e) => e.hidden)) return [];
  const r = rankDuel(results);
  if (!r[0]?.entry.solved) return [];
  return r.filter((x) => x.place === 1).map((x) => x.id);
}

/** Small stable string hash (FNV-1a), so every family member picks the same puzzle for a date. */
export function hashStr(s: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; }
  return h >>> 0;
}

export interface PickPool { rated: { id: string; rating: number }[]; classic: { id: string; level: number }[] }

/**
 * Today's puzzle. With at least two rated players: one of the 24 rated puzzles nearest the family's
 * average rating; otherwise a classic puzzle (levels 1 to 3). Puzzles used in earlier duels are skipped
 * while there are others left.
 */
export function pickDuelPuzzle(date: string, ratings: number[], pool: PickPool, used: ReadonlySet<string> = new Set()): string | null {
  const h = hashStr("duel:" + date);
  const fresh = <T extends { id: string }>(xs: T[]) => { const f = xs.filter((x) => !used.has(x.id)); return f.length ? f : xs; };
  if (ratings.length >= 2 && pool.rated.length) {
    const avg = ratings.reduce((a, b) => a + b, 0) / ratings.length;
    const near = fresh(pool.rated).slice().sort((a, b) => Math.abs(a.rating - avg) - Math.abs(b.rating - avg) || a.id.localeCompare(b.id)).slice(0, 24);
    return near[h % near.length]!.id;
  }
  const easy = pool.classic.filter((p) => p.level <= 3);
  const list = fresh(easy.length ? easy : pool.classic).slice().sort((a, b) => a.id.localeCompare(b.id));
  return list.length ? list[h % list.length]!.id : null;
}

/** Can a duel for `date` still be played (or created) at time `now`? Allows a day either side for time zones. */
export function duelOpen(date: string, now: number): boolean {
  const today = new Date(now).toISOString().slice(0, 10);
  const t = Date.parse(date + "T00:00:00Z"), n = Date.parse(today + "T00:00:00Z");
  return Number.isFinite(t) && Math.abs(t - n) <= 864e5;
}
