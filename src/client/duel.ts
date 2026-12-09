// Family duel, family games and the weekly scoreboard: loading, creating and saving (state lives in FAM and WEEK).
import { type GameData, START_FEN, isMyTurn } from "../shared/chessgame";
import { pickDuelPuzzle, type DuelEntry } from "../shared/duel";
import type { WeekMember, Week } from "../shared/scoreboard";
import { mondayOf, weekDates, weekRangeMs } from "../shared/week";
import { FAM, errText, loadKinds, myId, putItem } from "./family";
import { LEARN } from "./learn";
import { S, api, render, type ApiError } from "./store";
import type { ChessPuzzle, DuelData, FamilyItem, RatedPuzzle } from "./types";
import { dayStr } from "./util";

/* ---------------- this week's family numbers ---------------- */
export interface WeekStats { week: string; from: string; to: string; members: (WeekMember & { rating?: number | null })[] }
export const WEEK: { data: WeekStats | null; at: number } = { data: null, at: 0 };

export const localMonday = (): string => mondayOf(dayStr());
/** This local week (Monday to Sunday) as dates and timestamps. */
export function thisWeek(): Week {
  const m = localMonday();
  return { ...weekDates(m), ...weekRangeMs(m, new Date().getTimezoneOffset()) };
}

export async function loadWeek(soft = false): Promise<WeekStats | null> {
  if (soft && WEEK.data && WEEK.data.week === localMonday() && Date.now() - WEEK.at < 20_000) return WEEK.data;
  try {
    WEEK.data = await api<WeekStats>("GET", `/api/family/week?week=${localMonday()}&tz=${new Date().getTimezoneOffset()}`);
    WEEK.at = Date.now(); render();
  } catch (e) { console.warn("week stats failed", e); }
  return WEEK.data;
}

/* ---------------- daily duel ---------------- */
export const todayDuel = (): FamilyItem<DuelData> | undefined => FAM.duels.find((d) => d.data.date === dayStr());
export const myDuelEntry = (d?: FamilyItem<DuelData>): DuelEntry | undefined => d?.data.results[myId()];

const PZ: { rated: RatedPuzzle[]; classic: ChessPuzzle[]; loaded: boolean } = { rated: [], classic: [], loaded: false };
/** The two puzzle sets, without loading the whole Learn library. */
export async function loadDuelPuzzles(): Promise<void> {
  if (PZ.loaded) return;
  if (LEARN.loaded) { PZ.rated = LEARN.rated; PZ.classic = LEARN.puzzles; PZ.loaded = true; return; }
  const get = async <T,>(url: string): Promise<T[]> => { try { const r = await fetch(url); return r.ok ? ((await r.json()) as T[]) : []; } catch { return []; } };
  const [rated, classic] = await Promise.all([get<RatedPuzzle>("/chess/rated.json"), get<ChessPuzzle>("/chess/puzzles.json")]);
  PZ.rated = rated.filter((p) => p && p.fen && Array.isArray(p.moves) && p.moves.length);
  PZ.classic = classic.filter((p) => p && p.fen && Array.isArray(p.moves) && p.moves.length);
  PZ.loaded = PZ.rated.length + PZ.classic.length > 0;
}
export type DuelPuzzle = { kind: "rated"; p: RatedPuzzle } | { kind: "classic"; p: ChessPuzzle };
export function findPuzzle(id: string): DuelPuzzle | null {
  const r = PZ.rated.find((x) => x.id === id); if (r) return { kind: "rated", p: r };
  const c = PZ.classic.find((x) => x.id === id); return c ? { kind: "classic", p: c } : null;
}

/** Today's duel, created (with the puzzle locked in for everyone) if nobody has started it yet. Returns an error message on failure. */
export async function openTodayDuel(): Promise<FamilyItem<DuelData> | string> {
  try { await loadKinds(["duel"]); } catch (e) { return errText(e); }
  await loadDuelPuzzles();
  const have = todayDuel(); if (have) return have;
  const wk = await loadWeek(true);
  const ratings = (wk?.members || []).map((m) => m.rating).filter((r): r is number => typeof r === "number");
  const puzzleId = pickDuelPuzzle(dayStr(), ratings, { rated: PZ.rated, classic: PZ.classic }, new Set(FAM.duels.map((d) => d.data.puzzleId)));
  if (!puzzleId) return "The puzzles could not be loaded. Check your connection.";
  try { return await putItem("duel", { date: dayStr(), puzzleId, results: {} }); }
  catch (e) {
    if ((e as ApiError).code !== "conflict") return errText(e);
    await loadKinds(["duel"]); // someone else started it a moment ago: use theirs
    return todayDuel() || errText(e);
  }
}

/** When I first opened today's duel puzzle (kept on this device, so reopening it doesn't reset the clock). */
export function duelClock(date: string): number {
  const k = `tf-duel-${myId()}-${date}`;
  try { const v = Number(localStorage.getItem(k)); if (v > 0) return v; localStorage.setItem(k, String(Date.now())); } catch { /* storage blocked */ }
  return Date.now();
}

/** Saves my result (once). Retries once if another member saved theirs at the same moment. */
export async function saveDuelResult(d: FamilyItem<DuelData>, r: { solved: boolean; hints: number; mistakes: number }): Promise<string | null> {
  const entry: DuelEntry = { solved: r.solved, hints: Math.min(10, r.hints), mistakes: Math.min(200, r.mistakes), ms: Math.min(864e5, Math.max(0, Date.now() - duelClock(d.data.date))), ts: Date.now() };
  const data: DuelData = { date: d.data.date, puzzleId: d.data.puzzleId, results: { [myId()]: entry } };
  for (let i = 0; i < 2; i++) {
    try { await putItem("duel", data, d.id); return null; }
    catch (e) {
      if ((e as ApiError).code !== "conflict" || i) return errText(e);
      await loadKinds(["duel"]);
    }
  }
  return null;
}

/* ---------------- family games ---------------- */
export const myTurnGames = (): FamilyItem<GameData>[] => FAM.games.filter((g) => isMyTurn(g.data, myId()));

/** Re-reads the games (and duels) while a games view is open. */
export async function refreshGames(): Promise<void> {
  try { await loadKinds(["game", "duel"]); render(); } catch (e) { console.warn("games refresh failed", e); }
}

export async function newGame(opponent: string, colour: "w" | "b" | "random"): Promise<FamilyItem<GameData> | string> {
  const c = colour === "random" ? (Math.random() < 0.5 ? "w" : "b") : colour, me = myId();
  const data: GameData = { white: c === "w" ? me : opponent, black: c === "w" ? opponent : me, moves: [], fen: START_FEN, status: "active", lastMoveAt: Date.now() };
  try { return await putItem("game", data); } catch (e) { return errText(e); }
}

/** Sends one step of a game (a move, resign or a draw action). On a conflict it reloads and says so. */
export async function gameStep(g: FamilyItem<GameData>, data: GameData): Promise<string | null> {
  try { await putItem("game", data, g.id); return null; }
  catch (e) { const code = (e as ApiError).code; if (code === "conflict" || code === "not_your_turn" || code === "game_over") await refreshGames(); return errText(e); }
}

export const familyName = (id: string): string => (id === myId() ? "You" : S.family.find((m) => m.id === id)?.display || "Someone");
