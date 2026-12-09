// App-level actions: navigation, sign-in/out, onboarding, parent settings and overrides, boot.
import { BANK, loadBank } from "./bank";
import { applyCoach, loadCoach, unreadNotes } from "./coach";
import { BLOCK_ORDER, SKILLS } from "./content";
import { setupDictation } from "./dictation";
import { clearFamily, loadFamily } from "./family";
import { S, api, chain, loadState, normalizeProfile, prof, q, render, saveProfileSoon, store, toast, type ApiError } from "./store";
import { restoreDrafts } from "./logic";
import type { BlockId, Member, Subject, View } from "./types";
import { clone } from "./util";

export function nav(v: View): void {
  if (v === "session" && !S.session) S.view = "today"; else S.view = v;
  if (v === "learn") S.learn = { tab: S.learn.tab, ctab: S.learn.ctab };
  if (v !== "session" && S.session && !S.session.problem) S.session = null;
  render(); window.scrollTo(0, 0);
  if (v === "today" || v === "notes" || v === "parent" || v === "learn" || v === "history" || v === "games") void loadFamily(true);
  if (v === "notes" && S.role !== "parent" && unreadNotes().length) {
    // Marked read after this render, like the original: the notes keep their "New" chip until the next re-render.
    const ids = unreadNotes().map((n) => n.id);
    setTimeout(() => { const p = prof(); p.notesRead = p.notesRead || {}; ids.forEach((id) => (p.notesRead![id] = Date.now())); saveProfileSoon(); }, 0);
  }
}

const clearSignedIn = () => {
  S.role = null; S.user = null; S.family = []; S.as = null; S.profile = null; S.attempts = []; S.mistakes = {}; S.days = {};
  S.session = null; S.sessions = {}; S.confirm = null; S.pwDialog = false; clearFamily();
};
export async function logout(): Promise<void> {
  try { await chain; await api("POST", "/api/logout", {}); } catch { /* signed out anyway */ }
  clearSignedIn(); S.view = "login"; render();
}
/** From a student's screen: sign out so a parent can sign in. */
export async function parentLogin(): Promise<void> { await logout(); }

const ERR: Record<string, string> = {
  too_many_attempts: "Too many tries. Wait 15 minutes.", bad_credentials: "Wrong username or password.",
  bad_invite: "That invite code is not valid, already used or expired. Ask your parent for a new one.",
  taken: "That username is taken. Try another.", bad_username: "Usernames are 3 to 24 letters, numbers, dots, dashes or underscores, starting with a letter or number.",
  bad_password: "Passwords need at least 6 characters.", bad_display: "Enter a name (up to 30 characters).",
  already_set_up: "Accounts are already set up. Sign in instead.", server_config: "The server has no PARENT_PASSWORD secret for the first setup.",
};
const errText = (e: unknown) => ERR[(e as ApiError).code] || ((e as ApiError).status ? "Something went wrong. Try again." : "Could not reach the server. Check your connection.");

async function afterSignIn(): Promise<void> { S.loginErr = ""; S.setup = null; await enter(); render(); }

export async function login(username: string, password: string): Promise<boolean> {
  try { await api("POST", "/api/login", { username, password }); await afterSignIn(); return true; }
  catch (e) { S.loginErr = errText(e); render(); return false; }
}
export async function register(f: { code: string; display: string; username: string; password: string }): Promise<boolean> {
  try { await api("POST", "/api/register", f); await afterSignIn(); return true; }
  catch (e) { S.loginErr = errText(e); render(); return false; }
}
export async function setupAccounts(f: { setupPassword: string; parent: { display: string; username: string; password: string }; student: { display: string; username: string; password: string } | null }): Promise<boolean> {
  try { await api("POST", "/api/setup", f); await afterSignIn(); return true; }
  catch (e) { S.loginErr = errText(e); render(); return false; }
}
export async function changePassword(old: string, password: string): Promise<string | null> {
  try { await api("POST", "/api/password", { old, password }); return null; } catch (e) { return errText(e); }
}

/* ---- family (parent) ---- */
export interface Invite { code: string; role: "student" | "parent"; created: number; expires: number }
export async function listInvites(): Promise<Invite[]> { return (await api<{ invites: Invite[] }>("GET", "/api/invites")).invites; }
export async function createInvite(role: "student" | "parent"): Promise<Invite | string> {
  try { return await api<Invite>("POST", "/api/invites", { role }); } catch (e) { return (e as ApiError).code === "too_many_invites" ? "You already have 10 open codes. Cancel some first." : errText(e); }
}
export async function revokeInvite(code: string): Promise<void> { await api("DELETE", "/api/invites/" + encodeURIComponent(code)); }
export async function resetStudentPassword(id: string, password: string): Promise<string | null> {
  try { await api("POST", `/api/members/${encodeURIComponent(id)}/password`, { password }); return null; } catch (e) { return errText(e); }
}
export const students = () => S.family.filter((m) => m.role === "student");
/** Parent: show another student's progress. */
export async function switchStudent(id: string): Promise<void> {
  await chain; S.as = id; try { localStorage.setItem("tf-as", id); } catch { /* storage blocked */ }
  S.session = null; S.sessions = {}; await loadStudent(); S.view = "parent"; render();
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

/** Loads the acting student's progress (own for a student, the chosen child for a parent) and their coach notes. */
async function loadStudent(): Promise<void> {
  if (S.role === "parent" && !S.as) { S.profile = null; S.attempts = []; S.mistakes = {}; S.days = {}; return; }
  const who = S.role === "parent" ? S.family.find((m) => m.id === S.as)?.username : S.user?.username;
  await Promise.all([loadState(), BANK.loaded ? null : loadBank(), loadCoach(who || "")]);
  applyCoach();
  restoreDrafts();
}

export async function enter(): Promise<void> {
  const me = await api<{ user: Member; family: Member[] }>("GET", "/api/me");
  S.user = me.user; S.family = me.family; S.role = me.user.role === "parent" ? "parent" : "kid";
  if (S.role === "parent") {
    let saved = ""; try { saved = localStorage.getItem("tf-as") || ""; } catch { /* storage blocked */ }
    const kids = students(); S.as = kids.some((k) => k.id === saved) ? saved : kids[0]?.id || null;
  }
  await loadStudent();
  void loadFamily();
  S.view = S.role === "parent" ? "parent" : S.profile ? "today" : "onboard";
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
    else {
      S.view = "login";
      try { S.setup = await api("GET", "/api/setup"); } catch { S.setup = null; }
    }
  }
  render();
}
