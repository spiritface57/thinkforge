import { describe, expect, it } from "vitest";
import { byDate, byNumber, byText, differsFrom, fold, matchesQuery, restoreListState, stableSort, thenBy } from "../src/client/listutil";

describe("matchesQuery", () => {
  it("matches everything for an empty or blank query", () => {
    expect(matchesQuery("anything", "")).toBe(true);
    expect(matchesQuery("anything", "   ")).toBe(true);
    expect(matchesQuery([], "")).toBe(true);
  });
  it("ignores case and accents on both sides", () => {
    expect(matchesQuery("Écrire un résumé", "ecrire RESUME")).toBe(true);
    expect(matchesQuery("Fractions on a number line", "FRACTIONS")).toBe(true);
    expect(matchesQuery("Cafe", "café")).toBe(true);
    expect(fold("Ça Va")).toBe("ca va");
  });
  it("needs every word, in any order", () => {
    expect(matchesQuery("Area of a triangle", "triangle area")).toBe(true);
    expect(matchesQuery("Area of a triangle", "triangle circle")).toBe(false);
  });
  it("searches across several fields, skipping empty ones", () => {
    expect(matchesQuery(["Knight fork", "", undefined, "tactics"], "fork tactics")).toBe(true);
    expect(matchesQuery(["Knight fork", null], "pin")).toBe(false);
  });
  it("does not join words across field boundaries", () => {
    expect(matchesQuery(["ab", "cd"], "bc")).toBe(false);
  });
});

describe("comparators", () => {
  const xs = [
    { t: "beta", n: 3, d: "2026-01-02" as string | null },
    { t: "Alpha", n: null as number | null, d: "2026-03-01" },
    { t: "Étoile", n: 1, d: null },
    { t: "item 10", n: 2, d: "2025-12-31" },
    { t: "item 9", n: 3, d: "2026-01-02" },
  ];
  it("byText sorts A–Z ignoring case and accents, numbers as numbers", () => {
    expect(stableSort(xs, byText((x) => x.t)).map((x) => x.t)).toEqual(["Alpha", "beta", "Étoile", "item 9", "item 10"]);
    expect(stableSort(xs, byText((x) => x.t, "desc")).map((x) => x.t)[0]).toBe("item 10");
  });
  it("byNumber puts missing values last in both directions", () => {
    expect(stableSort(xs, byNumber((x) => x.n)).map((x) => x.n)).toEqual([1, 2, 3, 3, null]);
    expect(stableSort(xs, byNumber((x) => x.n, "desc")).map((x) => x.n)).toEqual([3, 3, 2, 1, null]);
  });
  it("byDate is newest first by default and takes strings, numbers and Dates", () => {
    expect(stableSort(xs, byDate((x) => x.d)).map((x) => x.d)).toEqual(["2026-03-01", "2026-01-02", "2026-01-02", "2025-12-31", null]);
    expect(stableSort(xs, byDate((x) => x.d, "asc")).map((x) => x.d)[0]).toBe("2025-12-31");
    const ys = [{ v: new Date(5) }, { v: 10 }, { v: "bad date" }];
    expect(stableSort(ys, byDate((y) => y.v)).map((y) => y.v)).toEqual([10, new Date(5), "bad date"]);
  });
  it("thenBy breaks ties with the next comparator", () => {
    const r = stableSort(xs, thenBy(byNumber((x) => x.n, "desc"), byText((x) => x.t)));
    expect(r.map((x) => x.t)).toEqual(["beta", "item 9", "item 10", "Étoile", "Alpha"]);
  });
});

describe("stableSort", () => {
  it("keeps the original order of equal items and does not change the input", () => {
    const xs = [{ k: 1, id: "a" }, { k: 0, id: "b" }, { k: 1, id: "c" }, { k: 0, id: "d" }];
    const copy = xs.slice();
    expect(stableSort(xs, byNumber((x) => x.k)).map((x) => x.id)).toEqual(["b", "d", "a", "c"]);
    expect(xs).toEqual(copy);
  });
  it("returns the same order when every item is equal", () => {
    const xs = Array.from({ length: 50 }, (_, i) => i);
    expect(stableSort(xs, () => 0)).toEqual(xs);
  });
});

describe("restoreListState", () => {
  const defaults = { q: "", sort: "new", subj: "all" };
  it("uses the defaults when nothing usable is stored", () => {
    expect(restoreListState(defaults, null)).toEqual(defaults);
    expect(restoreListState(defaults, "junk")).toEqual(defaults);
    expect(restoreListState(defaults, [1, 2])).toEqual(defaults);
  });
  it("keeps known string values and drops unknown keys and types", () => {
    expect(restoreListState(defaults, { q: "frac", sort: 5, subj: "math", extra: "x" })).toEqual({ q: "frac", sort: "new", subj: "math" });
  });
  it("falls back to the default for values that are not allowed", () => {
    expect(restoreListState(defaults, { sort: "gone", subj: "math" }, { sort: ["new", "old"], subj: ["all", "math"] })).toEqual({ q: "", sort: "new", subj: "math" });
  });
  it("differsFrom ignores a blank search", () => {
    expect(differsFrom({ ...defaults, q: "  " }, defaults)).toBe(false);
    expect(differsFrom({ ...defaults, subj: "math" }, defaults)).toBe(true);
  });
});
