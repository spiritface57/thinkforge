// App-level actions: navigation, sign-in/out, onboarding, parent settings and overrides, boot.
import { BANK, loadBank } from "./bank";
import { COACH, applyCoach, loadCoach, unreadNotes } from "./coach";
import { BLOCK_ORDER, SKILLS } from "./content";
import { setupDictation } from "./dictation";
import { S, api, chain, loadState, normalizeProfile, prof, q, render, saveProfileSoon, store, toast, type ApiError } from "./store";
import { restoreDrafts } from "./logic";
import type { BlockId, Role, Subject, View } from "./types";
import { clone } from "./util";

export function nav(v: View): void {
  if (v === "session" && !S.session) S.view = "today"; else S.view = v;
  if (v === "learn") S.learn = { tab: S.learn.tab, ctab: S.learn.ctab };
  if (v !== "session" && S.session && !S.session.problem) S.session = null;
  render(); window.scrollTo(0, 0);
  if (v === "notes" && S.role !== "parent" && unreadNotes().length) {
    // Marked read after this render, like the original: the notes keep their "New" chip until the next re-render.
    const ids = unreadNotes().map((n) => n.id);
    setTimeout(() => { const p = prof(); p.notesRead = p.notesRead || {}; ids.forEach((id) => (p.notesRead![id] = Date.now())); saveProfileSoon(); }, 0);
  }
}

export async function logout(): Promise<void> {
  try { await chain; await api("POST", "/api/logout", {}); } catch { /* signed out anyway */ }
  S.role = null; S.session = null; S.sessions = {}; S.confirm = null; S.view = "login"; render();
}
export async function parentLogin(): Promise<void> {
  try { await chain; await api("POST", "/api/logout", {}); } catch { /* signed out anyway */ }
  S.role = null; S.session = null; S.sessions = {}; S.confirm = null; S.loginRole = "parent"; S.view = "login"; render();
}

export async function login(role: Role, password: string): Promise<boolean> {
  S.loginRole = role;
  try {
    await api("POST", "/api/login", { role, password });
    S.loginErr = ""; await enter(); if (role === "parent" && S.profile) S.view = "parent"; render();
    return true;
  } catch (e) {
    S.loginErr = (e as ApiError).code === "too_many_attempts" ? "Too many tries. Wait 15 minutes." : "Wrong password."; render();
    return false;
  }
}

export function finishOnboarding(name: string, interests: string[]): void {
  S.profile = normalizeProfile({ name, interests: interests.slice(0, 12) }); store.profile(); S.view = "today"; render();
}

export interface SettingsForm {
  name: string;
  interests: string;
  blocks: Record<BlockId, string>;
  levels: Record<Subject, string>;
}
export function saveSettings(f: SettingsForm): void {
  const p = prof(); p.name = f.name.trim() || p.name;
  p.interests = f.interests.split(",").map((s) => s.trim()).filter(Boolean).slice(0, 12);
  BLOCK_ORDER.forEach((b) => { const v = Number(f.blocks[b]); if (v >= 5 && v <= 90) p.settings.blocks[b] = Math.round(v); });
  (["math", "science", "english"] as const).forEach((s) => { const v = Number(f.levels[s]); if (v) SKILLS.filter((k) => k.s === s).forEach((k) => (p.skills[k.id]!.level = v)); });
  store.profile(); toast("Settings saved"); render();
}

export function override(id: string, score: number): void {
  const a = S.attempts.find((x) => x.id === id); if (!a) return;
  a.parentScore = score; a.score = a.parentScore; q("PUT", "/api/attempts/" + a.id, clone(a)); render();
}

export async function copySummary(t: HTMLTextAreaElement | null): Promise<void> {
  try { await navigator.clipboard.writeText(t ? t.value : ""); toast("Copied"); }
  catch { if (t) { t.focus(); t.select(); } toast("Text selected. Press Ctrl+C to copy."); }
}

export async function enter(): Promise<void> {
  await Promise.all([loadState(), BANK.loaded ? null : loadBank(), COACH.loaded ? null : loadCoach().then(() => { COACH.loaded = true; })]);
  applyCoach();
  restoreDrafts();
  S.view = S.profile ? (S.role === "parent" && S.view === "parent" ? "parent" : "today") : "onboard";
}

export async function boot(): Promise<void> {
  render();
  S.cap = { dictation: setupDictation() };
  try {
    await enter();
    // Local development only: ?preview=<problem id> opens that problem as practice (for testing new bank questions).
    const pv = new URLSearchParams(location.search).get("preview");
    if (pv && /^(localhost|127\.0\.0\.1)$/.test(location.hostname) && S.profile) { const { practice } = await import("./logic"); practice(pv); }
  }
  catch (e) {
    if ((e as ApiError).status !== 401) { S.view = "login"; S.loginErr = "Could not reach the server. Check your connection and reload."; }
    else S.view = "login";
  }
  render();
}
