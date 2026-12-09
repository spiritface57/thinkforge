// Family items (rewards, notes, stumps, daily duels, family chess games): pure permission and validation
// rules, kept apart from the worker so they can be unit-tested. The worker loads the stored row and the
// family's member ids, then asks checkWrite / checkDelete / visibleTo / forReader what is allowed.
import { MAX_PLIES, START_FEN, UCI_RE, applyMove, colorOf, opponentOf, toMove, type GameData } from "../shared/chessgame";
import { duelOpen, type DuelEntry } from "../shared/duel";
import { isDateStr } from "../shared/week";

export type ItemKind = "reward" | "note" | "stump" | "duel" | "game";
export const ITEM_KINDS: readonly ItemKind[] = ["reward", "note", "stump", "duel", "game"];
export const ITEM_ID_RE = /^[A-Za-z0-9_-]{6,40}$/;
export const MAX_ITEM_BYTES = 20_000;

type Obj = Record<string, unknown>;
export interface Actor { id: string; role: "parent" | "student"; display: string }
export interface StoredItem { owner: string; kind: ItemKind; data: Obj }
export type Verdict = { ok: true; data: Obj } | { ok: false; code: string; status: number };
/** Server context for rules that depend on time. */
export interface Ctx { now: number }

const isObj = (v: unknown): v is Obj => !!v && typeof v === "object" && !Array.isArray(v);
const no = (code: string, status = 403): Verdict => ({ ok: false, code, status });
export const isKind = (k: unknown): k is ItemKind => typeof k === "string" && (ITEM_KINDS as readonly string[]).includes(k);

/** JSON with sorted keys, so two objects compare equal regardless of key order. */
export function stable(v: unknown): string {
  if (Array.isArray(v)) return "[" + v.map(stable).join(",") + "]";
  if (isObj(v)) return "{" + Object.keys(v).filter((k) => v[k] !== undefined).sort().map((k) => JSON.stringify(k) + ":" + stable(v[k])).join(",") + "}";
  return JSON.stringify(v) ?? "null";
}
/** Are a and b equal once the listed keys are left out? */
function sameExcept(a: Obj, b: Obj, keys: string[]): boolean {
  const strip = (o: Obj) => Object.fromEntries(Object.entries(o).filter(([k]) => !keys.includes(k)));
  return stable(strip(a)) === stable(strip(b));
}
const strOk = (v: unknown, min: number, max: number) => typeof v === "string" && v.trim().length >= min && v.length <= max;
const optStr = (v: unknown, max: number) => v === undefined || (typeof v === "string" && v.length <= max);
const num = (v: unknown) => typeof v === "number" && Number.isFinite(v);

export const REWARD_GOALS = ["xp", "streak", "solved", "chess", "lessons"] as const;

/** Shape checks per kind. Returns an error code or null. */
export function validData(kind: ItemKind, d: Obj): string | null {
  if (stable(d).length > MAX_ITEM_BYTES) return "too_large";
  if (kind === "reward") {
    if (!strOk(d.title, 1, 60) || !optStr(d.icon, 16)) return "bad_reward";
    if (!(REWARD_GOALS as readonly string[]).includes(String(d.goal))) return "bad_reward";
    if (!num(d.target) || (d.target as number) < 1 || (d.target as number) > 1_000_000) return "bad_reward";
    if (typeof d.for !== "string" || !d.for) return "bad_reward";
    if (d.givenAt !== undefined && !(isObj(d.givenAt) && Object.values(d.givenAt).every(num))) return "bad_reward";
    return null;
  }
  if (kind === "note") {
    if (typeof d.to !== "string" || !d.to) return "bad_note";
    if (!strOk(d.text, 0, 300) || !optStr(d.sticker, 40) || !optStr(d.attemptId, 64) || !optStr(d.problemTitle, 120) || !optStr(d.replyTo, 40)) return "bad_note";
    if (!String(d.text).trim() && !d.sticker) return "bad_note";
    if (d.readAt !== undefined && !num(d.readAt)) return "bad_note";
    return null;
  }
  if (kind === "duel") {
    if (!isDateStr(d.date) || !strOk(d.puzzleId, 1, 24) || !/^[A-Za-z0-9_-]+$/.test(String(d.puzzleId))) return "bad_duel";
    if (!isObj(d.results) || !Object.values(d.results).every(validEntry)) return "bad_duel";
    return null;
  }
  if (kind === "game") {
    if (typeof d.white !== "string" || typeof d.black !== "string" || !d.white || d.white === d.black) return "bad_game";
    if (!Array.isArray(d.moves) || d.moves.length > MAX_PLIES || !d.moves.every((m) => typeof m === "string" && UCI_RE.test(m))) return "bad_game";
    if (!strOk(d.fen, 10, 100) || !["active", "checkmate", "draw", "resigned"].includes(String(d.status)) || !num(d.lastMoveAt)) return "bad_game";
    return null;
  }
  // stump
  if (!strOk(d.title, 3, 80) || !strOk(d.text, 10, 2000) || !strOk(d.answer, 1, 60) || !strOk(d.explain, 10, 2000)) return "bad_stump";
  if (d.type !== "number" && d.type !== "short") return "bad_stump";
  if (!Array.isArray(d.hints) || d.hints.length > 3 || !d.hints.every((h) => strOk(h, 1, 200))) return "bad_stump";
  if (!Array.isArray(d.answers) || !d.answers.every(validAnswer)) return "bad_stump";
  return null;
}
const intIn = (v: unknown, lo: number, hi: number) => num(v) && Number.isInteger(v) && (v as number) >= lo && (v as number) <= hi;
function validEntry(e: unknown): boolean {
  return isObj(e) && typeof e.solved === "boolean" && intIn(e.hints, 0, 10) && intIn(e.mistakes, 0, 200) && num(e.ms) && (e.ms as number) >= 0 && (e.ms as number) <= 864e5 && num(e.ts);
}
function validAnswer(a: unknown): boolean {
  return isObj(a) && typeof a.by === "string" && typeof a.value === "string" && a.value.length <= 200 && typeof a.correct === "boolean"
    && num(a.ts) && num(a.hintsUsed) && (a.hintsUsed as number) >= 0 && (a.hintsUsed as number) <= 3 && (a.gaveUp === undefined || typeof a.gaveUp === "boolean");
}

/**
 * May `me` store `data` under an item of this kind? `existing` is the stored item (null when creating);
 * `members` are the ids of everyone in me's family. On success returns the data to store
 * (the server fills in fields it owns, like a note's sender name).
 *
 * reward: parents only.
 * note:   anyone creates (to another family member); the author edits or deletes;
 *         the recipient may only set readAt.
 * stump:  students create their own, with no answers yet; the author edits anything but the answers;
 *         a parent may only append one answer whose `by` is themselves.
 * duel:   anyone in the family, for a date that is still open; `results` may only hold the writer's own
 *         entry, once. The server merges it into the stored results (other entries are never taken from input).
 * game:   see checkGame.
 */
export function checkWrite(me: Actor, kind: ItemKind, existing: StoredItem | null, input: Obj, members: string[], ctx: Ctx = { now: Date.now() }): Verdict {
  if (existing && existing.kind !== kind) return no("kind_mismatch", 409);
  if (kind === "duel") return checkDuel(me, existing, input, ctx);
  if (kind === "game") return checkGame(me, existing, input, members, ctx);
  const data: Obj = { ...input };
  if (kind === "reward") {
    if (me.role !== "parent") return no("forbidden");
  } else if (kind === "note") {
    if (!existing || existing.owner === me.id) {
      if (data.to === me.id || !members.includes(String(data.to))) return no("bad_recipient", 400);
      data.from = me.display.slice(0, 30);
      if (existing && existing.data.to !== data.to) return no("forbidden"); // the recipient can't change after sending
    } else {
      if (existing.data.to !== me.id) return no("forbidden");
      if (!sameExcept(existing.data, data, ["readAt"]) || !num(data.readAt)) return no("forbidden");
    }
  } else {
    if (!existing) {
      if (me.role !== "student") return no("forbidden");
      if (data.answers === undefined) data.answers = [];
      if (!Array.isArray(data.answers) || data.answers.length) return no("forbidden");
    } else if (existing.owner === me.id) {
      if (stable(existing.data.answers ?? []) !== stable(data.answers ?? [])) return no("forbidden");
    } else {
      if (me.role !== "parent") return no("forbidden");
      const before = Array.isArray(existing.data.answers) ? existing.data.answers : [], after = Array.isArray(data.answers) ? data.answers : [];
      if (!sameExcept(existing.data, data, ["answers"]) || after.length !== before.length + 1) return no("forbidden");
      if (stable(after.slice(0, before.length)) !== stable(before)) return no("forbidden");
      const last = after[after.length - 1];
      if (!isObj(last) || last.by !== me.id) return no("forbidden");
    }
  }
  const err = validData(kind, data);
  return err ? no(err, 400) : { ok: true, data };
}

function checkDuel(me: Actor, existing: StoredItem | null, input: Obj, ctx: Ctx): Verdict {
  const results = isObj(input.results) ? input.results : {};
  if (Object.keys(results).some((k) => k !== me.id)) return no("forbidden"); // only your own result
  const mine = results[me.id];
  if (mine !== undefined && !validEntry(mine)) return no("bad_duel", 400);
  const entry: DuelEntry | undefined = isObj(mine)
    ? { solved: mine.solved as boolean, hints: mine.hints as number, mistakes: mine.mistakes as number, ms: Math.round(mine.ms as number), ts: ctx.now }
    : undefined;
  let data: Obj;
  if (!existing) {
    if (!isDateStr(input.date) || !duelOpen(input.date, ctx.now)) return no("duel_closed", 400);
    data = { date: input.date, puzzleId: input.puzzleId, results: entry ? { [me.id]: entry } : {} };
  } else {
    if (input.date !== existing.data.date || input.puzzleId !== existing.data.puzzleId) return no("forbidden");
    const before = isObj(existing.data.results) ? existing.data.results : {};
    if (entry) {
      if (before[me.id] !== undefined) return no("already_played", 409);
      if (!duelOpen(String(existing.data.date), ctx.now)) return no("duel_closed", 400);
    }
    data = { ...existing.data, results: entry ? { ...before, [me.id]: entry } : before };
  }
  const err = validData("duel", data);
  return err ? no(err, 400) : { ok: true, data };
}

/**
 * game: a member challenges another member (they must be one of the two players); the server sets up
 * the start position. After that only the two players write, one step at a time:
 *   - move: the player to move appends exactly one legal UCI move (the server plays it and sets fen/status);
 *   - resign: either player, the other one wins;
 *   - offer / withdraw a draw, accept or decline the opponent's offer.
 * The server builds the stored data itself; nothing but the step is taken from input.
 */
export function checkGame(me: Actor, existing: StoredItem | null, input: Obj, members: string[], ctx: Ctx): Verdict {
  if (!existing) {
    const w = input.white, b = input.black;
    if (typeof w !== "string" || typeof b !== "string" || w === b || !members.includes(w) || !members.includes(b)) return no("bad_game", 400);
    if (w !== me.id && b !== me.id) return no("forbidden");
    if (input.moves !== undefined && !(Array.isArray(input.moves) && input.moves.length === 0)) return no("forbidden");
    const data: GameData = { white: w, black: b, moves: [], fen: START_FEN, status: "active", lastMoveAt: ctx.now };
    return { ok: true, data: { ...data } };
  }
  const g = existing.data as unknown as GameData;
  const mine = colorOf(g, me.id);
  if (!mine) return no("forbidden");
  if (g.status !== "active") return no("game_over", 409);
  if (input.white !== g.white || input.black !== g.black) return no("forbidden");
  const before = g.moves, after = Array.isArray(input.moves) ? input.moves : null;
  if (!after) return no("bad_game", 400);
  const opp = opponentOf(g, me.id);
  const next: GameData = { ...g };
  if (after.length === before.length + 1 && stable(after.slice(0, before.length)) === stable(before)) {
    if (toMove(g) !== me.id) return no("not_your_turn", 409);
    if (before.length >= MAX_PLIES) return no("bad_game", 400);
    const mv = typeof after[after.length - 1] === "string" ? applyMove(g.fen, after[after.length - 1] as string) : null;
    if (!mv) return no("illegal_move", 400);
    next.moves = [...before, after[after.length - 1] as string]; next.fen = mv.fen; next.lastMoveAt = ctx.now; delete next.offeredDraw;
    if (mv.status !== "active") { next.status = mv.status; next.end = mv.end; next.endedAt = ctx.now; if (mv.status === "checkmate") next.winner = me.id; }
  } else if (stable(after) !== stable(before)) {
    return no("forbidden"); // more than one move, or history rewritten
  } else if (input.status === "resigned") {
    next.status = "resigned"; next.end = "resigned"; next.winner = opp; next.endedAt = ctx.now; delete next.offeredDraw;
  } else if (input.status === "draw") {
    if (g.offeredDraw !== opp) return no("no_draw_offer", 409);
    next.status = "draw"; next.end = "agreed"; next.endedAt = ctx.now; delete next.offeredDraw;
  } else if (input.status === "active" && input.offeredDraw === me.id && !g.offeredDraw) {
    next.offeredDraw = me.id;
  } else if (input.status === "active" && input.offeredDraw === undefined && g.offeredDraw) {
    delete next.offeredDraw; // decline the opponent's offer, or take back your own
  } else {
    return no("forbidden");
  }
  const data = { ...next } as unknown as Obj;
  const err = validData("game", data);
  return err ? no(err, 400) : { ok: true, data };
}

/**
 * May `me` delete this item? Rewards: any parent. Notes and stumps: only their author.
 * Duels: nobody (they are the family's score history). Games: any parent; a player may cancel a challenge before the first move.
 */
export function checkDelete(me: Actor, existing: StoredItem): Verdict {
  const yes: Verdict = { ok: true, data: {} };
  if (existing.kind === "reward") return me.role === "parent" ? yes : no("forbidden");
  if (existing.kind === "duel") return no("forbidden");
  if (existing.kind === "game") {
    const g = existing.data as unknown as GameData;
    if (me.role === "parent") return yes;
    return colorOf(g, me.id) && Array.isArray(g.moves) && g.moves.length === 0 ? yes : no("forbidden");
  }
  return existing.owner === me.id ? yes : no("forbidden");
}

/**
 * Parents see everything in the family. A student sees rewards for them (or all children), notes they sent or got,
 * their own stumps, and every duel and game in the family.
 */
export function visibleTo(me: Actor, item: StoredItem): boolean {
  if (me.role === "parent" || item.kind === "duel" || item.kind === "game") return true;
  if (item.kind === "reward") return item.data.for === "all" || item.data.for === me.id;
  if (item.kind === "note") return item.owner === me.id || item.data.to === me.id;
  return item.owner === me.id;
}

/**
 * The data as `me` may read it. A duel that is still open hides everyone else's numbers until `me` has played
 * (they only see who has played), so nobody gets a head start from someone else's result.
 */
export function forReader(me: Actor, item: StoredItem, now: number): Obj {
  if (item.kind !== "duel") return item.data;
  const results = isObj(item.data.results) ? item.data.results : {};
  if (results[me.id] !== undefined || !duelOpen(String(item.data.date), now)) return item.data;
  const hidden: Record<string, DuelEntry> = {};
  for (const [id, e] of Object.entries(results)) hidden[id] = { solved: false, hints: 0, mistakes: 0, ms: 0, ts: isObj(e) && num(e.ts) ? (e.ts as number) : 0, hidden: true };
  return { ...item.data, results: hidden };
}
