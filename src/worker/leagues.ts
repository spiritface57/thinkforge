// Friends leagues: families join one league with a code; every student of a member family is ranked by
// this week's XP. Pure helpers (validation, codes, standings) kept apart from the worker for unit tests.
// Privacy: a standing carries a display name and two numbers, nothing else (no ids, usernames, scores or mistakes).

export const LEAGUE_CODE_RE = /^[A-Z0-9]{4}-[A-Z0-9]{4}$/;
export const MAX_LEAGUES_PER_FAMILY = 5;
export const MAX_FAMILIES_PER_LEAGUE = 20;

/** Trimmed league name (1 to 40 characters, no control characters), or null. */
export function leagueName(v: unknown): string | null {
  if (typeof v !== "string") return null;
  const s = v.replace(/\s+/g, " ").trim();
  if (!s || s.length > 40 || /[\u0000-\u001f\u007f]/.test(s)) return null;
  return s;
}

/** Normalises what a parent typed ("abcd efgh", "abcd-efgh") to the stored form, or null if it can't be a code. */
export function normalizeCode(v: unknown): string | null {
  if (typeof v !== "string") return null;
  const s = v.toUpperCase().replace(/[^A-Z0-9]/g, "");
  if (s.length !== 8) return null;
  return s.slice(0, 4) + "-" + s.slice(4);
}

const CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
/** A join code from 8 random bytes (32^8, about 10^12 codes). */
export function leagueCode(bytes: Uint8Array): string {
  const s = [...bytes.slice(0, 8)].map((x) => CODE_ALPHABET[x % CODE_ALPHABET.length]).join("");
  return s.slice(0, 4) + "-" + s.slice(4);
}

/** One student's row as read from the database. */
export interface StandingRow { id: string; display: string; family: string; xp: number | null; solved: number | null }
/** What leaves the server. `me` marks the reader's own row, `mine` rows from the reader's family. */
export interface Standing { display: string; xp: number; solved: number; me: boolean; mine: boolean; place: number }

/** Sorted by XP, then problems solved, then name. Equal XP and problems share a place. Only allowed fields are copied. */
export function standings(rows: StandingRow[], reader: { id: string; family: string }): Standing[] {
  const xs = rows.map((r) => ({ r, xp: Math.max(0, Math.round(Number(r.xp) || 0)), solved: Math.max(0, Math.round(Number(r.solved) || 0)) }))
    .sort((a, b) => b.xp - a.xp || b.solved - a.solved || a.r.display.localeCompare(b.r.display));
  const out: Standing[] = [];
  xs.forEach((x, i) => {
    const prev = out[i - 1];
    const place = prev && prev.xp === x.xp && prev.solved === x.solved ? prev.place : i + 1;
    out.push({ display: x.r.display, xp: x.xp, solved: x.solved, me: x.r.id === reader.id, mine: x.r.family === reader.family, place });
  });
  return out;
}

/** A friendly line for the student: how far behind the next person they are, or that they lead. */
export function leagueNudge(rows: Standing[]): string {
  const i = rows.findIndex((r) => r.me);
  if (i < 0) return "";
  const me = rows[i]!;
  if (rows.length < 2) return "You're the first one here. Invite a friend's family to join!";
  if (me.place === 1) {
    const tied = rows.filter((r) => r.place === 1 && !r.me);
    if (tied.length) return `You're tied for first with ${tied[0]!.display}! One more problem breaks the tie.`;
    const gap = me.xp - rows.find((r) => r.place === 2)!.xp;
    return gap > 0 ? `You're in the lead by ${gap} XP. Keep it going!` : "You're in the lead. Keep it going!";
  }
  const ahead = rows.slice(0, i).reverse().find((r) => r.xp > me.xp || r.solved > me.solved) || rows[i - 1]!;
  const gap = ahead.xp - me.xp;
  return gap > 0 ? `${gap} XP behind ${ahead.display}! One more problem could do it.` : `Level with ${ahead.display} on XP. Solve one more to pass!`;
}
