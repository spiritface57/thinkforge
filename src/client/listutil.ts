// Small pure helpers behind the search, filter and sort toolbar (components/ListTools.tsx).

/** Lower case without accents, so "Écrire" matches "ecrire". */
export const fold = (s: string): string => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

/** True when every word of `q` appears somewhere in `text` (case- and accent-insensitive). An empty query matches everything. */
export function matchesQuery(text: string | readonly (string | null | undefined)[], q: string): boolean {
  const words = fold(q).split(/\s+/).filter(Boolean);
  if (!words.length) return true;
  const hay = fold(typeof text === "string" ? text : text.filter(Boolean).join(" \n "));
  return words.every((w) => hay.includes(w));
}

export type Cmp<T> = (a: T, b: T) => number;
export type Dir = "asc" | "desc";

const sign = (d: Dir) => (d === "asc" ? 1 : -1);
const collator = new Intl.Collator("en-CA", { sensitivity: "base", numeric: true });

/** Text order (A–Z by default), ignoring case and accents; numbers inside the text sort as numbers. */
export const byText = <T>(get: (x: T) => string, dir: Dir = "asc"): Cmp<T> => (a, b) => sign(dir) * collator.compare(get(a), get(b));

/** Number order (low to high by default). Missing values (null, undefined, NaN) always go last. */
export const byNumber = <T>(get: (x: T) => number | null | undefined, dir: Dir = "asc"): Cmp<T> => (a, b) => {
  const x = get(a), y = get(b);
  const xm = x == null || Number.isNaN(x), ym = y == null || Number.isNaN(y);
  if (xm || ym) return xm === ym ? 0 : xm ? 1 : -1;
  return sign(dir) * (x - y);
};

/** Date order (newest first by default). Takes a time in ms, a Date, or an ISO date string ("2026-12-09"). Missing or bad dates go last. */
export const byDate = <T>(get: (x: T) => number | string | Date | null | undefined, dir: Dir = "desc"): Cmp<T> =>
  byNumber((x: T) => {
    const v = get(x);
    if (v == null || v === "") return null;
    const t = typeof v === "number" ? v : v instanceof Date ? v.getTime() : Date.parse(v);
    return Number.isNaN(t) ? null : t;
  }, dir);

/** Uses the first comparator that tells the two apart. */
export const thenBy = <T>(...cmps: Cmp<T>[]): Cmp<T> => (a, b) => {
  for (const c of cmps) { const r = c(a, b); if (r) return r; }
  return 0;
};

/** A sorted copy; items the comparator calls equal keep their original order. */
export function stableSort<T>(xs: readonly T[], cmp: Cmp<T>): T[] {
  return xs.map((x, i) => [x, i] as const).sort((a, b) => cmp(a[0], b[0]) || a[1] - b[1]).map(([x]) => x);
}

/**
 * Merges stored toolbar state over the defaults. Only keys that exist in the defaults and hold strings are kept,
 * and a value outside `allowed` (when a list of allowed values is given for that key) falls back to the default.
 */
export function restoreListState<D extends Record<string, string>>(defaults: D, stored: unknown, allowed: Partial<Record<keyof D, readonly string[]>> = {}): D {
  const out = { ...defaults };
  if (!stored || typeof stored !== "object" || Array.isArray(stored)) return out;
  const src = stored as Record<string, unknown>;
  for (const k of Object.keys(defaults) as (keyof D & string)[]) {
    const v = src[k];
    if (typeof v !== "string") continue;
    const ok = allowed[k];
    if (ok && !ok.includes(v)) continue;
    out[k] = v as D[typeof k];
  }
  return out;
}

/** True when any value differs from the defaults (an all-blank search counts as no search). */
export function differsFrom<D extends Record<string, string>>(state: D, defaults: D): boolean {
  return (Object.keys(defaults) as (keyof D)[]).some((k) => (k === "q" ? state[k].trim() !== defaults[k].trim() : state[k] !== defaults[k]));
}
