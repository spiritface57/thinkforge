// App state: one mutable object plus a tiny signal so React re-renders after a change.
// This mirrors the original app (mutate state, then render()), which keeps the logic port 1:1.
import { useSyncExternalStore } from "react";
import { validateAvatar, validateBoardTheme, validateUnlocks } from "./avatarmodel";
import { DEFAULT_SETTINGS, SKILLS } from "./content";
import { validateMapSeen } from "./mapmodel";
import type { Attempt, Day, Member, Mistake, Profile, Role, Session, StateResponse, Subject, View } from "./types";
import { clone, dayStr } from "./util";

export interface Dictation {
  start(): void;
  stop(): void;
}

export interface AppState {
  role: Role | null;
  /** The signed-in account and (for parents) everyone in the family. */
  user: Member | null;
  family: Member[];
  /** Parent only: the student whose progress is shown. */
  as: string | null;
  setup: { needed: boolean; legacyData: boolean; configured: boolean } | null;
  pwDialog: boolean;
  cap: { dictation?: Dictation | null };
  profile: Profile | null;
  attempts: Attempt[];
  mistakes: Record<string, Mistake>;
  days: Record<string, Day>;
  view: View;
  session: Session | null;
  /** Every open session by key, so leaving a problem never loses it. */
  sessions: Record<string, Session>;
  confirm: Confirm | null;
  /** Learn page: open tab and item. */
  learn: {
    tab: "math" | "science" | "english" | "chess" | "stump";
    ctab?: "play" | "course" | "puzzles" | "endgames" | "openings" | "ideas" | "family";
    lesson?: string; puzzle?: string; tip?: string; unit?: string; endgame?: string; opening?: string; rated?: boolean; play?: boolean;
  };
  notice: string;
  dictTarget: string | null;
  dictState: "idle" | "listening";
  dictOff?: boolean;
  idle: boolean;
  loginRole?: Role;
  loginErr?: string;
  brk?: { block: Session["block"]; left: number; tip: string } | null;
  toasts: { id: number; msg: string }[];
}

export interface Confirm {
  title: string;
  text: string;
  ok: string;
  onOk: () => void;
}

export const S: AppState = {
  role: null, user: null, family: [], as: null, setup: null, pwDialog: false, cap: {}, profile: null, attempts: [], mistakes: {}, days: {}, view: "loading", session: null, sessions: {}, confirm: null, learn: { tab: "math" },
  notice: "", dictTarget: null, dictState: "idle", idle: false, toasts: [],
};

// ---- signals ----
function signal() {
  let v = 0;
  const ls = new Set<() => void>();
  return {
    emit() { v++; ls.forEach((l) => l()); },
    use() {
      return useSyncExternalStore((l) => { ls.add(l); return () => { ls.delete(l); }; }, () => v);
    },
  };
}
const main = signal();
/** Re-render the whole app (the old `render()`). */
export const render = (): void => main.emit();
export const useRender = (): number => main.use();
/** Once per second while a block timer or break timer runs. */
export const tick = signal();
/** HUD minutes (refreshed every 30 s while working, and after saving a result). */
export const hud = signal();

/** Ask "are you sure?" before an action that can't be undone. */
export function ask(c: Confirm): void { S.confirm = c; render(); }

// ---- toasts (own signal, so a toast does not re-render the page) ----
export const toastSig = signal();
let toastId = 0;
export function toast(msg: string): void {
  const id = ++toastId;
  S.toasts = [...S.toasts, { id, msg }];
  toastSig.emit();
  setTimeout(() => { S.toasts = S.toasts.filter((t) => t.id !== id); toastSig.emit(); }, 3200);
}

// ---- server ----
export interface ApiError { code: string; status: number }

const STUDENT_DATA = /^\/api\/(state|profile|days|attempts|mistakes)(\/|$)/;
export async function api<T = unknown>(method: string, url: string, body?: unknown): Promise<T> {
  // A parent reads and writes the progress of the student chosen in the dashboard.
  if (S.role === "parent" && S.as && STUDENT_DATA.test(url)) url += (url.includes("?") ? "&" : "?") + "as=" + encodeURIComponent(S.as);
  const r = await fetch(url, {
    method,
    headers: body !== undefined ? { "Content-Type": "application/json" } : {},
    body: body !== undefined ? JSON.stringify(body) : undefined,
    credentials: "same-origin",
  });
  let data: unknown = null;
  try { data = await r.json(); } catch { /* empty body */ }
  if (r.status === 401 && !/\/(login|register|setup|password)$/.test(url)) { S.role = null; S.user = null; S.view = "login"; render(); }
  if (!r.ok) throw { code: (data as { code?: string } | null)?.code || "upstream_error", status: r.status } satisfies ApiError;
  return data as T;
}

/** Write queue: saves run one after another, in order. */
export let chain: Promise<unknown> = Promise.resolve();
export function q(method: string, url: string, body?: unknown): Promise<unknown> {
  chain = chain.then(() => api(method, url, body)).catch((e: ApiError) => {
    console.warn("save failed", e);
    if (e.status !== 401) toast("Could not save progress. Check your connection.");
  });
  return chain;
}

export const store = {
  profile() { q("PUT", "/api/profile", clone(S.profile)); },
  day(date: string) { const d = S.days[date]; if (d) q("PUT", "/api/days/" + date, clone(d)); },
  attempt(a: Attempt) { S.attempts.unshift(a); q("PUT", "/api/attempts/" + a.id, clone(a)); },
  mistake(m: Mistake) { S.mistakes[m.id] = m; q("PUT", "/api/mistakes/" + m.id, clone(m)); },
  dropMistake(id: string) { delete S.mistakes[id]; q("DELETE", "/api/mistakes/" + id); },
};
let profTimer: ReturnType<typeof setTimeout> | undefined;
export function saveProfileSoon(): void { clearTimeout(profTimer); profTimer = setTimeout(() => store.profile(), 700); }

export function normalizeProfile(input: Partial<Profile> | null | undefined): Profile {
  const p = (input || {}) as Profile;
  p.name = p.name || ""; p.interests = p.interests || []; p.xp = p.xp || 0; p.streak = p.streak || 0; p.lastDay = p.lastDay || "";
  p.badges = p.badges || {}; p.skills = p.skills || {}; p.stats = Object.assign({ solved: 0, nohint: 0, fixed: 0, writing: 0 }, p.stats || {});
  p.settings = Object.assign(clone(DEFAULT_SETTINGS), p.settings || {}); p.settings.blocks = Object.assign(clone(DEFAULT_SETTINGS.blocks), p.settings.blocks || {});
  p.boss = p.boss || { day: "", done: false }; p.pin = p.pin || ""; p.createdAt = p.createdAt || Date.now();
  SKILLS.forEach((s) => { if (!p.skills[s.id]) p.skills[s.id] = { level: s.stretch ? 1.6 : 2, n: 0, good: 0, last: 0 }; });
  // Adventure map and avatar: unknown values fall back to defaults.
  p.avatar = validateAvatar(p.avatar); p.boardTheme = validateBoardTheme(p.boardTheme);
  if (p.map !== undefined) p.map = validateMapSeen(p.map);
  if (p.unlocks !== undefined) p.unlocks = validateUnlocks(p.unlocks);
  return p;
}

export async function loadState(): Promise<void> {
  const st = await api<StateResponse>("GET", "/api/state");
  S.role = st.role;
  S.profile = st.profile ? normalizeProfile(st.profile) : null;
  S.days = st.days || {}; S.attempts = st.attempts || []; S.mistakes = st.mistakes || {};
  // Region boss wins started being counted with the map; earlier wins are found in the history once.
  if (S.profile && !S.profile.bossWins) {
    const w: Partial<Record<Subject, number>> = {};
    for (const a of S.attempts) if (a.boss && !a.practice && a.score >= 70) w[a.subj] = (w[a.subj] || 0) + 1;
    S.profile.bossWins = w;
  }
}

/** Today's day record (created on first use). */
export function today(): Day {
  const k = dayStr();
  if (!S.days[k]) S.days[k] = { date: k, sec: { math: 0, science: 0, english: 0, review: 0 }, solved: 0, xp: 0 };
  return S.days[k];
}

/** The signed-in profile; views that call this only render once a profile exists. */
export const prof = (): Profile => S.profile!;
