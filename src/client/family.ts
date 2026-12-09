// Family items: rewards a parent sets, notes between parent and child, and stumps a child writes for a parent.
// Stored by the worker in one family_items table (GET/PUT/DELETE /api/items); the server enforces who may write what.
import { S, api, prof, q, render, store, toast, type ApiError } from "./store";
import type { FamilyItem, ItemKind, NoteData, RewardData, StumpData } from "./types";
import { clone, uid } from "./util";

export const FAM: { rewards: FamilyItem<RewardData>[]; notes: FamilyItem<NoteData>[]; stumps: FamilyItem<StumpData>[]; loaded: boolean; at: number } = {
  rewards: [], notes: [], stumps: [], loaded: false, at: 0,
};
type DataOf<K extends ItemKind> = K extends "reward" ? RewardData : K extends "note" ? NoteData : StumpData;
const listOf = <K extends ItemKind>(kind: K): FamilyItem<DataOf<K>>[] =>
  (kind === "reward" ? FAM.rewards : kind === "note" ? FAM.notes : FAM.stumps) as unknown as FamilyItem<DataOf<K>>[];
const setList = <K extends ItemKind>(kind: K, xs: FamilyItem<DataOf<K>>[]) => {
  if (kind === "reward") FAM.rewards = xs as unknown as FamilyItem<RewardData>[];
  else if (kind === "note") FAM.notes = xs as unknown as FamilyItem<NoteData>[];
  else FAM.stumps = xs as unknown as FamilyItem<StumpData>[];
};

export function clearFamily(): void { FAM.rewards = []; FAM.notes = []; FAM.stumps = []; FAM.loaded = false; FAM.at = 0; }

/** Loads all three kinds. `soft` skips the request if the last load was under 20 s ago. */
export async function loadFamily(soft = false): Promise<void> {
  if (soft && Date.now() - FAM.at < 20_000) return;
  FAM.at = Date.now();
  try {
    const [r, n, s] = await Promise.all((["reward", "note", "stump"] as const).map((k) => api<{ items: FamilyItem<unknown>[] }>("GET", "/api/items?kind=" + k)));
    FAM.rewards = r!.items as FamilyItem<RewardData>[]; FAM.notes = n!.items as FamilyItem<NoteData>[]; FAM.stumps = s!.items as FamilyItem<StumpData>[];
    FAM.loaded = true;
    payStumpBonus();
    render();
  } catch (e) { console.warn("family items failed", e); FAM.at = 0; }
}

const ERR: Record<string, string> = {
  forbidden: "You can't change that one.", bad_recipient: "That person isn't in your family.", too_large: "That's too long to save.",
  bad_reward: "Check the reward: it needs a title and a goal.", bad_note: "Write a message or pick a sticker.", bad_stump: "Check your problem: some fields are missing or too long.",
  kind_mismatch: "That item can't be changed this way.",
};

/** Saves an item (create or update) and keeps the local list in step. Returns an error message or null. */
export async function saveItem<K extends ItemKind>(kind: K, data: DataOf<K>, id = uid()): Promise<string | null> {
  try {
    const r = await api<{ item: { owner: string; data: DataOf<K>; updated: number } }>("PUT", "/api/items/" + id, { kind, data });
    const xs = listOf(kind), old = xs.find((x) => x.id === id);
    if (old) { old.data = r.item.data; old.updated = r.item.updated; }
    else setList(kind, [{ id, kind, owner: r.item.owner, data: r.item.data, created: r.item.updated, updated: r.item.updated }, ...xs]);
    render();
    return null;
  } catch (e) {
    const err = e as ApiError;
    return ERR[err.code] || (err.status ? "Something went wrong. Try again." : "Could not reach the server. Check your connection.");
  }
}

export async function deleteItem(kind: ItemKind, id: string): Promise<void> {
  try { await api("DELETE", "/api/items/" + id); setList(kind, listOf(kind).filter((x) => x.id !== id)); render(); }
  catch (e) { toast(ERR[(e as ApiError).code] || "Could not delete. Try again."); }
}

/** Marks notes to me as read (background save). */
export function markRead(ids: string[]): void {
  const now = Date.now();
  FAM.notes.filter((n) => ids.includes(n.id) && n.data.to === S.user?.id && !n.data.readAt).forEach((n) => {
    n.data.readAt = now; q("PUT", "/api/items/" + n.id, { kind: "note", data: clone(n.data) });
  });
  render(); // clears the unread badge in the header
}

export const myId = (): string => S.user?.id || "";
export const unreadFamilyNotes = (): FamilyItem<NoteData>[] => FAM.notes.filter((n) => n.data.to === myId() && !n.data.readAt);
export const memberName = (id: string): string => S.family.find((m) => m.id === id)?.display || (id === myId() ? S.user?.display || "" : "");

/** Students: +15 XP the first time a parent tries one of their stumps. */
const STUMP_BONUS = 15;
function payStumpBonus(): void {
  if (S.role !== "kid" || !S.profile) return;
  const p = prof(); p.stumpBonus = p.stumpBonus || {};
  const fresh = FAM.stumps.filter((s) => s.owner === myId() && !p.stumpBonus![s.id] && s.data.answers.some((a) => a.by !== myId()));
  if (!fresh.length) return;
  fresh.forEach((s) => { p.stumpBonus![s.id] = Date.now(); p.xp += STUMP_BONUS; });
  store.profile();
  toast(fresh.length === 1 ? `Your parent took on "${fresh[0]!.data.title}"! +${STUMP_BONUS} XP` : `Your parents took on ${fresh.length} of your problems! +${STUMP_BONUS * fresh.length} XP`);
}
