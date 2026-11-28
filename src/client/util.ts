export const clamp = (x: number, a: number, b: number): number => Math.max(a, Math.min(b, x));
export const uid = (): string => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
export const pick = <T,>(a: readonly T[]): T => a[Math.floor(Math.random() * a.length)]!;
export const clone = <T,>(o: T): T => JSON.parse(JSON.stringify(o)) as T;
const ymd = (d: Date): string =>
  d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
/** Local date as YYYY-MM-DD, offset by `off` days. */
export function dayStr(off = 0): string {
  const d = new Date();
  d.setDate(d.getDate() + off);
  return ymd(d);
}
export function addDays(str: string, n: number): string {
  const [y, m, d] = str.split("-").map(Number);
  return ymd(new Date(y!, m! - 1, d! + n));
}
/** Seconds as m:ss. */
export const fmt = (s: number): string => {
  s = Math.max(0, Math.round(s));
  return Math.floor(s / 60) + ":" + String(s % 60).padStart(2, "0");
};
