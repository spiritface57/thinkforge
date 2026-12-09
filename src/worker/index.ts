// Thinkforge on Cloudflare Workers: the built client from ./dist (static assets), progress in D1,
// problems come from the weekly bank in public/bank (no AI at runtime).
//
// Accounts: families of parents and students. A parent creates invite codes; anyone with a code
// registers with their own username and password (PBKDF2-hashed). Every progress row has a user_id.
// The first parent account is created once through /api/setup, protected by the PARENT_PASSWORD
// secret; that step also moves any data from the old single-student version into the new student.

import { ITEM_ID_RE, checkDelete, checkWrite, forReader, isKind, visibleTo, type ItemKind, type StoredItem } from "./items";
import { MAX_FAMILIES_PER_LEAGUE, MAX_LEAGUES_PER_FAMILY, leagueCode, leagueName, normalizeCode, standings, type StandingRow } from "./leagues";
import { addDaysStr, isMonday, mondayOf, utcDate, weekDates, weekRangeMs } from "../shared/week";

export interface Env {
  DB: D1Database;
  ASSETS: Fetcher;
  /** Only used for the one-time setup of the first parent account. */
  PARENT_PASSWORD?: string;
  KID_PASSWORD?: string;
}

type JsonObject = Record<string, unknown>;
type DbRole = "parent" | "student";
interface User { id: string; username: string; display: string; role: DbRole; family: string }

const SESSION_DAYS = 30;
const ID_RE = /^[A-Za-z0-9_-]{1,64}$/;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const USER_RE = /^[a-z0-9][a-z0-9_.-]{2,23}$/;
const PBKDF2_ITER = 20000; // kept modest for the Workers free-plan CPU limit; stored per user so it can be raised later
const INVITE_DAYS = 7;

const isObj = (v: unknown): v is JsonObject => !!v && typeof v === "object" && !Array.isArray(v);
const json = (data: unknown, status = 200, headers: Record<string, string> = {}): Response =>
  new Response(JSON.stringify(data), { status, headers: { "Content-Type": "application/json", "Cache-Control": "no-store", ...headers } });
const bad = (code: string, status = 400) => json({ code }, status);

export const SECURITY_HEADERS: Record<string, string> = {
  "X-Content-Type-Options": "nosniff",
  "Referrer-Policy": "same-origin",
  "X-Frame-Options": "DENY",
  "Content-Security-Policy":
    "default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src https://fonts.gstatic.com; img-src 'self' data:; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'",
};
function withSecurity(res: Response): Response {
  const r = new Response(res.body, res);
  for (const [k, v] of Object.entries(SECURITY_HEADERS)) r.headers.set(k, v);
  return r;
}

/* ---------------- crypto helpers ---------------- */
const hex = (b: Uint8Array) => [...b].map((x) => x.toString(16).padStart(2, "0")).join("");
const unhex = (s: string) => new Uint8Array((s.match(/../g) || []).map((h) => parseInt(h, 16)));
function randomBytes(n: number): Uint8Array { const b = new Uint8Array(n); crypto.getRandomValues(b); return b; }
const randomToken = () => hex(randomBytes(32));
const newId = () => hex(randomBytes(9));
function inviteCode(): string {
  const A = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; const b = randomBytes(8);
  const s = [...b].map((x) => A[x % A.length]).join(""); return s.slice(0, 4) + "-" + s.slice(4);
}
async function pbkdf2(password: string, salt: Uint8Array, iter: number): Promise<Uint8Array> {
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(password), "PBKDF2", false, ["deriveBits"]);
  return new Uint8Array(await crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt, iterations: iter }, key, 256));
}
function sameBytes(a: Uint8Array, b: Uint8Array): boolean { if (a.length !== b.length) return false; let d = 0; for (let i = 0; i < a.length; i++) d |= a[i]! ^ b[i]!; return d === 0; }
async function sha256(s: string): Promise<Uint8Array> { return new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s))); }
async function safeEqual(a: string, b: string): Promise<boolean> { return sameBytes(await sha256(a), await sha256(b)); }
async function hashPassword(pw: string): Promise<{ salt: string; hash: string; iter: number }> {
  const salt = randomBytes(16); return { salt: hex(salt), hash: hex(await pbkdf2(pw, salt, PBKDF2_ITER)), iter: PBKDF2_ITER };
}

function readCookie(req: Request, name: string): string {
  const raw = req.headers.get("Cookie") || "";
  for (const part of raw.split(";")) { const [k, ...v] = part.trim().split("="); if (k === name) return decodeURIComponent(v.join("=")); }
  return "";
}
function sessionCookie(req: Request, token: string, maxAge: number): string {
  const secure = new URL(req.url).protocol === "https:" ? "; Secure" : "";
  return `tf_session=${token}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${maxAge}${secure}`;
}
async function readBody(req: Request): Promise<JsonObject> { try { const b = await req.json(); return isObj(b) ? b : {}; } catch { return {}; } }
const str = (v: unknown, max = 200) => (typeof v === "string" ? v.trim().slice(0, max) : "");

/* ---------------- schema (idempotent, once per isolate) ---------------- */
let schemaReady: Promise<void> | null = null;
function ensureSchema(DB: D1Database): Promise<void> {
  if (schemaReady) return schemaReady;
  schemaReady = (async () => {
    await DB.batch([
      DB.prepare("CREATE TABLE IF NOT EXISTS kv (k TEXT PRIMARY KEY, v TEXT NOT NULL)"),
      DB.prepare("CREATE TABLE IF NOT EXISTS days (date TEXT PRIMARY KEY, v TEXT NOT NULL)"),
      DB.prepare("CREATE TABLE IF NOT EXISTS attempts (id TEXT PRIMARY KEY, ts INTEGER NOT NULL, v TEXT NOT NULL)"),
      DB.prepare("CREATE TABLE IF NOT EXISTS mistakes (id TEXT PRIMARY KEY, v TEXT NOT NULL)"),
      DB.prepare("CREATE TABLE IF NOT EXISTS sessions (token TEXT PRIMARY KEY, role TEXT NOT NULL, exp INTEGER NOT NULL)"),
      DB.prepare("CREATE TABLE IF NOT EXISTS login_failures (ip TEXT PRIMARY KEY, n INTEGER NOT NULL, first INTEGER NOT NULL)"),
      DB.prepare("CREATE TABLE IF NOT EXISTS users (id TEXT PRIMARY KEY, username TEXT NOT NULL UNIQUE, display TEXT NOT NULL, role TEXT NOT NULL, family TEXT NOT NULL, salt TEXT NOT NULL, hash TEXT NOT NULL, iter INTEGER NOT NULL, created INTEGER NOT NULL)"),
      DB.prepare("CREATE TABLE IF NOT EXISTS invites (code TEXT PRIMARY KEY, family TEXT NOT NULL, role TEXT NOT NULL, created_by TEXT NOT NULL, created INTEGER NOT NULL, expires INTEGER NOT NULL, used_by TEXT, used_at INTEGER)"),
      DB.prepare("CREATE TABLE IF NOT EXISTS days_u (user_id TEXT NOT NULL, date TEXT NOT NULL, v TEXT NOT NULL, PRIMARY KEY (user_id, date))"),
      DB.prepare("CREATE TABLE IF NOT EXISTS family_items (id TEXT PRIMARY KEY, family TEXT NOT NULL, kind TEXT NOT NULL, owner TEXT NOT NULL, data TEXT NOT NULL, created INTEGER NOT NULL, updated INTEGER NOT NULL)"),
      DB.prepare("CREATE TABLE IF NOT EXISTS leagues (id TEXT PRIMARY KEY, name TEXT NOT NULL, code TEXT NOT NULL UNIQUE, created_by_family TEXT NOT NULL, created INTEGER NOT NULL)"),
      DB.prepare("CREATE TABLE IF NOT EXISTS league_members (league_id TEXT NOT NULL, family TEXT NOT NULL, joined INTEGER NOT NULL, PRIMARY KEY (league_id, family))"),
    ]);
    for (const t of ["attempts", "mistakes", "sessions"]) {
      const cols = await DB.prepare(`PRAGMA table_info(${t})`).all<{ name: string }>();
      if (!cols.results.some((c) => c.name === "user_id")) await DB.prepare(`ALTER TABLE ${t} ADD COLUMN user_id TEXT`).run();
    }
    await DB.batch([
      DB.prepare("CREATE INDEX IF NOT EXISTS attempts_user_ts ON attempts(user_id, ts)"),
      DB.prepare("CREATE INDEX IF NOT EXISTS mistakes_user ON mistakes(user_id)"),
      DB.prepare("CREATE INDEX IF NOT EXISTS users_family ON users(family)"),
      DB.prepare("CREATE INDEX IF NOT EXISTS family_items_kind ON family_items(family, kind, created)"),
      // One daily duel per family and date, even if two members start it at the same moment.
      DB.prepare("CREATE UNIQUE INDEX IF NOT EXISTS family_items_duel_day ON family_items(family, json_extract(data, '$.date')) WHERE kind = 'duel'"),
      DB.prepare("CREATE INDEX IF NOT EXISTS league_members_family ON league_members(family)"),
    ]);
  })().catch((e) => { schemaReady = null; throw e; });
  return schemaReady;
}

/* ---------------- rate limiting ---------------- */
async function limited(DB: D1Database, key: string, max: number): Promise<boolean> {
  const f = await DB.prepare("SELECT n, first FROM login_failures WHERE ip = ?").bind(key).first<{ n: number; first: number }>();
  return !!f && Date.now() - f.first < 15 * 60_000 && f.n >= max;
}
async function fail(DB: D1Database, key: string): Promise<void> {
  await DB.prepare("INSERT INTO login_failures (ip, n, first) VALUES (?, 1, ?) ON CONFLICT(ip) DO UPDATE SET n = CASE WHEN ? - first < 900000 THEN n + 1 ELSE 1 END, first = CASE WHEN ? - first < 900000 THEN first ELSE ? END")
    .bind(key, Date.now(), Date.now(), Date.now(), Date.now()).run();
}

/* ---------------- sessions ---------------- */
async function startSession(req: Request, DB: D1Database, u: User): Promise<Response> {
  const token = randomToken();
  await DB.batch([
    DB.prepare("DELETE FROM sessions WHERE exp < ?").bind(Date.now()),
    DB.prepare("INSERT INTO sessions (token, role, exp, user_id) VALUES (?, ?, ?, ?)").bind(token, u.role, Date.now() + SESSION_DAYS * 864e5, u.id),
  ]);
  return json({ user: publicUser(u) }, 200, { "Set-Cookie": sessionCookie(req, token, SESSION_DAYS * 86400) });
}
async function getUser(req: Request, DB: D1Database): Promise<User | null> {
  const token = readCookie(req, "tf_session"); if (!token) return null;
  return await DB.prepare("SELECT u.id, u.username, u.display, u.role, u.family FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token = ? AND s.exp > ?")
    .bind(token, Date.now()).first<User>();
}
const publicUser = (u: User) => ({ id: u.id, username: u.username, display: u.display, role: u.role });

function checkNewCredentials(username: string, password: string, display: string): string | null {
  if (!USER_RE.test(username)) return "bad_username";
  if (password.length < 6 || password.length > 128) return "bad_password";
  if (!display || display.length > 30) return "bad_display";
  return null;
}
async function createUser(DB: D1Database, o: { username: string; password: string; display: string; role: DbRole; family: string }): Promise<User | "taken"> {
  const exists = await DB.prepare("SELECT 1 FROM users WHERE username = ?").bind(o.username).first();
  if (exists) return "taken";
  const h = await hashPassword(o.password); const u: User = { id: newId(), username: o.username, display: o.display, role: o.role, family: o.family };
  await DB.prepare("INSERT INTO users (id, username, display, role, family, salt, hash, iter, created) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)")
    .bind(u.id, u.username, u.display, u.role, u.family, h.salt, h.hash, h.iter, Date.now()).run();
  return u;
}

/* ---------------- weeks and chess numbers ---------------- */
/** ?week=<Monday> from the client (its local week), or the current UTC week. Never more than a day ahead or 12 weeks back. */
function weekParam(url: URL): string {
  const now = Date.now(), cur = mondayOf(utcDate(now)), w = url.searchParams.get("week") || "";
  if (!isMonday(w)) return cur;
  return w > addDaysStr(utcDate(now), 1) || w < addDaysStr(cur, -84) ? cur : w;
}
interface ChessNums { rating?: number; solved?: Record<string, { ts?: number }>; rated?: Record<string, { ts?: number; ok?: boolean }> }
function chessOf(prof: string): ChessNums | null {
  try { const c = (JSON.parse(prof) as { chess?: unknown }).chess; return isObj(c) ? (c as ChessNums) : null; } catch { return null; }
}
/** Classic puzzles solved plus rated puzzles solved cleanly, with a time inside [start, end). */
function puzzlesIn(c: ChessNums, start: number, end: number): number {
  const inWeek = (t?: number) => typeof t === "number" && t >= start && t < end;
  return Object.values(c.solved || {}).filter((x) => inWeek(x?.ts)).length + Object.values(c.rated || {}).filter((x) => x?.ok && inWeek(x.ts)).length;
}

/* ---------------- API ---------------- */
async function handleApi(req: Request, env: Env, url: URL): Promise<Response> {
  const p = url.pathname, m = req.method, DB = env.DB;
  await ensureSchema(DB);
  const ip = req.headers.get("CF-Connecting-IP") || "local";

  // First-time setup: is there any account yet?
  if (p === "/api/setup" && m === "GET") {
    const n = await DB.prepare("SELECT COUNT(*) AS n FROM users").first<{ n: number }>();
    const legacy = await DB.prepare("SELECT 1 FROM kv WHERE k = 'profile'").first();
    return json({ needed: !n || n.n === 0, legacyData: !!legacy, configured: !!env.PARENT_PASSWORD });
  }
  if (p === "/api/setup" && m === "POST") {
    if (await limited(DB, "ip:" + ip, 8)) return bad("too_many_attempts", 429);
    const n = await DB.prepare("SELECT COUNT(*) AS n FROM users").first<{ n: number }>();
    if (n && n.n > 0) return bad("already_set_up", 409);
    if (!env.PARENT_PASSWORD) return bad("server_config", 500);
    const b = await readBody(req);
    if (!(await safeEqual(str(b.setupPassword, 200), env.PARENT_PASSWORD.trim()))) { await fail(DB, "ip:" + ip); return bad("bad_credentials", 401); }
    const par = isObj(b.parent) ? b.parent : {}, kid = isObj(b.student) ? b.student : null;
    const pu = { username: str(par.username, 24).toLowerCase(), password: str(par.password, 128), display: str(par.display, 30) };
    const e1 = checkNewCredentials(pu.username, pu.password, pu.display); if (e1) return bad(e1);
    let ku: typeof pu | null = null;
    if (kid) { ku = { username: str(kid.username, 24).toLowerCase(), password: str(kid.password, 128), display: str(kid.display, 30) }; const e2 = checkNewCredentials(ku.username, ku.password, ku.display); if (e2) return bad(e2); if (ku.username === pu.username) return bad("taken"); }
    const family = newId();
    const parent = await createUser(DB, { ...pu, role: "parent", family }); if (parent === "taken") return bad("taken");
    if (ku) {
      const student = await createUser(DB, { ...ku, role: "student", family }); if (student === "taken") return bad("taken");
      // Move the old single-student data into this student.
      const prof = await DB.prepare("SELECT v FROM kv WHERE k = 'profile'").first<{ v: string }>();
      await DB.batch([
        ...(prof ? [DB.prepare("INSERT OR REPLACE INTO kv (k, v) VALUES (?, ?)").bind("profile:" + student.id, prof.v)] : []),
        DB.prepare("INSERT OR IGNORE INTO days_u (user_id, date, v) SELECT ?, date, v FROM days").bind(student.id),
        DB.prepare("UPDATE attempts SET user_id = ? WHERE user_id IS NULL").bind(student.id),
        DB.prepare("UPDATE mistakes SET user_id = ? WHERE user_id IS NULL").bind(student.id),
      ]);
    }
    return startSession(req, DB, parent);
  }

  if (p === "/api/login" && m === "POST") {
    const b = await readBody(req); const username = str(b.username, 24).toLowerCase(), password = str(b.password, 128);
    if (await limited(DB, "ip:" + ip, 10) || await limited(DB, "u:" + username, 8)) return bad("too_many_attempts", 429);
    const row = await DB.prepare("SELECT id, username, display, role, family, salt, hash, iter FROM users WHERE username = ?").bind(username)
      .first<User & { salt: string; hash: string; iter: number }>();
    // Always do the hashing work so a missing user takes as long as a wrong password.
    const calc = await pbkdf2(password, row ? unhex(row.salt) : randomBytes(16), row ? row.iter : PBKDF2_ITER);
    if (!row || !sameBytes(calc, unhex(row.hash))) { await fail(DB, "ip:" + ip); await fail(DB, "u:" + username); return bad("bad_credentials", 401); }
    await DB.prepare("DELETE FROM login_failures WHERE ip = ?").bind("u:" + username).run();
    return startSession(req, DB, row);
  }

  if (p === "/api/register" && m === "POST") {
    if (await limited(DB, "ip:" + ip, 10)) return bad("too_many_attempts", 429);
    const b = await readBody(req);
    const code = str(b.code, 20).toUpperCase().replace(/\s/g, "");
    const inv = await DB.prepare("SELECT code, family, role, expires, used_by FROM invites WHERE code = ?").bind(code).first<{ code: string; family: string; role: DbRole; expires: number; used_by: string | null }>();
    if (!inv || inv.used_by || inv.expires < Date.now()) { await fail(DB, "ip:" + ip); return bad("bad_invite", 400); }
    const nu = { username: str(b.username, 24).toLowerCase(), password: str(b.password, 128), display: str(b.display, 30) };
    const e = checkNewCredentials(nu.username, nu.password, nu.display); if (e) return bad(e);
    const u = await createUser(DB, { ...nu, role: inv.role, family: inv.family }); if (u === "taken") return bad("taken");
    // Single use: only succeeds if nobody used the code in the meantime.
    const upd = await DB.prepare("UPDATE invites SET used_by = ?, used_at = ? WHERE code = ? AND used_by IS NULL").bind(u.id, Date.now(), code).run();
    if (!upd.meta.changes) { await DB.prepare("DELETE FROM users WHERE id = ?").bind(u.id).run(); return bad("bad_invite"); }
    return startSession(req, DB, u);
  }

  if (p === "/api/logout" && m === "POST") {
    const token = readCookie(req, "tf_session");
    if (token) await DB.prepare("DELETE FROM sessions WHERE token = ?").bind(token).run();
    return json({ ok: true }, 200, { "Set-Cookie": sessionCookie(req, "", 0) });
  }

  const me = await getUser(req, DB);
  if (!me) return bad("unauthenticated", 401);
  const isParent = me.role === "parent";

  if (p === "/api/me" && m === "GET") {
    // Everyone sees who is in their family (for duels, games and notes); only parents see usernames.
    const fam = (await DB.prepare("SELECT id, username, display, role FROM users WHERE family = ? ORDER BY role DESC, created").bind(me.family).all<User>()).results;
    return json({ user: publicUser(me), family: fam.map((u) => (isParent ? publicUser(u) : { ...publicUser(u), username: "" })) });
  }

  if (p === "/api/password" && m === "POST") {
    const b = await readBody(req); const old = str(b.old, 128), nw = str(b.password, 128);
    if (await limited(DB, "u:" + me.username, 8)) return bad("too_many_attempts", 429);
    const row = await DB.prepare("SELECT salt, hash, iter FROM users WHERE id = ?").bind(me.id).first<{ salt: string; hash: string; iter: number }>();
    if (!row || !sameBytes(await pbkdf2(old, unhex(row.salt), row.iter), unhex(row.hash))) { await fail(DB, "u:" + me.username); return bad("bad_credentials", 401); }
    if (nw.length < 6 || nw.length > 128) return bad("bad_password");
    const h = await hashPassword(nw);
    await DB.prepare("UPDATE users SET salt = ?, hash = ?, iter = ? WHERE id = ?").bind(h.salt, h.hash, h.iter, me.id).run();
    return json({ ok: true });
  }

  let mm: RegExpMatchArray | null;
  // ---- parent-only family management ----
  if (p === "/api/invites" || p.startsWith("/api/invites/") || p.startsWith("/api/members/")) {
    if (!isParent) return bad("forbidden", 403);
    if (p === "/api/invites" && m === "GET") {
      const r = await DB.prepare("SELECT code, role, created, expires FROM invites WHERE family = ? AND used_by IS NULL AND expires > ? ORDER BY created DESC").bind(me.family, Date.now()).all();
      return json({ invites: r.results });
    }
    if (p === "/api/invites" && m === "POST") {
      const b = await readBody(req); const role: DbRole = b.role === "parent" ? "parent" : "student";
      const open = await DB.prepare("SELECT COUNT(*) AS n FROM invites WHERE family = ? AND used_by IS NULL AND expires > ?").bind(me.family, Date.now()).first<{ n: number }>();
      if (open && open.n >= 10) return bad("too_many_invites", 429);
      const code = inviteCode(), expires = Date.now() + INVITE_DAYS * 864e5;
      await DB.prepare("INSERT INTO invites (code, family, role, created_by, created, expires) VALUES (?, ?, ?, ?, ?, ?)").bind(code, me.family, role, me.id, Date.now(), expires).run();
      return json({ code, role, expires });
    }
    if ((mm = p.match(/^\/api\/invites\/([A-Z0-9-]{4,12})$/)) && m === "DELETE") {
      await DB.prepare("DELETE FROM invites WHERE code = ? AND family = ? AND used_by IS NULL").bind(mm[1], me.family).run();
      return json({ ok: true });
    }
    if ((mm = p.match(/^\/api\/members\/([a-f0-9]{18})\/password$/)) && m === "POST") {
      const t = await DB.prepare("SELECT id, role FROM users WHERE id = ? AND family = ?").bind(mm[1], me.family).first<{ id: string; role: DbRole }>();
      if (!t || t.role !== "student") return bad("forbidden", 403);
      const nw = str((await readBody(req)).password, 128); if (nw.length < 6) return bad("bad_password");
      const h = await hashPassword(nw);
      await DB.batch([
        DB.prepare("UPDATE users SET salt = ?, hash = ?, iter = ? WHERE id = ?").bind(h.salt, h.hash, h.iter, t.id),
        DB.prepare("DELETE FROM sessions WHERE user_id = ?").bind(t.id),
      ]);
      return json({ ok: true });
    }
    return bad("not_found", 404);
  }

  // ---- family items: rewards, notes and stumps shared inside one family (rules in items.ts) ----
  if (p === "/api/items" && m === "GET") {
    const kind = url.searchParams.get("kind");
    if (!isKind(kind)) return bad("invalid");
    const r = await DB.prepare("SELECT id, kind, owner, data, created, updated FROM family_items WHERE family = ? AND kind = ? ORDER BY created DESC LIMIT 200")
      .bind(me.family, kind).all<{ id: string; kind: ItemKind; owner: string; data: string; created: number; updated: number }>();
    const now = Date.now();
    const items = r.results.map((x) => ({ ...x, data: JSON.parse(x.data) as JsonObject })).filter((x) => visibleTo(me, x)).map((x) => ({ ...x, data: forReader(me, x, now) }));
    return json({ items });
  }
  if ((mm = p.match(/^\/api\/items\/([^/]+)$/)) && (m === "PUT" || m === "DELETE")) {
    const id = mm[1]!;
    if (!ITEM_ID_RE.test(id)) return bad("invalid");
    const row = await DB.prepare("SELECT family, kind, owner, data, updated FROM family_items WHERE id = ?").bind(id).first<{ family: string; kind: ItemKind; owner: string; data: string; updated: number }>();
    if (row && row.family !== me.family) return bad("forbidden", 403);
    const existing: StoredItem | null = row ? { kind: row.kind, owner: row.owner, data: JSON.parse(row.data) as JsonObject } : null;
    if (m === "DELETE") {
      if (!existing) return json({ ok: true });
      const v = checkDelete(me, existing); if (!v.ok) return bad(v.code, v.status);
      await DB.prepare("DELETE FROM family_items WHERE id = ? AND family = ?").bind(id, me.family).run();
      return json({ ok: true });
    }
    const b = await readBody(req);
    if (!isKind(b.kind) || !isObj(b.data)) return bad("invalid");
    const members = (await DB.prepare("SELECT id FROM users WHERE family = ?").bind(me.family).all<{ id: string }>()).results.map((x) => x.id);
    const now = Date.now();
    const v = checkWrite(me, b.kind, existing, b.data, members, { now }); if (!v.ok) return bad(v.code, v.status);
    if (!existing && b.kind === "game") {
      const open = await DB.prepare("SELECT COUNT(*) AS n FROM family_items WHERE family = ? AND kind = 'game' AND json_extract(data, '$.status') = 'active'").bind(me.family).first<{ n: number }>();
      if (open && open.n >= 40) return bad("too_many_games", 429);
    }
    const data = JSON.stringify(v.data);
    // Optimistic concurrency: the write only lands if nobody changed the item since we read it
    // (two moves in a game, or two results in a duel, can't overwrite each other).
    const res = existing
      ? await DB.prepare("UPDATE family_items SET data = ?, updated = ? WHERE id = ? AND family = ? AND kind = ? AND updated = ?").bind(data, now, id, me.family, b.kind, row!.updated).run()
      : await DB.prepare("INSERT OR IGNORE INTO family_items (id, family, kind, owner, data, created, updated) VALUES (?, ?, ?, ?, ?, ?, ?)").bind(id, me.family, b.kind, me.id, data, now, now).run();
    if (!res.meta.changes) return bad("conflict", 409);
    return json({ ok: true, item: { id, kind: b.kind, owner: existing ? existing.owner : me.id, data: v.data, updated: now } });
  }

  // ---- family scoreboard: this week's numbers for everyone in the family ----
  if (p === "/api/family/week" && m === "GET") {
    const wk = weekParam(url), tz = Math.max(-840, Math.min(840, Math.round(Number(url.searchParams.get("tz")) || 0)));
    const { from, to } = weekDates(wk), { start, end } = weekRangeMs(wk, tz);
    const r = await DB.prepare(`SELECT u.id, u.display, u.role, k.v AS prof,
        (SELECT COALESCE(SUM(json_extract(d.v, '$.xp')), 0) FROM days_u d WHERE d.user_id = u.id AND d.date BETWEEN ? AND ?) AS xp,
        (SELECT COALESCE(SUM(json_extract(d.v, '$.solved')), 0) FROM days_u d WHERE d.user_id = u.id AND d.date BETWEEN ? AND ?) AS solved
      FROM users u LEFT JOIN kv k ON k.k = 'profile:' || u.id WHERE u.family = ? ORDER BY u.role DESC, u.created`)
      .bind(from, to, from, to, me.family).all<{ id: string; display: string; role: DbRole; prof: string | null; xp: number; solved: number }>();
    const members = r.results.map((u) => {
      const chess = u.prof ? chessOf(u.prof) : null;
      return {
        id: u.id, display: u.display, role: u.role,
        ...(u.role === "student" ? { xp: Number(u.xp) || 0, problems: Number(u.solved) || 0, puzzles: chess ? puzzlesIn(chess, start, end) : 0, rating: chess?.rating ?? null } : {}),
      };
    });
    return json({ week: wk, from, to, members });
  }

  // ---- friends leagues: families compare their students' weekly XP (rules in leagues.ts) ----
  if (p === "/api/leagues" && m === "GET") {
    const wk = weekParam(url), { from, to } = weekDates(wk);
    const ls = (await DB.prepare("SELECT l.id, l.name, l.code, l.created_by_family AS owner FROM league_members lm JOIN leagues l ON l.id = lm.league_id WHERE lm.family = ? ORDER BY lm.joined")
      .bind(me.family).all<{ id: string; name: string; code: string; owner: string }>()).results;
    const leagues = await Promise.all(ls.map(async (l) => {
      const rows = (await DB.prepare(`SELECT u.id, u.display, u.family,
          (SELECT SUM(json_extract(d.v, '$.xp')) FROM days_u d WHERE d.user_id = u.id AND d.date BETWEEN ? AND ?) AS xp,
          (SELECT SUM(json_extract(d.v, '$.solved')) FROM days_u d WHERE d.user_id = u.id AND d.date BETWEEN ? AND ?) AS solved
        FROM league_members lm JOIN users u ON u.family = lm.family AND u.role = 'student' WHERE lm.league_id = ?`)
        .bind(from, to, from, to, l.id).all<StandingRow>()).results;
      const families = await DB.prepare("SELECT COUNT(*) AS n FROM league_members WHERE league_id = ?").bind(l.id).first<{ n: number }>();
      return { id: l.id, name: l.name, ...(isParent ? { code: l.code } : {}), createdByUs: l.owner === me.family, families: families?.n || 0, standings: standings(rows, me) };
    }));
    return json({ week: wk, from, to, leagues });
  }
  if (p === "/api/leagues" && m === "POST") {
    if (!isParent) return bad("forbidden", 403);
    const name = leagueName((await readBody(req)).name); if (!name) return bad("bad_name");
    const n = await DB.prepare("SELECT COUNT(*) AS n FROM league_members WHERE family = ?").bind(me.family).first<{ n: number }>();
    if (n && n.n >= MAX_LEAGUES_PER_FAMILY) return bad("too_many_leagues", 429);
    const id = newId(), now = Date.now();
    for (let i = 0; i < 5; i++) {
      const code = leagueCode(randomBytes(8));
      const ins = await DB.prepare("INSERT OR IGNORE INTO leagues (id, name, code, created_by_family, created) VALUES (?, ?, ?, ?, ?)").bind(id, name, code, me.family, now).run();
      if (!ins.meta.changes) continue; // code already taken: try another
      await DB.prepare("INSERT INTO league_members (league_id, family, joined) VALUES (?, ?, ?)").bind(id, me.family, now).run();
      return json({ id, name, code });
    }
    return bad("server_error", 500);
  }
  if (p === "/api/leagues/join" && m === "POST") {
    if (!isParent) return bad("forbidden", 403);
    if (await limited(DB, "ip:" + ip, 10) || await limited(DB, "lg:" + me.family, 8)) return bad("too_many_attempts", 429);
    const code = normalizeCode((await readBody(req)).code);
    const l = code ? await DB.prepare("SELECT id, name FROM leagues WHERE code = ?").bind(code).first<{ id: string; name: string }>() : null;
    if (!l) { await fail(DB, "ip:" + ip); await fail(DB, "lg:" + me.family); return bad("bad_code", 400); }
    const [mine, size] = await DB.batch<{ n: number }>([
      DB.prepare("SELECT COUNT(*) AS n FROM league_members WHERE family = ?").bind(me.family),
      DB.prepare("SELECT COUNT(*) AS n FROM league_members WHERE league_id = ?").bind(l.id),
    ]);
    if ((mine!.results[0]?.n || 0) >= MAX_LEAGUES_PER_FAMILY) return bad("too_many_leagues", 429);
    if ((size!.results[0]?.n || 0) >= MAX_FAMILIES_PER_LEAGUE) return bad("league_full", 409);
    await DB.prepare("INSERT OR IGNORE INTO league_members (league_id, family, joined) VALUES (?, ?, ?)").bind(l.id, me.family, Date.now()).run();
    return json({ id: l.id, name: l.name });
  }
  if ((mm = p.match(/^\/api\/leagues\/([a-f0-9]{18})\/membership$/)) && m === "DELETE") {
    if (!isParent) return bad("forbidden", 403);
    await DB.prepare("DELETE FROM league_members WHERE league_id = ? AND family = ?").bind(mm[1], me.family).run();
    // The last family out closes the league (and its code).
    await DB.prepare("DELETE FROM leagues WHERE id = ? AND NOT EXISTS (SELECT 1 FROM league_members WHERE league_id = ?)").bind(mm[1], mm[1]).run();
    return json({ ok: true });
  }

  // ---- progress data: a student's own, or a parent acting for a student in their family (?as=<id>) ----
  let uid = me.id;
  if (isParent) {
    const as = url.searchParams.get("as") || "";
    const t = as ? await DB.prepare("SELECT id FROM users WHERE id = ? AND family = ? AND role = 'student'").bind(as, me.family).first<{ id: string }>() : null;
    if (!t) return bad("no_student", 400);
    uid = t.id;
  }

  if (p === "/api/state" && m === "GET") {
    const [prof, days, atts, mis] = await DB.batch<{ v: string; date?: string; id?: string }>([
      DB.prepare("SELECT v FROM kv WHERE k = ?").bind("profile:" + uid),
      DB.prepare("SELECT date, v FROM days_u WHERE user_id = ?").bind(uid),
      DB.prepare("SELECT v FROM attempts WHERE user_id = ? ORDER BY ts DESC LIMIT 400").bind(uid),
      DB.prepare("SELECT id, v FROM mistakes WHERE user_id = ?").bind(uid),
    ]);
    const dayMap: Record<string, unknown> = {}; for (const r of days!.results) dayMap[r.date!] = JSON.parse(r.v);
    const misMap: Record<string, unknown> = {}; for (const r of mis!.results) misMap[r.id!] = JSON.parse(r.v);
    return json({ role: isParent ? "parent" : "kid", profile: prof!.results[0] ? JSON.parse(prof!.results[0].v) : null, days: dayMap, attempts: atts!.results.map((r) => JSON.parse(r.v)), mistakes: misMap });
  }
  if (p === "/api/profile" && m === "PUT") {
    const body = await readBody(req);
    if (!Object.keys(body).length) return bad("invalid");
    if (!isParent) { // students may update progress, but settings stay as the parent set them
      const prev = await DB.prepare("SELECT v FROM kv WHERE k = ?").bind("profile:" + uid).first<{ v: string }>();
      if (prev) body.settings = (JSON.parse(prev.v) as JsonObject).settings;
    }
    await DB.prepare("INSERT INTO kv (k, v) VALUES (?, ?) ON CONFLICT(k) DO UPDATE SET v = excluded.v").bind("profile:" + uid, JSON.stringify(body)).run();
    return json({ ok: true });
  }
  if ((mm = p.match(/^\/api\/days\/([^/]+)$/)) && m === "PUT") {
    const body = await readBody(req);
    if (!DATE_RE.test(mm[1]!) || !Object.keys(body).length) return bad("invalid");
    await DB.prepare("INSERT INTO days_u (user_id, date, v) VALUES (?, ?, ?) ON CONFLICT(user_id, date) DO UPDATE SET v = excluded.v").bind(uid, mm[1], JSON.stringify(body)).run();
    return json({ ok: true });
  }
  if ((mm = p.match(/^\/api\/attempts\/([^/]+)$/)) && m === "PUT") {
    const body = await readBody(req);
    if (!ID_RE.test(mm[1]!) || !Object.keys(body).length) return bad("invalid");
    await DB.prepare("INSERT INTO attempts (id, ts, v, user_id) VALUES (?, ?, ?, ?) ON CONFLICT(id) DO UPDATE SET v = excluded.v, ts = excluded.ts WHERE attempts.user_id = excluded.user_id")
      .bind(mm[1], Number(body.ts) || Date.now(), JSON.stringify(body), uid).run();
    return json({ ok: true });
  }
  if ((mm = p.match(/^\/api\/mistakes\/([^/]+)$/))) {
    if (!ID_RE.test(mm[1]!)) return bad("invalid");
    if (m === "PUT") {
      const body = await readBody(req); if (!Object.keys(body).length) return bad("invalid");
      await DB.prepare("INSERT INTO mistakes (id, v, user_id) VALUES (?, ?, ?) ON CONFLICT(id) DO UPDATE SET v = excluded.v WHERE mistakes.user_id = excluded.user_id").bind(mm[1], JSON.stringify(body), uid).run();
      return json({ ok: true });
    }
    if (m === "DELETE") { await DB.prepare("DELETE FROM mistakes WHERE id = ? AND user_id = ?").bind(mm[1], uid).run(); return json({ ok: true }); }
  }
  return bad("not_found", 404);
}

export default {
  async fetch(req, env) {
    const url = new URL(req.url);
    if (url.pathname.startsWith("/api/")) {
      try { return withSecurity(await handleApi(req, env, url)); }
      catch (e) { console.error(e); return withSecurity(json({ code: "server_error" }, 500)); }
    }
    return withSecurity(await env.ASSETS.fetch(req));
  },
} satisfies ExportedHandler<Env>;
