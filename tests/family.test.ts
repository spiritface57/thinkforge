import { describe, expect, it } from "vitest";
import { checkStump, goalValue, rewardFor, rewardProgress, stumpData, stumpStatus, talkPicks, unreadFor, validateStump, type StumpForm } from "../src/client/familylogic";
import { checkDelete, checkWrite, stable, validData, visibleTo, type Actor, type StoredItem } from "../src/worker/items";
import type { Attempt, Profile, RewardData, StumpData } from "../src/client/types";

const prof = (o: Partial<Profile> = {}) => ({ xp: 120, streak: 4, stats: { solved: 9, nohint: 0, fixed: 0, writing: 0 }, chess: { solved: { a: { ts: 1, clean: true }, b: { ts: 2, clean: false } }, tries: 3 }, learned: { l1: 1 }, ...o });
const reward = (o: Partial<RewardData> = {}): RewardData => ({ title: "Movie night", icon: "🎬", goal: "solved", target: 10, for: "all", ...o });

describe("rewards", () => {
  it("reads every goal type from the profile", () => {
    const p = prof();
    expect(goalValue("xp", p)).toBe(120);
    expect(goalValue("streak", p)).toBe(4);
    expect(goalValue("solved", p)).toBe(9);
    expect(goalValue("chess", p)).toBe(2);
    expect(goalValue("lessons", p)).toBe(1);
    expect(goalValue("chess", prof({ chess: undefined }))).toBe(0);
  });
  it("tracks progress, earned and given", () => {
    expect(rewardProgress(reward(), "k1", prof())).toEqual({ value: 9, target: 10, frac: 0.9, state: "progress" });
    expect(rewardProgress(reward({ target: 9 }), "k1", prof()).state).toBe("earned");
    expect(rewardProgress(reward({ target: 5 }), "k1", prof()).frac).toBe(1);
    const given = reward({ givenAt: { k1: 5 } });
    expect(rewardProgress(given, "k1", prof()).state).toBe("given");
    expect(rewardProgress(given, "k2", prof()).state).toBe("progress");
  });
  it("applies to one child or all", () => {
    expect(rewardFor(reward(), "x")).toBe(true);
    expect(rewardFor(reward({ for: "k1" }), "k1")).toBe(true);
    expect(rewardFor(reward({ for: "k1" }), "k2")).toBe(false);
  });
});

const form = (o: Partial<StumpForm> = {}): StumpForm => ({ title: "Sneaky stairs", text: "How many steps are there in total?", type: "number", answer: "12", hints: ["Count by twos", "", ""], explain: "I counted them two at a time.", ...o });

describe("stumps", () => {
  it("validates the form", () => {
    expect(validateStump(form())).toBeNull();
    expect(validateStump(form({ title: "ab" }))).toMatch(/title/);
    expect(validateStump(form({ text: "short" }))).toMatch(/problem/);
    expect(validateStump(form({ answer: " " }))).toMatch(/answer/);
    expect(validateStump(form({ answer: "twelve" }))).toMatch(/number/);
    expect(validateStump(form({ type: "short", answer: "twelve" }))).toBeNull();
    expect(validateStump(form({ explain: "idk" }))).toMatch(/solved/);
    expect(validateStump(form({ hints: ["a".repeat(201)] }))).toMatch(/hint/);
  });
  it("drops empty hints when saving", () => {
    expect(stumpData(form()).hints).toEqual(["Count by twos"]);
    expect(stumpData(form()).answers).toEqual([]);
  });
  it("checks answers like the app does", () => {
    expect(checkStump({ answer: "12", type: "number" }, "12")).toBe(true);
    expect(checkStump({ answer: "12", type: "number" }, "12.0")).toBe(true);
    expect(checkStump({ answer: "12", type: "number" }, "24/2")).toBe(true);
    expect(checkStump({ answer: "12", type: "number" }, "13")).toBe(false);
    expect(checkStump({ answer: "2/3", type: "number" }, "0.67")).toBe(true);
    expect(checkStump({ answer: "A triangle", type: "short" }, "a triangle!")).toBe(true);
    expect(checkStump({ answer: "A triangle", type: "short" }, "square")).toBe(false);
    expect(checkStump({ answer: "12", type: "number" }, "")).toBe(false);
  });
  it("summarises how the parents did", () => {
    const s = { hints: ["h1", "h2"], answers: [] as StumpData["answers"] };
    expect(stumpStatus(s)).toMatchObject({ tried: false, tries: 0, solved: false, stumped: false });
    s.answers = [{ by: "p", value: "3", correct: false, ts: 1, hintsUsed: 1 }];
    expect(stumpStatus(s)).toMatchObject({ tried: true, tries: 1, hintsUsed: 1, stumped: false, done: false });
    s.answers.push({ by: "p", value: "4", correct: false, ts: 2, hintsUsed: 2 });
    expect(stumpStatus(s).stumped).toBe(true); // used every hint, still wrong
    s.answers.push({ by: "p", value: "5", correct: true, ts: 3, hintsUsed: 2 });
    expect(stumpStatus(s)).toMatchObject({ solved: true, stumped: false, done: true, tries: 3 });
    const g = { hints: [], answers: [{ by: "p", value: "", correct: false, ts: 1, hintsUsed: 0, gaveUp: true }] };
    expect(stumpStatus(g)).toMatchObject({ gaveUp: true, stumped: true, done: true, tries: 0 });
    expect(stumpStatus(g, "other").tried).toBe(false);
  });
});

describe("notes", () => {
  it("counts unread notes to me", () => {
    expect(unreadFor([{ data: { to: "me", text: "hi" } }, { data: { to: "me", text: "x", readAt: 1 } }, { data: { to: "you", text: "y" } }], "me")).toBe(1);
  });
});

const att = (o: Partial<Attempt>): Attempt => ({ id: "a", ts: Date.now(), day: "", problemId: "p", week: "", skillId: "s", subj: "math", block: "math", diff: 2, title: "T", final: "", work: "", score: 80, correct: true, missed: [], misconception: "", hints: 0, tries: 1, boss: false, review: false, xp: 0, self: true, ...o });

describe("talk prompts", () => {
  it("picks the hardest solved and the most-struggled problem this week", () => {
    const now = Date.now();
    const xs = [att({ id: "1", diff: 2, title: "Easy" }), att({ id: "2", diff: 4, title: "Hard", score: 90 }), att({ id: "3", diff: 5, title: "Failed", score: 20 }),
      att({ id: "4", diff: 3, title: "Hinted", score: 75, hints: 3 }), att({ id: "5", diff: 5, title: "Old", ts: now - 9 * 864e5 })];
    const t = talkPicks(xs, now);
    expect(t.hardest?.a.id).toBe("2");
    expect(t.hardest?.ask).toMatch(/How did you figure out "Hard"/);
    expect(t.struggled?.a.id).toBe("3");
  });
  it("returns nothing for an empty week", () => {
    expect(talkPicks([], Date.now())).toEqual({ hardest: null, struggled: null });
  });
});

/* ---------------- server rules (src/worker/items.ts) ---------------- */
const P: Actor = { id: "par", role: "parent", display: "Mom" }, K: Actor = { id: "kid", role: "student", display: "Sam" }, K2: Actor = { id: "kid2", role: "student", display: "Ava" };
const members = ["par", "kid", "kid2"];
const rw = { title: "Pizza", icon: "🍕", goal: "xp", target: 100, for: "all" };
const stumpD = { title: "Stairs", text: "How many steps are there?", type: "number", answer: "12", hints: ["h1"], explain: "Counted them in pairs.", answers: [] as unknown[] };

describe("item rules: rewards", () => {
  it("only parents write rewards", () => {
    expect(checkWrite(P, "reward", null, rw, members).ok).toBe(true);
    expect(checkWrite(K, "reward", null, rw, members)).toMatchObject({ ok: false, status: 403 });
    const stored: StoredItem = { kind: "reward", owner: "par", data: rw };
    expect(checkWrite(K, "reward", stored, { ...rw, givenAt: { kid: 1 } }, members).ok).toBe(false);
    expect(checkDelete(K, stored).ok).toBe(false);
    expect(checkDelete(P, stored).ok).toBe(true);
  });
  it("validates reward data", () => {
    expect(checkWrite(P, "reward", null, { ...rw, goal: "money" }, members)).toMatchObject({ ok: false, code: "bad_reward" });
    expect(checkWrite(P, "reward", null, { ...rw, target: 0 }, members).ok).toBe(false);
  });
  it("refuses a different kind on an existing id", () => {
    expect(checkWrite(P, "note", { kind: "reward", owner: "par", data: rw }, { to: "kid", text: "hi" }, members)).toMatchObject({ ok: false, status: 409 });
  });
});

describe("item rules: notes", () => {
  const note = { to: "kid", text: "Well done", sticker: "Clever idea!", from: "Mom" };
  const stored: StoredItem = { kind: "note", owner: "par", data: note };
  it("anyone in the family sends to another member; the server sets the sender name", () => {
    const v = checkWrite(P, "note", null, { to: "kid", text: "hi", from: "Fake" }, members);
    expect(v.ok && v.data.from).toBe("Mom");
    expect(checkWrite(K, "note", null, { to: "par", text: "thanks", replyTo: "n1" }, members).ok).toBe(true);
    expect(checkWrite(K, "note", null, { to: "stranger", text: "x" }, members)).toMatchObject({ ok: false, code: "bad_recipient" });
    expect(checkWrite(K, "note", null, { to: "kid", text: "x" }, members).ok).toBe(false);
    expect(checkWrite(P, "note", null, { to: "kid", text: "x".repeat(301) }, members).ok).toBe(false);
    expect(checkWrite(P, "note", null, { to: "kid", text: "" }, members).ok).toBe(false);
  });
  it("the recipient may only set readAt", () => {
    expect(checkWrite(K, "note", stored, { ...note, readAt: 5 }, members).ok).toBe(true);
    expect(checkWrite(K, "note", stored, { ...note, readAt: 5, text: "changed" }, members).ok).toBe(false);
    expect(checkWrite(K, "note", stored, { ...note }, members).ok).toBe(false);
    expect(checkWrite(K2, "note", stored, { ...note, readAt: 5 }, members).ok).toBe(false);
  });
  it("the author edits but can't change the recipient; only the author deletes", () => {
    expect(checkWrite(P, "note", stored, { ...note, text: "Edited" }, members).ok).toBe(true);
    expect(checkWrite(P, "note", stored, { ...note, to: "kid2" }, members).ok).toBe(false);
    expect(checkDelete(K, stored).ok).toBe(false);
    expect(checkDelete(P, stored).ok).toBe(true);
  });
});

describe("item rules: stumps", () => {
  const stored: StoredItem = { kind: "stump", owner: "kid", data: stumpD };
  const ans = (by: string, o: object = {}) => ({ by, value: "12", correct: true, ts: 1, hintsUsed: 0, ...o });
  it("students create their own, without answers", () => {
    expect(checkWrite(K, "stump", null, stumpD, members).ok).toBe(true);
    expect(checkWrite(P, "stump", null, stumpD, members).ok).toBe(false);
    expect(checkWrite(K, "stump", null, { ...stumpD, answers: [ans("par")] }, members).ok).toBe(false);
    expect(checkWrite(K, "stump", null, { ...stumpD, title: "" }, members)).toMatchObject({ ok: false, code: "bad_stump" });
  });
  it("a parent appends exactly one answer of their own", () => {
    expect(checkWrite(P, "stump", stored, { ...stumpD, answers: [ans("par")] }, members).ok).toBe(true);
    expect(checkWrite(P, "stump", stored, { ...stumpD, answers: [ans("kid")] }, members).ok).toBe(false);
    expect(checkWrite(P, "stump", stored, { ...stumpD, answers: [ans("par"), ans("par")] }, members).ok).toBe(false);
    expect(checkWrite(P, "stump", stored, { ...stumpD, answer: "13", answers: [ans("par")] }, members).ok).toBe(false);
    const one: StoredItem = { ...stored, data: { ...stumpD, answers: [ans("par", { correct: false })] } };
    expect(checkWrite(P, "stump", one, { ...stumpD, answers: [ans("par", { correct: false }), ans("par", { ts: 2 })] }, members).ok).toBe(true);
    expect(checkWrite(P, "stump", one, { ...stumpD, answers: [ans("par", { correct: true }), ans("par", { ts: 2 })] }, members).ok).toBe(false); // rewrote history
    expect(checkWrite(K2, "stump", stored, { ...stumpD, answers: [ans("kid2")] }, members).ok).toBe(false);
  });
  it("the author edits the content but not the answers; only the author deletes", () => {
    const one: StoredItem = { ...stored, data: { ...stumpD, answers: [ans("par", { correct: false })] } };
    expect(checkWrite(K, "stump", one, { ...one.data, title: "New title" }, members).ok).toBe(true);
    expect(checkWrite(K, "stump", one, { ...one.data, answers: [] }, members).ok).toBe(false);
    expect(checkDelete(P, stored).ok).toBe(false);
    expect(checkDelete(K, stored).ok).toBe(true);
  });
});

describe("item rules: visibility and helpers", () => {
  it("students see only their own things", () => {
    expect(visibleTo(K, { kind: "reward", owner: "par", data: { for: "all" } })).toBe(true);
    expect(visibleTo(K, { kind: "reward", owner: "par", data: { for: "kid2" } })).toBe(false);
    expect(visibleTo(K, { kind: "note", owner: "par", data: { to: "kid2" } })).toBe(false);
    expect(visibleTo(K, { kind: "note", owner: "kid", data: { to: "par" } })).toBe(true);
    expect(visibleTo(K, { kind: "stump", owner: "kid2", data: {} })).toBe(false);
    expect(visibleTo(P, { kind: "stump", owner: "kid2", data: {} })).toBe(true);
  });
  it("stable() ignores key order", () => {
    expect(stable({ b: 1, a: [1, { y: 2, x: 1 }] })).toBe(stable({ a: [1, { x: 1, y: 2 }], b: 1 }));
  });
  it("rejects data over 20 KB", () => {
    expect(validData("note", { to: "kid", text: "hi", sticker: "x", big: "x".repeat(21000) })).toBe("too_large");
  });
});
