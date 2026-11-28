// Thinkforge server: serves the learning app, stores progress in SQLite,
// and calls Claude on the server so the API key never reaches the browser.
import express from "express";
import Database from "better-sqlite3";
import Anthropic from "@anthropic-ai/sdk";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));

// ---------- config ----------
const PORT = Number(process.env.PORT || 3000);
const DATA_DIR = process.env.DATA_DIR || path.join(here, "data");
const KID_PASSWORD = process.env.KID_PASSWORD || "";
const PARENT_PASSWORD = process.env.PARENT_PASSWORD || "";
const MODEL = process.env.CLAUDE_MODEL || "claude-opus-5-5";
const AI_DAILY_LIMIT = Number(process.env.AI_DAILY_LIMIT || 150);
const COOKIE_SECURE = (process.env.COOKIE_SECURE || (process.env.NODE_ENV === "production" ? "true" : "false")) === "true";
const SESSION_DAYS = 30;
// Models that accept server-side refusal fallbacks with fallbacks: "default".
const FALLBACK_MODELS = new Set(["claude-fable-5-2", "claude-fable-5-1", "claude-opus-5-5", "claude-opus-5", "claude-sonnet-5-5"]);

if (!KID_PASSWORD || !PARENT_PASSWORD) {
  console.error("Set KID_PASSWORD and PARENT_PASSWORD in the environment (see .env.example).");
  process.exit(1);
}
if (KID_PASSWORD === PARENT_PASSWORD) {
  console.error("KID_PASSWORD and PARENT_PASSWORD must be different.");
  process.exit(1);
}
const aiEnabled = Boolean(process.env.ANTHROPIC_API_KEY || process.env.ANTHROPIC_AUTH_TOKEN);
if (!aiEnabled) console.warn("No ANTHROPIC_API_KEY set: the app will run with offline problems and self-grading only.");
const anthropic = aiEnabled ? new Anthropic() : null;

// ---------- database ----------
fs.mkdirSync(DATA_DIR, { recursive: true });
const db = new Database(path.join(DATA_DIR, "thinkforge.db"));
db.pragma("journal_mode = WAL");
db.exec(`
  CREATE TABLE IF NOT EXISTS kv (k TEXT PRIMARY KEY, v TEXT NOT NULL);
  CREATE TABLE IF NOT EXISTS days (date TEXT PRIMARY KEY, v TEXT NOT NULL);
  CREATE TABLE IF NOT EXISTS attempts (id TEXT PRIMARY KEY, ts INTEGER NOT NULL, v TEXT NOT NULL);
  CREATE TABLE IF NOT EXISTS mistakes (id TEXT PRIMARY KEY, v TEXT NOT NULL);
  CREATE TABLE IF NOT EXISTS sessions (token TEXT PRIMARY KEY, role TEXT NOT NULL, exp INTEGER NOT NULL);
  CREATE TABLE IF NOT EXISTS usage (day TEXT PRIMARY KEY, calls INTEGER NOT NULL, input_tokens INTEGER NOT NULL DEFAULT 0, output_tokens INTEGER NOT NULL DEFAULT 0);
  CREATE INDEX IF NOT EXISTS attempts_ts ON attempts(ts);
`);
const q = {
  getKv: db.prepare("SELECT v FROM kv WHERE k = ?"),
  setKv: db.prepare("INSERT INTO kv (k, v) VALUES (?, ?) ON CONFLICT(k) DO UPDATE SET v = excluded.v"),
  allDays: db.prepare("SELECT date, v FROM days"),
  setDay: db.prepare("INSERT INTO days (date, v) VALUES (?, ?) ON CONFLICT(date) DO UPDATE SET v = excluded.v"),
  recentAttempts: db.prepare("SELECT v FROM attempts ORDER BY ts DESC LIMIT 400"),
  setAttempt: db.prepare("INSERT INTO attempts (id, ts, v) VALUES (?, ?, ?) ON CONFLICT(id) DO UPDATE SET v = excluded.v, ts = excluded.ts"),
  allMistakes: db.prepare("SELECT id, v FROM mistakes"),
  setMistake: db.prepare("INSERT INTO mistakes (id, v) VALUES (?, ?) ON CONFLICT(id) DO UPDATE SET v = excluded.v"),
  delMistake: db.prepare("DELETE FROM mistakes WHERE id = ?"),
  newSession: db.prepare("INSERT INTO sessions (token, role, exp) VALUES (?, ?, ?)"),
  getSession: db.prepare("SELECT role, exp FROM sessions WHERE token = ?"),
  delSession: db.prepare("DELETE FROM sessions WHERE token = ?"),
  purgeSessions: db.prepare("DELETE FROM sessions WHERE exp < ?"),
  getUsage: db.prepare("SELECT calls FROM usage WHERE day = ?"),
  addUsage: db.prepare(`INSERT INTO usage (day, calls, input_tokens, output_tokens) VALUES (?, 1, ?, ?)
    ON CONFLICT(day) DO UPDATE SET calls = calls + 1, input_tokens = input_tokens + excluded.input_tokens, output_tokens = output_tokens + excluded.output_tokens`),
  usageRecent: db.prepare("SELECT day, calls, input_tokens, output_tokens FROM usage ORDER BY day DESC LIMIT 31"),
};
q.purgeSessions.run(Date.now());

// ---------- helpers ----------
const ID_RE = /^[A-Za-z0-9_-]{1,64}$/;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const isObj = (v) => v && typeof v === "object" && !Array.isArray(v);
const today = () => new Date().toISOString().slice(0, 10);

function safeEqual(a, b) {
  const ha = crypto.createHash("sha256").update(String(a)).digest();
  const hb = crypto.createHash("sha256").update(String(b)).digest();
  return crypto.timingSafeEqual(ha, hb);
}
function readCookie(req, name) {
  const raw = req.headers.cookie || "";
  for (const part of raw.split(";")) {
    const [k, ...v] = part.trim().split("=");
    if (k === name) return decodeURIComponent(v.join("="));
  }
  return "";
}
function setSessionCookie(res, token, maxAgeSec) {
  const parts = [`tf_session=${token}`, "Path=/", "HttpOnly", "SameSite=Strict", `Max-Age=${maxAgeSec}`];
  if (COOKIE_SECURE) parts.push("Secure");
  res.setHeader("Set-Cookie", parts.join("; "));
}

// simple in-memory login throttle: 8 failures per 15 min per IP
const failures = new Map();
function tooManyFailures(ip) {
  const f = failures.get(ip);
  if (!f) return false;
  if (Date.now() - f.first > 15 * 60_000) { failures.delete(ip); return false; }
  return f.n >= 8;
}
function noteFailure(ip) {
  const f = failures.get(ip);
  if (!f || Date.now() - f.first > 15 * 60_000) failures.set(ip, { n: 1, first: Date.now() });
  else f.n++;
}

// ---------- app ----------
const app = express();
app.disable("x-powered-by");
app.set("trust proxy", process.env.TRUST_PROXY === "false" ? false : 1);
app.use(express.json({ limit: "600kb" }));
app.use((req, res, next) => {
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("Referrer-Policy", "same-origin");
  res.setHeader("X-Frame-Options", "DENY");
  res.setHeader(
    "Content-Security-Policy",
    "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src https://fonts.gstatic.com; img-src 'self' data:; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'"
  );
  next();
});

function auth(req, res, next) {
  const token = readCookie(req, "tf_session");
  const s = token && q.getSession.get(token);
  if (!s || s.exp < Date.now()) return res.status(401).json({ code: "unauthenticated" });
  req.role = s.role;
  next();
}
const parentOnly = (req, res, next) => (req.role === "parent" ? next() : res.status(403).json({ code: "parent_only" }));

app.post("/api/login", (req, res) => {
  const ip = req.ip || "?";
  if (tooManyFailures(ip)) return res.status(429).json({ code: "too_many_attempts" });
  const { role, password } = req.body || {};
  const expected = role === "parent" ? PARENT_PASSWORD : role === "kid" ? KID_PASSWORD : null;
  if (!expected || typeof password !== "string" || !safeEqual(password, expected)) {
    noteFailure(ip);
    return res.status(401).json({ code: "bad_credentials" });
  }
  failures.delete(ip);
  const token = crypto.randomBytes(32).toString("hex");
  q.newSession.run(token, role, Date.now() + SESSION_DAYS * 864e5);
  setSessionCookie(res, token, SESSION_DAYS * 86400);
  res.json({ role });
});

app.post("/api/logout", (req, res) => {
  const token = readCookie(req, "tf_session");
  if (token) q.delSession.run(token);
  setSessionCookie(res, "", 0);
  res.json({ ok: true });
});

app.get("/api/state", auth, (req, res) => {
  const p = q.getKv.get("profile");
  const days = {};
  for (const r of q.allDays.all()) days[r.date] = JSON.parse(r.v);
  const mistakes = {};
  for (const r of q.allMistakes.all()) mistakes[r.id] = JSON.parse(r.v);
  const attempts = q.recentAttempts.all().map((r) => JSON.parse(r.v));
  const used = q.getUsage.get(today())?.calls || 0;
  res.json({ role: req.role, profile: p ? JSON.parse(p.v) : null, days, attempts, mistakes, ai: { enabled: aiEnabled, used, limit: AI_DAILY_LIMIT } });
});

app.put("/api/profile", auth, (req, res) => {
  const body = req.body;
  if (!isObj(body)) return res.status(400).json({ code: "invalid" });
  // The student may update progress, but settings stay as the parent set them.
  if (req.role !== "parent") {
    const prev = q.getKv.get("profile");
    if (prev) {
      const old = JSON.parse(prev.v);
      body.settings = old.settings;
    }
  }
  q.setKv.run("profile", JSON.stringify(body));
  res.json({ ok: true });
});

app.put("/api/days/:date", auth, (req, res) => {
  if (!DATE_RE.test(req.params.date) || !isObj(req.body)) return res.status(400).json({ code: "invalid" });
  q.setDay.run(req.params.date, JSON.stringify(req.body));
  res.json({ ok: true });
});

app.put("/api/attempts/:id", auth, (req, res) => {
  if (!ID_RE.test(req.params.id) || !isObj(req.body)) return res.status(400).json({ code: "invalid" });
  q.setAttempt.run(req.params.id, Number(req.body.ts) || Date.now(), JSON.stringify(req.body));
  res.json({ ok: true });
});

app.put("/api/mistakes/:id", auth, (req, res) => {
  if (!ID_RE.test(req.params.id) || !isObj(req.body)) return res.status(400).json({ code: "invalid" });
  q.setMistake.run(req.params.id, JSON.stringify(req.body));
  res.json({ ok: true });
});

app.delete("/api/mistakes/:id", auth, (req, res) => {
  if (!ID_RE.test(req.params.id)) return res.status(400).json({ code: "invalid" });
  q.delMistake.run(req.params.id);
  res.json({ ok: true });
});

app.get("/api/usage", auth, parentOnly, (req, res) => {
  res.json({ model: MODEL, limit: AI_DAILY_LIMIT, days: q.usageRecent.all() });
});

// ---------- Claude ----------
const PROBLEM_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["title", "prompt", "answerType", "answerLabel", "finalAnswer", "solution", "rubric", "hints", "diagramSvg", "funFact"],
  properties: {
    title: { type: "string" },
    prompt: { type: "string" },
    answerType: { type: "string", enum: ["number", "short", "explain", "writing"] },
    answerLabel: { type: "string" },
    finalAnswer: { type: "string" },
    solution: { type: "string" },
    rubric: { type: "string" },
    hints: { type: "array", items: { type: "string" } },
    diagramSvg: { type: "string" },
    funFact: { type: "string" },
  },
};
const GRADE_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["score", "verdict", "feedback", "strength", "misconception", "nextStep"],
  properties: {
    score: { type: "integer" },
    verdict: { type: "string", enum: ["correct", "partial", "incorrect"] },
    feedback: { type: "string" },
    strength: { type: "string" },
    misconception: { type: "string" },
    nextStep: { type: "string" },
  },
};
// Effort per task: problem writing needs care; grading and tutoring should feel quick.
const KINDS = {
  problem: { schema: PROBLEM_SCHEMA, effort: "medium" },
  grade: { schema: GRADE_SCHEMA, effort: "low" },
  tutor: { schema: null, effort: "low" },
  report: { schema: null, effort: "medium", parent: true },
};

class AiError extends Error {
  constructor(status, code) { super(code); this.status = status; this.code = code; }
}

async function callClaude(kind, messages) {
  const used = q.getUsage.get(today())?.calls || 0;
  if (used >= AI_DAILY_LIMIT) throw new AiError(429, "daily_limit");
  const spec = KINDS[kind];
  const params = {
    model: MODEL,
    max_tokens: 16000,
    messages,
    output_config: { effort: spec.effort, ...(spec.schema ? { format: { type: "json_schema", schema: spec.schema } } : {}) },
  };
  if (FALLBACK_MODELS.has(MODEL)) {
    params.betas = ["server-side-fallback-2026-07-01"];
    params.fallbacks = "default";
  }
  let response;
  try {
    response = await anthropic.beta.messages.create(params);
  } catch (error) {
    if (error instanceof Anthropic.RateLimitError) throw new AiError(429, "rate_limited");
    if (error instanceof Anthropic.AuthenticationError || error instanceof Anthropic.PermissionDeniedError) {
      console.error("Claude auth error: check ANTHROPIC_API_KEY");
      throw new AiError(500, "server_config");
    }
    if (error instanceof Anthropic.BadRequestError) {
      console.error("Claude bad request:", error.message);
      throw new AiError(500, "server_config");
    }
    if (error instanceof Anthropic.APIError) {
      console.error(`Claude API error ${error.status}:`, error.message);
      throw new AiError(502, "upstream_error");
    }
    console.error("Claude connection error:", error);
    throw new AiError(502, "upstream_error");
  }
  q.addUsage.run(today(), response.usage?.input_tokens || 0, response.usage?.output_tokens || 0);
  if (response.stop_reason === "refusal") throw new AiError(422, "refused");
  if (response.stop_reason === "max_tokens") throw new AiError(502, "invalid_json");
  const text = response.content.filter((b) => b.type === "text").map((b) => b.text).join("");
  if (!text.trim()) throw new AiError(502, "empty_completion");
  if (!spec.schema) return { text };
  try {
    return JSON.parse(text);
  } catch {
    throw new AiError(502, "invalid_json");
  }
}

const MAX_PROMPT = 60_000;
app.post("/api/ai/:kind", auth, async (req, res) => {
  const kind = req.params.kind;
  const spec = KINDS[kind];
  if (!spec) return res.status(404).json({ code: "unknown_kind" });
  if (spec.parent && req.role !== "parent") return res.status(403).json({ code: "parent_only" });
  if (!aiEnabled) return res.status(503).json({ code: "ai_disabled" });
  const body = req.body || {};
  let messages;
  if (typeof body.prompt === "string" && body.prompt.trim()) {
    if (body.prompt.length > MAX_PROMPT) return res.status(413).json({ code: "prompt_too_large" });
    messages = [{ role: "user", content: body.prompt }];
  } else if (Array.isArray(body.messages) && body.messages.length) {
    messages = body.messages.slice(-12).map((m) => ({
      role: m.role === "assistant" ? "assistant" : "user",
      content: String(m.content || "").slice(0, 12_000) || "(empty)",
    }));
    if (messages[0].role !== "user" || messages[messages.length - 1].role !== "user") return res.status(400).json({ code: "invalid" });
  } else {
    return res.status(400).json({ code: "invalid" });
  }
  try {
    res.json(await callClaude(kind, messages));
  } catch (e) {
    if (e instanceof AiError) return res.status(e.status).json({ code: e.code });
    console.error(e);
    res.status(500).json({ code: "upstream_error" });
  }
});

// ---------- static ----------
app.use(express.static(path.join(here, "public"), { index: "index.html", maxAge: "1h" }));
app.get("/healthz", (req, res) => res.send("ok"));

app.listen(PORT, () => {
  console.log(`Thinkforge running on http://localhost:${PORT} (model ${MODEL}, AI ${aiEnabled ? "on" : "off"})`);
});
