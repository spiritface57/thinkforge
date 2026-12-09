// Glue between the pure map/avatar rules and the app state: computes the map for the signed-in student,
// celebrates new medals and unlocks once (toast + "New!" dot), and remembers what was shown.
import { DEFAULT_AVATAR, ITEM, newUnlocks, unlockCtx, type UnlockCtx } from "./avatarmodel";
import { LEARN } from "./learn";
import { computeMap, mapInput, medalKey, medalKeys, medalMessage, newMedals, type MapInput, type MapResult } from "./mapmodel";
import { S, render, saveProfileSoon, toast } from "./store";
import type { AvatarConfig, Profile } from "./types";

/** Steps per course unit, once the chess course is loaded (before that, units count as 0). */
function courseSteps(): Record<string, number> | null {
  return LEARN.loaded ? Object.fromEntries(LEARN.course.map((u) => [u.id, u.steps.length])) : null;
}

let memo: { key: string; v: { inp: MapInput; map: MapResult; ctx: UnlockCtx } } | null = null;
/** Map, its input and the unlock context for a profile. Cached on the numbers it depends on. */
export function progressOf(p: Profile): { inp: MapInput; map: MapResult; ctx: UnlockCtx } {
  const inp = mapInput(p, courseSteps());
  const key = JSON.stringify([inp, p.xp, p.streak, Object.keys(p.badges || {})]);
  if (memo?.key === key) return memo.v;
  const map = computeMap(inp);
  const v = { inp, map, ctx: unlockCtx(p, inp, map) };
  memo = { key, v };
  return v;
}

export const avatarOf = (p: Profile | null | undefined): AvatarConfig => p?.avatar || DEFAULT_AVATAR;
/** Number of avatar items unlocked but not looked at yet (drives the "New!" dot). */
export const freshCount = (): number => (S.role === "kid" && S.profile?.unlocks?.fresh.length) || 0;

/** Map nodes that just won a medal: they play a short animation the next time the map is shown. */
export const FRESH_NODES = new Set<string>();

/** After every render (student only): celebrate anything new, once. */
export function checkProgress(): void {
  const p = S.profile;
  if (S.role !== "kid" || !p || S.view === "loading" || S.view === "login" || S.view === "onboard") return;
  const { map, ctx } = progressOf(p);
  const msgs: string[] = [];
  let changed = false;

  if (!p.map) {
    // First time: earlier medals count as seen, so nobody gets a flood of toasts.
    p.map = { seen: medalKeys(map) }; changed = true;
  } else {
    for (const n of newMedals(map, p.map.seen)) { p.map.seen.push(medalKey(n)); FRESH_NODES.add(n.id); msgs.push(medalMessage(n)); changed = true; }
  }

  const fresh = newUnlocks(ctx, p.unlocks?.known || []);
  if (!p.unlocks) {
    p.unlocks = { known: fresh, fresh }; changed = true;
    if (fresh.length) msgs.push(`You've already unlocked ${fresh.length} avatar item${fresh.length > 1 ? "s" : ""}. Try them in Customize avatar!`);
  } else if (fresh.length) {
    p.unlocks.known.push(...fresh); p.unlocks.fresh.push(...fresh); changed = true;
    msgs.push(fresh.length === 1 ? `New unlock: ${ITEM[fresh[0]!]!.name}! Try it in Customize avatar.` : `${fresh.length} new avatar unlocks! Try them in Customize avatar.`);
  }

  if (msgs.length) toast(msgs.length > 2 ? `${msgs[0]} And ${msgs.length - 1} more!` : msgs.join(" "));
  if (changed) { saveProfileSoon(); render(); }
}
