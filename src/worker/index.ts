// Thinkforge on Cloudflare Workers: the built client from ./dist (static assets), progress in D1,
// problems come from the weekly bank in public/bank (no AI at runtime).

export interface Env {
  DB: D1Database;
  ASSETS: Fetcher;
  KID_PASSWORD?: string;
  PARENT_PASSWORD?: string;
}

type Role = "kid" | "parent";
type JsonObject = Record<string, unknown>;

const SESSION_DAYS = 30;
const ID_RE = /^[A-Za-z0-9_-]{1,64}$/;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

const isObj = (v: unknown): v is JsonObject => !!v && typeof v === "object" && !Array.isArray(v);
const json = (data: unknown, status = 200, headers: Record<string, string> = {}): Response =>
  new Response(JSON.stringify(data), { status, headers: { "Content-Type": "application/json", "Cache-Control": "no-store", ...headers } });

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

async function sha256(s: unknown): Promise<Uint8Array> {
  return new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(String(s))));
}
async function safeEqual(a: string, b: string): Promise<boolean> {
  const [x, y] = await Promise.all([sha256(a), sha256(b)]);
  let d = 0;
  for (let i = 0; i < x.length; i++) d |= x[i]! ^ y[i]!;
  return d === 0;
}
function randomToken(): string {
  const b = new Uint8Array(32);
  crypto.getRandomValues(b);
  return [...b].map((x) => x.toString(16).padStart(2, "0")).join("");
}
function readCookie(req: Request, name: string): string {
  const raw = req.headers.get("Cookie") || "";
  for (const part of raw.split(";")) {
    const [k, ...v] = part.trim().split("=");
    if (k === name) return decodeURIComponent(v.join("="));
  }
  return "";
}
function sessionCookie(req: Request, token: string, maxAge: number): string {
  const secure = new URL(req.url).protocol === "https:" ? "; Secure" : "";
  return `tf_session=${token}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${maxAge}${secure}`;
}

// ---------- API ----------
async function getRole(req: Request, env: Env): Promise<Role | null> {
  const token = readCookie(req, "tf_session");
  if (!token) return null;
  const s = await env.DB.prepare("SELECT role, exp FROM sessions WHERE token = ?").bind(token).first<{ role: Role; exp: number }>();
  if (!s || s.exp < Date.now()) return null;
  return s.role;
}
async function readBody(req: Request): Promise<unknown> {
  try { return await req.json(); } catch { return null; }
}

async function handleApi(req: Request, env: Env, url: URL): Promise<Response> {
  const p = url.pathname;
  const m = req.method;
  const DB = env.DB;

  if (p === "/api/login" && m === "POST") {
    const ip = req.headers.get("CF-Connecting-IP") || "local";
    const f = await DB.prepare("SELECT n, first FROM login_failures WHERE ip = ?").bind(ip).first<{ n: number; first: number }>();
    const fresh = !!f && Date.now() - f.first < 15 * 60_000;
    if (fresh && f!.n >= 8) return json({ code: "too_many_attempts" }, 429);
    const raw = await readBody(req);
    const body = (raw || {}) as { role?: unknown; password?: unknown };
    const expected = body.role === "parent" ? env.PARENT_PASSWORD : body.role === "kid" ? env.KID_PASSWORD : null;
    if (!expected || typeof body.password !== "string" || !(await safeEqual(body.password.trim(), String(expected).trim()))) {
      if (fresh) await DB.prepare("UPDATE login_failures SET n = n + 1 WHERE ip = ?").bind(ip).run();
      else await DB.prepare("INSERT INTO login_failures (ip, n, first) VALUES (?, 1, ?) ON CONFLICT(ip) DO UPDATE SET n = 1, first = excluded.first").bind(ip, Date.now()).run();
      return json({ code: "bad_credentials" }, 401);
    }
    const role = body.role as Role;
    const token = randomToken();
    await DB.batch([
      DB.prepare("DELETE FROM login_failures WHERE ip = ?").bind(ip),
      DB.prepare("DELETE FROM sessions WHERE exp < ?").bind(Date.now()),
      DB.prepare("INSERT INTO sessions (token, role, exp) VALUES (?, ?, ?)").bind(token, role, Date.now() + SESSION_DAYS * 864e5),
    ]);
    return json({ role }, 200, { "Set-Cookie": sessionCookie(req, token, SESSION_DAYS * 86400) });
  }

  if (p === "/api/logout" && m === "POST") {
    const token = readCookie(req, "tf_session");
    if (token) await DB.prepare("DELETE FROM sessions WHERE token = ?").bind(token).run();
    return json({ ok: true }, 200, { "Set-Cookie": sessionCookie(req, "", 0) });
  }

  const role = await getRole(req, env);
  if (!role) return json({ code: "unauthenticated" }, 401);

  if (p === "/api/state" && m === "GET") {
    const [prof, days, atts, mis] = await DB.batch<{ v: string; date?: string; id?: string }>([
      DB.prepare("SELECT v FROM kv WHERE k = 'profile'"),
      DB.prepare("SELECT date, v FROM days"),
      DB.prepare("SELECT v FROM attempts ORDER BY ts DESC LIMIT 400"),
      DB.prepare("SELECT id, v FROM mistakes"),
    ]);
    const dayMap: Record<string, unknown> = {};
    for (const r of days!.results) dayMap[r.date!] = JSON.parse(r.v);
    const misMap: Record<string, unknown> = {};
    for (const r of mis!.results) misMap[r.id!] = JSON.parse(r.v);
    return json({
      role,
      profile: prof!.results[0] ? JSON.parse(prof!.results[0].v) : null,
      days: dayMap,
      attempts: atts!.results.map((r) => JSON.parse(r.v)),
      mistakes: misMap,
    });
  }

  if (p === "/api/profile" && m === "PUT") {
    const body = await readBody(req);
    if (!isObj(body)) return json({ code: "invalid" }, 400);
    // The student may update progress, but settings stay as the parent set them.
    if (role !== "parent") {
      const prev = await DB.prepare("SELECT v FROM kv WHERE k = 'profile'").first<{ v: string }>();
      if (prev) body.settings = (JSON.parse(prev.v) as JsonObject).settings;
    }
    await DB.prepare("INSERT INTO kv (k, v) VALUES ('profile', ?) ON CONFLICT(k) DO UPDATE SET v = excluded.v").bind(JSON.stringify(body)).run();
    return json({ ok: true });
  }

  let mm: RegExpMatchArray | null;
  if ((mm = p.match(/^\/api\/days\/([^/]+)$/)) && m === "PUT") {
    const body = await readBody(req);
    if (!DATE_RE.test(mm[1]!) || !isObj(body)) return json({ code: "invalid" }, 400);
    await DB.prepare("INSERT INTO days (date, v) VALUES (?, ?) ON CONFLICT(date) DO UPDATE SET v = excluded.v").bind(mm[1], JSON.stringify(body)).run();
    return json({ ok: true });
  }
  if ((mm = p.match(/^\/api\/attempts\/([^/]+)$/)) && m === "PUT") {
    const body = await readBody(req);
    if (!ID_RE.test(mm[1]!) || !isObj(body)) return json({ code: "invalid" }, 400);
    await DB.prepare("INSERT INTO attempts (id, ts, v) VALUES (?, ?, ?) ON CONFLICT(id) DO UPDATE SET v = excluded.v, ts = excluded.ts")
      .bind(mm[1], Number(body.ts) || Date.now(), JSON.stringify(body)).run();
    return json({ ok: true });
  }
  if ((mm = p.match(/^\/api\/mistakes\/([^/]+)$/))) {
    if (!ID_RE.test(mm[1]!)) return json({ code: "invalid" }, 400);
    if (m === "PUT") {
      const body = await readBody(req);
      if (!isObj(body)) return json({ code: "invalid" }, 400);
      await DB.prepare("INSERT INTO mistakes (id, v) VALUES (?, ?) ON CONFLICT(id) DO UPDATE SET v = excluded.v").bind(mm[1], JSON.stringify(body)).run();
      return json({ ok: true });
    }
    if (m === "DELETE") {
      await DB.prepare("DELETE FROM mistakes WHERE id = ?").bind(mm[1]).run();
      return json({ ok: true });
    }
  }

  return json({ code: "not_found" }, 404);
}

export default {
  async fetch(req, env) {
    const url = new URL(req.url);
    if (url.pathname.startsWith("/api/")) {
      if (!env.KID_PASSWORD || !env.PARENT_PASSWORD || env.KID_PASSWORD === env.PARENT_PASSWORD) {
        return withSecurity(json({ code: "server_config" }, 500));
      }
      try {
        return withSecurity(await handleApi(req, env, url));
      } catch (e) {
        console.error(e);
        return withSecurity(json({ code: "server_error" }, 500));
      }
    }
    return withSecurity(await env.ASSETS.fetch(req));
  },
} satisfies ExportedHandler<Env>;
