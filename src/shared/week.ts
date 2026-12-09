// Calendar weeks (Monday to Sunday) on plain YYYY-MM-DD strings, shared by the worker, the client and the tests.
// Dates are the student's local dates (that's how days_u rows are keyed), so the client says which Monday it means.

export const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

const parse = (s: string): [number, number, number] => s.split("-").map(Number) as [number, number, number];
const fmt = (t: number): string => new Date(t).toISOString().slice(0, 10);

/** Is this a real calendar date in YYYY-MM-DD form? */
export function isDateStr(s: unknown): s is string {
  if (typeof s !== "string" || !DATE_RE.test(s)) return false;
  const [y, m, d] = parse(s);
  return fmt(Date.UTC(y, m - 1, d)) === s;
}

/** `s` plus `n` days. */
export function addDaysStr(s: string, n: number): string {
  const [y, m, d] = parse(s);
  return fmt(Date.UTC(y, m - 1, d + n));
}

/** The Monday on or before `s`. */
export function mondayOf(s: string): string {
  const [y, m, d] = parse(s);
  const dow = new Date(Date.UTC(y, m - 1, d)).getUTCDay(); // 0 = Sunday
  return addDaysStr(s, -((dow + 6) % 7));
}

export const isMonday = (s: string): boolean => isDateStr(s) && mondayOf(s) === s;

/** First and last date of the week that starts on `monday`. */
export const weekDates = (monday: string): { from: string; to: string } => ({ from: monday, to: addDaysStr(monday, 6) });

/**
 * The week as timestamps: local midnight Monday to local midnight next Monday, for a client whose
 * `Date.getTimezoneOffset()` is `tzOffsetMin` (minutes behind UTC, e.g. 300 for UTC-5).
 */
export function weekRangeMs(monday: string, tzOffsetMin: number): { start: number; end: number } {
  const [y, m, d] = parse(monday);
  const start = Date.UTC(y, m - 1, d) + tzOffsetMin * 60_000;
  return { start, end: start + 7 * 864e5 };
}

/** UTC date string of a timestamp (the server's idea of "today"). */
export const utcDate = (t: number): string => fmt(t);
