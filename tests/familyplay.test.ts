import { describe, expect, it } from "vitest";
import { START_FEN, applyMove, isMyTurn, toMove, type GameData } from "../src/shared/chessgame";
import { duelOpen, duelWinners, hashStr, pickDuelPuzzle, rankDuel, type DuelData, type DuelEntry } from "../src/shared/duel";
import { championLine, champions, scoreboard, type WeekMember } from "../src/shared/scoreboard";
import { addDaysStr, isDateStr, isMonday, mondayOf, weekDates, weekRangeMs } from "../src/shared/week";
import { checkDelete, checkWrite, forReader, visibleTo, type Actor, type StoredItem } from "../src/worker/items";
import { leagueCode, leagueName, leagueNudge, normalizeCode, standings, type StandingRow } from "../src/worker/leagues";

const NOW = Date.parse("2026-12-09T15:00:00Z"); // a Wednesday
const ctx = { now: NOW };
const P: Actor = { id: "par", role: "parent", display: "Mom" }, K: Actor = { id: "kid", role: "student", display: "Sam" }, K2: Actor = { id: "kid2", role: "student", display: "Ava" };
const members = ["par", "kid", "kid2"];
const e = (o: Partial<DuelEntry> = {}): DuelEntry => ({ solved: true, hints: 0, mistakes: 0, ms: 60_000, ts: 1, ...o });

describe("weeks", () => {
  it("finds the Monday of any day, across months and years", () => {
    expect(mondayOf("2026-12-09")).toBe("2026-12-07");
    expect(mondayOf("2026-12-07")).toBe("2026-12-07");
    expect(mondayOf("2026-12-13")).toBe("2026-12-07"); // Sunday belongs to the week before
    expect(mondayOf("2027-01-02")).toBe("2026-12-28");
    expect(isMonday("2026-12-07")).toBe(true);
    expect(isMonday("2026-12-08")).toBe(false);
    expect(weekDates("2026-12-28")).toEqual({ from: "2026-12-28", to: "2027-01-03" });
    expect(addDaysStr("2024-02-28", 1)).toBe("2024-02-29");
  });
  it("validates dates", () => {
    expect(isDateStr("2026-02-29")).toBe(false);
    expect(isDateStr("2026-13-01")).toBe(false);
    expect(isDateStr("2026-12-09")).toBe(true);
    expect(isDateStr(20261209)).toBe(false);
  });
  it("turns a local week into timestamps", () => {
    const utc = weekRangeMs("2026-12-07", 0);
    expect(new Date(utc.start).toISOString()).toBe("2026-12-07T00:00:00.000Z");
    expect(utc.end - utc.start).toBe(7 * 864e5);
    // UTC-5 (offset +300): local midnight is 05:00 UTC
    expect(new Date(weekRangeMs("2026-12-07", 300).start).toISOString()).toBe("2026-12-07T05:00:00.000Z");
  });
});

describe("duel ranking", () => {
  it("solved first, then fewer hints, then faster; ties share a place", () => {
    const r = rankDuel({ a: e({ hints: 1, ms: 10_000 }), b: e({ hints: 0, ms: 90_000 }), c: e({ solved: false, hints: 0, ms: 5_000 }), d: e({ hints: 0, ms: 90_000 }) });
    expect(r.map((x) => x.id)).toEqual(["b", "d", "a", "c"]);
    expect(r.map((x) => x.place)).toEqual([1, 1, 3, 4]);
  });
  it("needs two players and a solver to have a winner", () => {
    expect(duelWinners({ a: e() })).toEqual([]);
    expect(duelWinners({ a: e({ solved: false }), b: e({ solved: false }) })).toEqual([]);
    expect(duelWinners({ a: e({ hints: 2 }), b: e({ hints: 1 }) })).toEqual(["b"]);
    expect(duelWinners({ a: e(), b: e() }).sort()).toEqual(["a", "b"]);
    expect(duelWinners({ a: e(), b: { ...e(), hidden: true } })).toEqual([]);
  });
  it("picks the same puzzle for the same day, near the family's rating", () => {
    const rated = Array.from({ length: 100 }, (_, i) => ({ id: "r" + i, rating: 600 + i * 20 }));
    const classic = [{ id: "c1", level: 1 }, { id: "c2", level: 2 }, { id: "c5", level: 5 }];
    const a = pickDuelPuzzle("2026-12-09", [1000, 1200], { rated, classic });
    expect(a).toBe(pickDuelPuzzle("2026-12-09", [1200, 1000], { rated, classic }));
    const pz = rated.find((p) => p.id === a)!;
    expect(Math.abs(pz.rating - 1100)).toBeLessThanOrEqual(240);
    // fewer than two rated players: an easy classic puzzle
    expect(["c1", "c2"]).toContain(pickDuelPuzzle("2026-12-09", [1000], { rated, classic }));
    expect(pickDuelPuzzle("2026-12-09", [], { rated: [], classic: [] })).toBeNull();
    // already-used puzzles are skipped
    expect(pickDuelPuzzle("2026-12-09", [], { rated, classic }, new Set(["c1"]))).toBe("c2");
    expect(hashStr("x")).toBe(hashStr("x"));
  });
  it("is open a day either side of today (time zones)", () => {
    expect(duelOpen("2026-12-09", NOW)).toBe(true);
    expect(duelOpen("2026-12-08", NOW)).toBe(true);
    expect(duelOpen("2026-12-10", NOW)).toBe(true);
    expect(duelOpen("2026-12-07", NOW)).toBe(false);
  });
});

describe("item rules: duels", () => {
  const base = { date: "2026-12-09", puzzleId: "LIAkY8" };
  const stored = (results: Record<string, DuelEntry>): StoredItem => ({ kind: "duel", owner: "par", data: { ...base, results } });
  it("anyone creates today's duel, with at most their own result", () => {
    const v = checkWrite(K, "duel", null, { ...base, results: {} }, members, ctx);
    expect(v.ok && v.data).toEqual({ ...base, results: {} });
    expect(checkWrite(P, "duel", null, { ...base, results: { par: e() } }, members, ctx).ok).toBe(true);
    expect(checkWrite(K, "duel", null, { ...base, results: { kid2: e() } }, members, ctx)).toMatchObject({ ok: false, status: 403 });
    expect(checkWrite(K, "duel", null, { ...base, date: "2026-11-01", results: {} }, members, ctx)).toMatchObject({ ok: false, code: "duel_closed" });
    expect(checkWrite(K, "duel", null, { ...base, puzzleId: "bad id!", results: {} }, members, ctx)).toMatchObject({ ok: false, code: "bad_duel" });
  });
  it("each member adds only their own entry, once; others' entries come from the server", () => {
    const one = stored({ par: e({ hints: 1 }) });
    const v = checkWrite(K, "duel", one, { ...base, results: { kid: e({ ts: 5 }) } }, members, ctx);
    expect(v.ok).toBe(true);
    if (v.ok) { expect(Object.keys(v.data.results as object).sort()).toEqual(["kid", "par"]); expect((v.data.results as Record<string, DuelEntry>).kid!.ts).toBe(NOW); }
    expect(checkWrite(K, "duel", one, { ...base, results: { kid: e(), par: e({ hints: 3 }) } }, members, ctx)).toMatchObject({ ok: false, status: 403 });
    expect(checkWrite(K, "duel", one, { ...base, results: { par: e({ hints: 3 }) } }, members, ctx)).toMatchObject({ ok: false, status: 403 });
    expect(checkWrite(P, "duel", one, { ...base, results: { par: e() } }, members, ctx)).toMatchObject({ ok: false, code: "already_played" });
    expect(checkWrite(K, "duel", one, { ...base, puzzleId: "other", results: { kid: e() } }, members, ctx).ok).toBe(false);
    expect(checkWrite(K, "duel", one, { ...base, results: { kid: e({ hints: -1 }) } }, members, ctx).ok).toBe(false);
    expect(checkWrite(K, "duel", stored({}), { ...base, results: { kid: e() } }, members, { now: NOW + 3 * 864e5 })).toMatchObject({ ok: false, code: "duel_closed" });
  });
  it("hides other results until you've played, while the duel is open", () => {
    const it = stored({ par: e({ hints: 2, ms: 1234 }) });
    const seen = forReader(K, it, NOW).results as Record<string, DuelEntry>;
    expect(seen.par).toMatchObject({ hidden: true, hints: 0, ms: 0 });
    expect(forReader(P, it, NOW)).toBe(it.data);
    expect(forReader(K, it, NOW + 5 * 864e5)).toBe(it.data); // old duels are history
    expect(visibleTo(K, it)).toBe(true);
    expect(checkDelete(P, it).ok).toBe(false);
  });
});

/* ---------------- family chess ---------------- */
const game = (o: Partial<GameData> = {}): GameData => ({ white: "par", black: "kid", moves: [], fen: START_FEN, status: "active", lastMoveAt: 1, ...o });
const gi = (d: GameData, owner = "par"): StoredItem => ({ kind: "game", owner, data: d as unknown as Record<string, unknown> });
/** Plays moves through the rules, as the right players. */
function play(moves: string[]): GameData {
  let g = game();
  for (const m of moves) {
    const who = toMove(g) === "par" ? P : K;
    const v = checkWrite(who, "game", gi(g), { ...g, moves: [...g.moves, m] }, members, ctx);
    if (!v.ok) throw new Error(`${m}: ${v.code}`);
    g = v.data as unknown as GameData;
  }
  return g;
}

describe("item rules: family games", () => {
  it("a player challenges another family member; the server sets the start", () => {
    const v = checkWrite(K, "game", null, { white: "kid", black: "par", moves: ["e2e4"], fen: "x", status: "checkmate" }, members, ctx);
    expect(v.ok).toBe(false);
    const ok = checkWrite(K, "game", null, { white: "kid", black: "par", moves: [], fen: "x", status: "checkmate", winner: "kid" }, members, ctx);
    expect(ok.ok && ok.data).toEqual({ white: "kid", black: "par", moves: [], fen: START_FEN, status: "active", lastMoveAt: NOW });
    expect(checkWrite(K, "game", null, { white: "par", black: "kid2" }, members, ctx)).toMatchObject({ ok: false, status: 403 }); // not a player
    expect(checkWrite(K, "game", null, { white: "kid", black: "stranger" }, members, ctx)).toMatchObject({ ok: false, code: "bad_game" });
    expect(checkWrite(K, "game", null, { white: "kid", black: "kid" }, members, ctx).ok).toBe(false);
  });
  it("only the side to move appends exactly one legal move", () => {
    const g = game();
    expect(isMyTurn(g, "par")).toBe(true);
    expect(checkWrite(K, "game", gi(g), { ...g, moves: ["e2e4"] }, members, ctx)).toMatchObject({ ok: false, code: "not_your_turn" });
    expect(checkWrite(P, "game", gi(g), { ...g, moves: ["e2e4", "e7e5"] }, members, ctx)).toMatchObject({ ok: false, status: 403 });
    expect(checkWrite(P, "game", gi(g), { ...g, moves: ["e2e5"] }, members, ctx)).toMatchObject({ ok: false, code: "illegal_move" });
    expect(checkWrite(P, "game", gi(g), { ...g, moves: ["e2e4q"] }, members, ctx)).toMatchObject({ ok: false, code: "illegal_move" });
    expect(checkWrite(K2, "game", gi(g), { ...g, moves: ["e2e4"] }, members, ctx)).toMatchObject({ ok: false, status: 403 });
    const v = checkWrite(P, "game", gi(g), { ...g, moves: ["e2e4"], fen: "tampered", status: "checkmate", winner: "par" }, members, ctx);
    expect(v.ok).toBe(true);
    if (v.ok) { expect(v.data.status).toBe("active"); expect(v.data.winner).toBeUndefined(); expect(String(v.data.fen)).toContain(" b "); expect(v.data.lastMoveAt).toBe(NOW); }
    const after = play(["e2e4", "e7e5"]);
    expect(checkWrite(P, "game", gi(after), { ...after, moves: ["d2d4", "e7e5", "g1f3"] }, members, ctx).ok).toBe(false); // rewrote history
  });
  it("checkmate ends the game with the mover as winner", () => {
    const g = play(["f2f3", "e7e5", "g2g4", "d8h4"]); // fool's mate: Black (kid) mates
    expect(g).toMatchObject({ status: "checkmate", end: "checkmate", winner: "kid", endedAt: NOW });
    expect(checkWrite(P, "game", gi(g), { ...g, status: "resigned" }, members, ctx)).toMatchObject({ ok: false, code: "game_over" });
    expect(applyMove(START_FEN, "e2e4")?.san).toBe("e4");
    expect(applyMove(START_FEN, "zz")).toBeNull();
  });
  it("resign: either player, any time; the other one wins", () => {
    const g = play(["e2e4"]);
    const v = checkWrite(P, "game", gi(g), { ...g, status: "resigned", winner: "par" }, members, ctx);
    expect(v.ok && v.data).toMatchObject({ status: "resigned", winner: "kid", end: "resigned" });
    expect(checkWrite(K2, "game", gi(g), { ...g, status: "resigned" }, members, ctx).ok).toBe(false);
  });
  it("draw: offer, decline, offer again, accept; can't accept your own offer", () => {
    const g = play(["e2e4", "e7e5"]);
    const off = checkWrite(K, "game", gi(g), { ...g, offeredDraw: "kid" }, members, ctx);
    expect(off.ok && off.data.offeredDraw).toBe("kid");
    const offered = (off.ok ? off.data : {}) as unknown as GameData;
    expect(checkWrite(K, "game", gi(offered), { ...offered, status: "draw" }, members, ctx)).toMatchObject({ ok: false, code: "no_draw_offer" });
    expect(checkWrite(P, "game", gi(offered), { ...offered, offeredDraw: "par" }, members, ctx).ok).toBe(false); // already an offer on the table
    const dec = checkWrite(P, "game", gi(offered), { ...offered, offeredDraw: undefined }, members, ctx);
    expect(dec.ok && dec.data.offeredDraw).toBeUndefined();
    const acc = checkWrite(P, "game", gi(offered), { ...offered, status: "draw" }, members, ctx);
    expect(acc.ok && acc.data).toMatchObject({ status: "draw", end: "agreed" });
    // a move declines a pending offer
    const mv = checkWrite(P, "game", gi(offered), { ...offered, moves: [...offered.moves, "g1f3"] }, members, ctx);
    expect(mv.ok && mv.data.offeredDraw).toBeUndefined();
    // offering for someone else is not allowed
    expect(checkWrite(K, "game", gi(g), { ...g, offeredDraw: "par" }, members, ctx).ok).toBe(false);
  });
  it("deleting: parents any game, a player only an unstarted challenge", () => {
    expect(checkDelete(K, gi(game())).ok).toBe(true);
    expect(checkDelete(K, gi(play(["e2e4"]))).ok).toBe(false);
    expect(checkDelete(K2, gi(game())).ok).toBe(false);
    expect(checkDelete(P, gi(play(["e2e4"]))).ok).toBe(true);
    expect(visibleTo(K2, gi(game()))).toBe(true);
  });
});

/* ---------------- weekly scoreboard ---------------- */
describe("family scoreboard", () => {
  const wk = { from: "2026-12-07", to: "2026-12-13", ...weekRangeMs("2026-12-07", 0) };
  const ms: WeekMember[] = [
    { id: "par", display: "Mom", role: "parent" },
    { id: "kid", display: "Sam", role: "student", xp: 120, problems: 4, puzzles: 2 },
    { id: "kid2", display: "Ava", role: "student", xp: 300, problems: 1, puzzles: 0 },
  ];
  it("counts duel wins and games inside the week only", () => {
    const duels: DuelData[] = [
      { date: "2026-12-08", puzzleId: "a", results: { par: e({ hints: 0 }), kid: e({ hints: 1 }) } },
      { date: "2026-12-06", puzzleId: "b", results: { par: e(), kid: e({ hints: 2 }) } }, // last week
      { date: "2026-12-09", puzzleId: "c", results: { kid: e() } }, // only one player
    ];
    const games = [game({ status: "checkmate", winner: "kid", endedAt: wk.start + 1000 }), game({ status: "resigned", winner: "par", endedAt: wk.start - 1 }), game()];
    const rows = scoreboard(ms, duels, games, wk);
    const by = Object.fromEntries(rows.map((r) => [r.id, r]));
    expect(by.par).toMatchObject({ duelWins: 1, gamesWon: 0, puzzles: null, xp: null, points: 3 });
    expect(by.kid).toMatchObject({ duelWins: 0, gamesWon: 1, puzzles: 2, problems: 4, xp: 120, points: 9 });
    expect(by.kid2!.points).toBe(1);
    expect(rows[0]!.id).toBe("kid");
    expect(championLine(rows, "kid")).toMatch(/you!/);
    expect(championLine(rows, "par")).toMatch(/Sam!/);
  });
  it("has no champion in an empty week, and shares the title on a tie", () => {
    const quiet = scoreboard(ms.map((m) => ({ ...m, xp: 0, problems: 0, puzzles: 0 })), [], [], wk);
    expect(champions(quiet)).toEqual([]);
    expect(championLine(quiet)).toMatch(/No champion yet/);
    const tie = scoreboard([{ id: "a", display: "A", role: "student", problems: 2 }, { id: "b", display: "B", role: "student", problems: 2 }], [], [], wk);
    expect(championLine(tie)).toMatch(/Joint family champions this week: A and B/);
  });
});

/* ---------------- friends league ---------------- */
describe("friends league", () => {
  const rows: StandingRow[] = [
    { id: "u1", display: "Maya", family: "f2", xp: 140, solved: 6 },
    { id: "u2", display: "Sam", family: "f1", xp: 137, solved: 9 },
    { id: "u3", display: "Leo", family: "f2", xp: null, solved: null },
    { id: "u4", display: "Ava", family: "f1", xp: 137, solved: 9 },
  ];
  it("sorts by XP, then problems, then name, and shares places on a tie", () => {
    const s = standings(rows, { id: "u2", family: "f1" });
    expect(s.map((r) => r.display)).toEqual(["Maya", "Ava", "Sam", "Leo"]);
    expect(s.map((r) => r.place)).toEqual([1, 2, 2, 4]);
    expect(s.find((r) => r.display === "Leo")).toMatchObject({ xp: 0, solved: 0 });
  });
  it("only sends display name, the two numbers and flags", () => {
    const s = standings(rows, { id: "u2", family: "f1" });
    for (const r of s) expect(Object.keys(r).sort()).toEqual(["display", "me", "mine", "place", "solved", "xp"]);
    expect(s.filter((r) => r.me).map((r) => r.display)).toEqual(["Sam"]);
    expect(s.filter((r) => r.mine).map((r) => r.display).sort()).toEqual(["Ava", "Sam"]);
  });
  it("writes a friendly line", () => {
    expect(leagueNudge(standings(rows, { id: "u2", family: "f1" }))).toBe("3 XP behind Maya! One more problem could do it.");
    expect(leagueNudge(standings(rows, { id: "u1", family: "f2" }))).toBe("You're in the lead by 3 XP. Keep it going!");
    expect(leagueNudge(standings(rows, { id: "u4", family: "f1" }))).toMatch(/3 XP behind Maya/);
    expect(leagueNudge(standings([rows[0]!], { id: "u1", family: "f2" }))).toMatch(/first one here/);
    expect(leagueNudge(standings(rows, { id: "nobody", family: "f9" }))).toBe("");
    const tied = standings([{ id: "a", display: "A", family: "x", xp: 5, solved: 1 }, { id: "b", display: "B", family: "y", xp: 5, solved: 1 }], { id: "b", family: "y" });
    expect(leagueNudge(tied)).toMatch(/tied for first with A/);
  });
  it("normalises codes and names", () => {
    expect(normalizeCode(" abcd efgh ")).toBe("ABCD-EFGH");
    expect(normalizeCode("abcd-efg")).toBeNull();
    expect(normalizeCode(42)).toBeNull();
    expect(leagueName("  Maple   Street ")).toBe("Maple Street");
    expect(leagueName("")).toBeNull();
    expect(leagueName("x".repeat(41))).toBeNull();
    expect(leagueCode(new Uint8Array([0, 1, 2, 3, 4, 5, 6, 7]))).toMatch(/^[A-Z2-9]{4}-[A-Z2-9]{4}$/);
  });
});
