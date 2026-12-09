import { describe, expect, it } from "vitest";
import {
  DEFAULT_AVATAR, ITEMS, ITEM, condHint, condMet, condText, isUnlocked, itemKey, newUnlocks, outfitAllowed, rankIndex,
  unlockCtx, unlockedByRules, validateAvatar, validateBoardTheme, validateUnlocks, type UnlockCtx,
} from "../src/client/avatarmodel";
import { SKILLS } from "../src/client/content";
import { computeMap, type MapInput } from "../src/client/mapmodel";

const ctx = (o: Partial<UnlockCtx> = {}): UnlockCtx => ({
  xp: 0, badges: {}, streak: 0, puzzles: 0, rating: null, units: 0,
  regionBronze: { math: false, science: false, english: false }, best: null, bosses: 0, ...o,
});

describe("avatar validation", () => {
  it("keeps known values and falls back to defaults for unknown ones", () => {
    expect(validateAvatar(undefined)).toEqual(DEFAULT_AVATAR);
    expect(validateAvatar("x")).toEqual(DEFAULT_AVATAR);
    expect(validateAvatar({ skin: "s5", hair: "mullet", eyes: 3, hat: "toque", bg: "dots", frame: "gold", extra: 1 }))
      .toEqual({ ...DEFAULT_AVATAR, skin: "s5", hat: "toque", bg: "dots", frame: "gold" });
    // An id from another slot doesn't count.
    expect(validateAvatar({ hat: "gold" }).hat).toBe("none");
  });
  it("validates the board theme", () => {
    expect(validateBoardTheme("wood")).toBe("wood");
    expect(validateBoardTheme("lava")).toBe("blue");
    expect(validateBoardTheme(undefined)).toBe("blue");
  });
  it("validates unlock lists", () => {
    expect(validateUnlocks(null)).toBe(undefined);
    expect(validateUnlocks({ known: ["hat:toque", "hat:toque", "hat:sombrero", 4], fresh: "x" })).toEqual({ known: ["hat:toque"], fresh: [] });
  });
  it("has unique items and free defaults", () => {
    expect(new Set(ITEMS.map(itemKey)).size).toBe(ITEMS.length);
    for (const [slot, id] of Object.entries(DEFAULT_AVATAR)) expect(ITEM[`${slot}:${id}`]!.cond.k).toBe("free");
    expect(ITEM["board:blue"]!.cond.k).toBe("free");
    // Every slot has at least two free choices, so the first visit is fun.
    for (const slot of ["skin", "hair", "eyes", "hat", "bg", "frame"]) expect(ITEMS.filter((i) => i.slot === slot && i.cond.k === "free").length).toBeGreaterThanOrEqual(2);
  });
});

describe("unlock conditions", () => {
  it("unlocks by XP and rank", () => {
    expect(condMet({ k: "xp", n: 100 }, ctx({ xp: 99 }))).toBe(false);
    expect(condMet({ k: "xp", n: 100 }, ctx({ xp: 100 }))).toBe(true);
    expect(rankIndex(239)).toBe(1);
    expect(rankIndex(240)).toBe(2);
    expect(condMet({ k: "rank", i: 3 }, ctx({ xp: 539 }))).toBe(false);
    expect(condMet({ k: "rank", i: 3 }, ctx({ xp: 540 }))).toBe(true);
  });
  it("keeps streak unlocks once the badge is earned", () => {
    const toque = ITEM["hat:toque"]!.cond;
    expect(condMet(toque, ctx({ streak: 2 }))).toBe(false);
    expect(condMet(toque, ctx({ streak: 3 }))).toBe(true);
    expect(condMet(toque, ctx({ streak: 1, badges: { streak3: 5 } }))).toBe(true);
  });
  it("unlocks chess items by puzzles, rating and units", () => {
    expect(condMet(ITEM["hat:chesscrown"]!.cond, ctx({ rating: 1299 }))).toBe(false);
    expect(condMet(ITEM["hat:chesscrown"]!.cond, ctx({ rating: 1300 }))).toBe(true);
    expect(condMet(ITEM["hat:chesscrown"]!.cond, ctx({ rating: null }))).toBe(false);
    expect(condMet(ITEM["board:wood"]!.cond, ctx({ puzzles: 10 }))).toBe(true);
    expect(condMet(ITEM["board:green"]!.cond, ctx({ units: 2 }))).toBe(false);
  });
  it("unlocks map items by region bronze, medals and bosses", () => {
    expect(condMet(ITEM["hat:astronaut"]!.cond, ctx({ regionBronze: { math: true, science: false, english: false } }))).toBe(false);
    expect(condMet(ITEM["hat:astronaut"]!.cond, ctx({ regionBronze: { math: false, science: true, english: false } }))).toBe(true);
    expect(condMet(ITEM["frame:gold"]!.cond, ctx({ best: "silver" }))).toBe(false);
    expect(condMet(ITEM["frame:silver"]!.cond, ctx({ best: "gold" }))).toBe(true);
    expect(condMet(ITEM["frame:gold"]!.cond, ctx({ best: "gold" }))).toBe(true);
    expect(condMet(ITEM["frame:champion"]!.cond, ctx({ bosses: 1 }))).toBe(true);
  });
  it("explains each rule and how far there is to go", () => {
    expect(condText({ k: "streak", n: 3 })).toBe("Practise 3 days in a row");
    expect(condHint({ k: "xp", n: 150 }, ctx({ xp: 138 }))).toBe("12 more XP");
    expect(condHint({ k: "xp", n: 150 }, ctx({ xp: 150 }))).toBe("");
    expect(condHint({ k: "streak", n: 3 }, ctx({ streak: 2 }))).toBe("You're on 2 days. 1 more day to go!");
    expect(condHint({ k: "puzzles", n: 10 }, ctx({ puzzles: 9 }))).toBe("1 more puzzle");
    expect(condHint({ k: "rating", n: 1300 }, ctx({ rating: null }))).toBe("Play a rated puzzle to get a rating");
    expect(condHint({ k: "rating", n: 1300 }, ctx({ rating: 1250 }))).toBe("50 more rating points");
    expect(condText({ k: "rank", i: 3 })).toBe("Reach the Strategist rank (540 XP)");
    for (const i of ITEMS) expect(condText(i.cond)).toBeTruthy();
  });
});

describe("unlocking", () => {
  it("gives a new student only the free items", () => {
    const keys = unlockedByRules(ctx());
    expect(keys.every((k) => ITEM[k]!.cond.k === "free")).toBe(true);
    expect(newUnlocks(ctx(), [])).toEqual([]);
  });
  it("reports new unlocks once, and keeps them after the rule stops matching", () => {
    const c = ctx({ xp: 160 });
    expect(newUnlocks(c, []).sort()).toEqual(["eyes:wink", "hair:bun", "hat:headphones"]);
    const known = newUnlocks(c, []);
    expect(newUnlocks(c, known)).toEqual([]);
    expect(isUnlocked("hat:headphones", ctx({ xp: 0 }), known)).toBe(true);
    expect(isUnlocked("hat:headphones", ctx({ xp: 0 }), [])).toBe(false);
  });
  it("only saves outfits that are all unlocked", () => {
    expect(outfitAllowed(DEFAULT_AVATAR, ctx(), [])).toBe(true);
    expect(outfitAllowed({ ...DEFAULT_AVATAR, hat: "crown" }, ctx(), [])).toBe(false);
    expect(outfitAllowed({ ...DEFAULT_AVATAR, hat: "crown" }, ctx({ badges: { mission: 1 } }), [])).toBe(true);
  });
  it("builds the context from a profile and the map", () => {
    const inp: MapInput = {
      skills: Object.fromEntries(SKILLS.map((s) => [s.id, { level: s.s === "science" && !s.stretch ? 3.6 : 2, n: s.s === "science" ? 4 : 0 }])),
      chess: { puzzles: 12, rating: 1100, units: 1 }, bosses: { science: 1 },
    };
    const c = unlockCtx({ xp: 200, badges: { first: 1 }, streak: 3 }, inp, computeMap(inp));
    expect(c.regionBronze).toEqual({ math: false, science: true, english: false });
    expect(c.best).toBe("silver");
    expect(c.bosses).toBe(1);
    expect(c.puzzles).toBe(12);
    const keys = newUnlocks(c, []);
    expect(keys).toContain("hat:astronaut");
    expect(keys).toContain("frame:silver");
    expect(keys).not.toContain("frame:gold");
    expect(keys).toContain("board:wood");
  });
});
