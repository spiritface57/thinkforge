// Family items (rewards, notes, stumps): pure permission and validation rules, kept apart from the
// worker so they can be unit-tested. The worker loads the stored row and the family's member ids,
// then asks checkWrite / checkDelete / visibleTo what is allowed.

export type ItemKind = "reward" | "note" | "stump";
export const ITEM_KINDS: readonly ItemKind[] = ["reward", "note", "stump"];
export const ITEM_ID_RE = /^[A-Za-z0-9_-]{6,40}$/;
export const MAX_ITEM_BYTES = 20_000;

type Obj = Record<string, unknown>;
export interface Actor { id: string; role: "parent" | "student"; display: string }
export interface StoredItem { owner: string; kind: ItemKind; data: Obj }
export type Verdict = { ok: true; data: Obj } | { ok: false; code: string; status: number };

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
  // stump
  if (!strOk(d.title, 3, 80) || !strOk(d.text, 10, 2000) || !strOk(d.answer, 1, 60) || !strOk(d.explain, 10, 2000)) return "bad_stump";
  if (d.type !== "number" && d.type !== "short") return "bad_stump";
  if (!Array.isArray(d.hints) || d.hints.length > 3 || !d.hints.every((h) => strOk(h, 1, 200))) return "bad_stump";
  if (!Array.isArray(d.answers) || !d.answers.every(validAnswer)) return "bad_stump";
  return null;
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
 */
export function checkWrite(me: Actor, kind: ItemKind, existing: StoredItem | null, input: Obj, members: string[]): Verdict {
  if (existing && existing.kind !== kind) return no("kind_mismatch", 409);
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

/** May `me` delete this item? Rewards: any parent. Notes and stumps: only their author. */
export function checkDelete(me: Actor, existing: StoredItem): Verdict {
  if (existing.kind === "reward") return me.role === "parent" ? { ok: true, data: {} } : no("forbidden");
  return existing.owner === me.id ? { ok: true, data: {} } : no("forbidden");
}

/** Parents see everything in the family. A student sees rewards for them (or all children), notes they sent or got, and their own stumps. */
export function visibleTo(me: Actor, item: StoredItem): boolean {
  if (me.role === "parent") return true;
  if (item.kind === "reward") return item.data.for === "all" || item.data.for === me.id;
  if (item.kind === "note") return item.owner === me.id || item.data.to === me.id;
  return item.owner === me.id;
}
