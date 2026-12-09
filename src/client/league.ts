// Friends league: API calls (rules and standings are computed by the worker, see src/worker/leagues.ts).
import type { Standing } from "../worker/leagues";
import { localMonday } from "./duel";
import { api, type ApiError } from "./store";

export type { Standing };
export interface League { id: string; name: string; code?: string; createdByUs: boolean; families: number; standings: Standing[] }

const ERR: Record<string, string> = {
  bad_code: "That code doesn't match any league. Check it with the other parent.",
  too_many_attempts: "Too many wrong codes. Wait 15 minutes, then try again.",
  too_many_leagues: "Your family is already in 5 leagues. Leave one first.",
  league_full: "That league is full (20 families).",
  bad_name: "Give the league a name (up to 40 characters).",
  forbidden: "Only parents can do that.",
};
const errText = (e: unknown) => ERR[(e as ApiError).code] || ((e as ApiError).status ? "Something went wrong. Try again." : "Could not reach the server. Check your connection.");

export async function getLeagues(): Promise<League[]> {
  return (await api<{ leagues: League[] }>("GET", "/api/leagues?week=" + localMonday())).leagues;
}
export async function createLeague(name: string): Promise<{ id: string; name: string; code: string } | string> {
  try { return await api("POST", "/api/leagues", { name }); } catch (e) { return errText(e); }
}
export async function joinLeague(code: string): Promise<{ id: string; name: string } | string> {
  try { return await api("POST", "/api/leagues/join", { code }); } catch (e) { return errText(e); }
}
export async function leaveLeague(id: string): Promise<string | null> {
  try { await api("DELETE", `/api/leagues/${encodeURIComponent(id)}/membership`); return null; } catch (e) { return errText(e); }
}
