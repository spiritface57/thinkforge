import { describe, expect, it } from "vitest";
import { SKILLS } from "../src/client/content";
import {
  CHESS_TRACKS, REGIONS, SPOTS, bestTier, chessStats, computeMap, medalFor, medalKey, medalKeys, newMedals, nextMedal,
  regionAllBronze, regionOpen, storyKey, unseenStories, validateMapSeen, type MapInput,
} from "../src/client/mapmodel";

/** A fresh student: every topic at its starting level, nothing done. */
const fresh = (): MapInput => ({
  skills: Object.fromEntries(SKILLS.map((s) => [s.id, { level: s.stretch ? 1.6 : 2, n: 0 }])),
  chess: { puzzles: 0, rating: null, units: 0 },
  bosses: {},
});
const node = (m: ReturnType<typeof computeMap>, id: string) => m.nodes.find((n) => n.id === id)!;

describe("medal thresholds", () => {
  it("bronze at 2.5, silver at 3.5, gold at 4.5", () => {
    expect(medalFor(2)).toBe(null);
    expect(medalFor(2.49)).toBe(null);
    expect(medalFor(2.5)).toBe("bronze");
    expect(medalFor(3.49)).toBe("bronze");
    expect(medalFor(3.5)).toBe("silver");
    expect(medalFor(4.5)).toBe("gold");
    expect(medalFor(5)).toBe("gold");
  });
  it("counts strong solves (+0.4 each) to the next medal", () => {
    expect(nextMedal(2)).toEqual({ tier: "bronze", solves: 2 });
    expect(nextMedal(2.1)).toEqual({ tier: "bronze", solves: 1 });
    expect(nextMedal(2.5)).toEqual({ tier: "silver", solves: 3 });
    expect(nextMedal(3.45)).toEqual({ tier: "silver", solves: 1 });
    expect(nextMedal(4.5)).toBe(null);
  });
});

describe("map layout", () => {
  it("places every skill once, inside its own region", () => {
    for (const s of SKILLS) {
      const spot = SPOTS[s.id];
      expect(spot, s.id).toBeDefined();
      const r = REGIONS.find((x) => x.id === s.s)!;
      expect(spot!.x).toBeGreaterThan(r.x0);
      expect(spot!.x).toBeLessThan(r.x1);
      expect(!!spot!.anchor).toBe(!!s.stretch);
      if (spot!.anchor) expect(SKILLS.find((k) => k.id === spot!.anchor)!.s).toBe(s.s);
    }
  });
  it("has 26 topics, 3 bosses and 12 chess milestones", () => {
    const m = computeMap(fresh());
    expect(m.nodes.filter((n) => n.kind === "skill" || n.kind === "stretch")).toHaveLength(26);
    expect(m.nodes.filter((n) => n.kind === "boss")).toHaveLength(3);
    expect(m.nodes.filter((n) => n.kind === "chess")).toHaveLength(CHESS_TRACKS.length * 4);
    expect(new Set(m.nodes.map((n) => n.id)).size).toBe(m.nodes.length);
  });
});

describe("map locks", () => {
  it("opens only the mountains for a brand-new student", () => {
    const inp = fresh();
    expect(regionOpen("math", inp).open).toBe(true);
    expect(regionOpen("science", inp).open).toBe(false);
    expect(regionOpen("english", inp).open).toBe(false);
    expect(regionOpen("chess", inp).open).toBe(false);
    const m = computeMap(inp);
    expect(node(m, "m-number").state).toBe("open");
    expect(node(m, "m-fraction").state).toBe("locked");
    expect(node(m, "m-numtheory").state).toBe("locked");
    expect(node(m, "s-inquiry").state).toBe("locked");
    expect(node(m, "boss-math").state).toBe("locked");
  });
  it("opens the next node once the earlier one is tried and at level 2+", () => {
    const inp = fresh(); inp.skills["m-number"] = { level: 2.1, n: 1 };
    const m = computeMap(inp);
    expect(node(m, "m-fraction").state).toBe("open");
    expect(node(m, "m-ratio").state).toBe("locked");
  });
  it("does not open the next node when the earlier one dropped below 2", () => {
    const inp = fresh(); inp.skills["m-number"] = { level: 1.7, n: 1 };
    expect(node(computeMap(inp), "m-fraction").state).toBe("locked");
  });
  it("opens the whole region after any 2 problems there", () => {
    const inp = fresh(); inp.skills["m-geometry"] = { level: 1.8, n: 2 };
    const m = computeMap(inp);
    expect(m.nodes.filter((n) => n.region === "math" && n.kind !== "boss").every((n) => n.state !== "locked")).toBe(true);
  });
  it("opens stretch side paths from their anchor", () => {
    const inp = fresh(); inp.skills["m-integer"] = { level: 2.2, n: 1 };
    expect(node(computeMap(inp), "m-numtheory").state).toBe("open");
  });
  it("opens regions after a little practice or any work in them", () => {
    const inp = fresh(); inp.skills["m-number"] = { level: 2, n: 2 };
    expect(regionOpen("science", inp).open).toBe(true);
    expect(regionOpen("english", inp).open).toBe(false);
    const inp2 = fresh(); inp2.skills["e-vocab"] = { level: 2, n: 1 };
    expect(regionOpen("english", inp2).open).toBe(true);
    const inp3 = fresh(); inp3.chess.puzzles = 1;
    expect(regionOpen("chess", inp3).open).toBe(true);
  });
  it("shows medals on reachable nodes", () => {
    const inp = fresh(); inp.skills["m-number"] = { level: 3.6, n: 5 };
    expect(node(computeMap(inp), "m-number").state).toBe("silver");
  });
});

describe("region boss", () => {
  const allBronze = (): MapInput => {
    const inp = fresh();
    for (const s of SKILLS) if (s.s === "science" && !s.stretch) inp.skills[s.id] = { level: 2.6, n: 3 };
    return inp;
  };
  it("wakes when every main topic is bronze (stretch topics don't count)", () => {
    const m = computeMap(allBronze());
    expect(node(m, "boss-science").state).toBe("open");
    expect(regionAllBronze(m, "science")).toBe(true);
    expect(regionAllBronze(m, "math")).toBe(false);
  });
  it("names the topics still to go", () => {
    const inp = allBronze(); inp.skills["s-space"] = { level: 2.2, n: 3 };
    const b = node(computeMap(inp), "boss-science");
    expect(b.state).toBe("locked");
    expect(b.progress).toContain("Space");
  });
  it("shows as defeated after a win", () => {
    const inp = allBronze(); inp.bosses = { science: 2 };
    expect(node(computeMap(inp), "boss-science").state).toBe("gold");
  });
});

describe("chess castle", () => {
  it("counts puzzles, rating and finished units", () => {
    const c = { solved: { a: { ts: 1, clean: true } }, tries: 1, rating: 1180, rated: { x: { ts: 1, ok: true }, y: { ts: 2, ok: false } }, course: { u01: [0, 1, 2], u02: [0, 1] } };
    expect(chessStats(c, { u01: 3, u02: 7 })).toEqual({ puzzles: 2, rating: 1180, units: 1 });
    expect(chessStats(c, null).units).toBe(0);
    expect(chessStats(undefined, null)).toEqual({ puzzles: 0, rating: null, units: 0 });
    expect(chessStats({ solved: {}, tries: 0 }, null).rating).toBe(null);
  });
  it("turns milestones into medals and opens the next one", () => {
    const inp = fresh(); inp.chess = { puzzles: 27, rating: 1210, units: 0 };
    const m = computeMap(inp);
    expect(node(m, "c-puz-10").state).toBe("bronze");
    expect(node(m, "c-puz-25").state).toBe("silver");
    expect(node(m, "c-puz-50").state).toBe("open");
    expect(node(m, "c-puz-50").progress).toContain("23 more puzzles");
    expect(node(m, "c-puz-100").state).toBe("locked");
    expect(node(m, "c-rat-1200").state).toBe("silver");
    expect(node(m, "c-crs-3").state).toBe("open");
  });
  it("needs a first rated puzzle for the 1000 rating milestone", () => {
    const inp = fresh(); inp.chess = { puzzles: 1, rating: null, units: 0 };
    expect(node(computeMap(inp), "c-rat-1000").state).toBe("open");
    inp.chess.rating = 1000;
    expect(node(computeMap(inp), "c-rat-1000").state).toBe("bronze");
  });
});

describe("seen keys", () => {
  it("celebrates each medal once, and again for a higher tier", () => {
    const inp = fresh(); inp.skills["m-number"] = { level: 2.6, n: 3 };
    const m = computeMap(inp);
    expect(newMedals(m, []).map((n) => n.id)).toEqual(["m-number"]);
    const seen = medalKeys(m);
    expect(newMedals(m, seen)).toEqual([]);
    inp.skills["m-number"] = { level: 3.6, n: 6 };
    const m2 = computeMap(inp);
    expect(newMedals(m2, seen).map(medalKey)).toEqual(["medal:m-number:silver"]);
  });
  it("lists stories of open regions not read yet", () => {
    const m = computeMap(fresh());
    expect(unseenStories(m, []).map((r) => r.id)).toEqual(["math"]);
    expect(unseenStories(m, [storyKey("math")])).toEqual([]);
  });
  it("finds the best medal on any topic", () => {
    const inp = fresh();
    expect(bestTier(computeMap(inp))).toBe(null);
    inp.skills["m-number"] = { level: 4.6, n: 9 };
    expect(bestTier(computeMap(inp))).toBe("gold");
  });
  it("validates the stored record", () => {
    expect(validateMapSeen(undefined)).toBe(undefined);
    expect(validateMapSeen({ seen: ["a", 3, "a", null, "b"] })).toEqual({ seen: ["a", "b"] });
    expect(validateMapSeen({ seen: "nope" })).toEqual({ seen: [] });
  });
});
