// Family items: rewards a parent sets, notes between parent and child, stumps a child writes for a parent,
// the daily duel and family chess games. Stored by the worker in one family_items table (GET/PUT/DELETE /api/items);
// the server enforces who may write what.
import { S, api, prof, q, render, store, toast, type ApiError } from "./store";
import type { DuelData, FamilyItem, GameData, ItemKind, NoteData, RewardData, StumpData } from "./types";
import { clone, uid } from "./util";

interface DataMap { reward: RewardData; note: NoteData; stump: StumpData; duel: DuelData; game: GameData }
type DataOf<K extends ItemKind> = DataMap[K];
const LIST = { reward: "rewards", note: "notes", stump: "stumps", duel: "duels", game: "games" } as const;
const KINDS = Object.keys(LIST) as ItemKind[];

export const FAM: {
  rewards: FamilyItem<RewardData>[]; notes: FamilyItem<NoteData>[]; stumps: FamilyItem<StumpData>[];
  duels: FamilyItem<DuelData>[]; games: FamilyItem<GameData>[]; loaded: boolean; at: number;
} = { rewards: [], notes: [], stumps: [], duels: [], games: [], loaded: false, at: 0 };

const listOf = <K extends ItemKind>(kind: K): FamilyItem<DataOf<K>>[] => FAM[LIST[kind]] as unknown as FamilyItem<DataOf<K>>[];
const setList = <K extends ItemKind>(kind: K, xs: FamilyItem<DataOf<K>>[]): void => { (FAM as unknown as Record<string, unknown>)[LIST[kind]] = xs; };

export function clearFamily(): void { KINDS.forEach((k) => setList(k, [])); FAM.loaded = false; FAM.at = 0; }

/** Loads some kinds (all by default) and re-renders. */
export async function loadKinds(kinds: readonly ItemKind[] = KINDS): Promise<void> {
  const rs = await Promise.all(kinds.map((k) => api<{ items: FamilyItem<unknown>[] }>("GET", "/api/items?kind=" + k)));
  kinds.forEach((k, i) => setList(k, rs[i]!.items as FamilyItem<DataOf<typeof k>>[]));
}

/** Loads every kind. `soft` skips the request if the last load was under 20 s ago. */
export async function loadFamily(soft = false): Promise<void> {
  if (soft && Date.now() - FAM.at < 20_000) return;
  FAM.at = Date.now();
  try {
    await loadKinds();
    FAM.loaded = true;
    payStumpBonus();
    render();
  } catch (e) { console.warn("family items failed", e); FAM.at = 0; }
}

const ERR: Record<string, string> = {
  forbidden: "You can't change that one.", bad_recipient: "That person isn't in your family.", too_large: "That's too long to save.",
  bad_reward: "Check the reward: it needs a title and a goal.", bad_note: "Write a message or pick a sticker.", bad_stump: "Check your problem: some fields are missing or too long.",
  kind_mismatch: "That item can't be changed this way.",
  conflict: "Someone else just changed this. Showing the latest.", not_your_turn: "It isn't your move yet.", illegal_move: "That move isn't allowed.",
  game_over: "This game has already finished.", already_played: "You've already played today's duel.", duel_closed: "This duel has closed.",
  too_many_games: "There are a lot of games going. Finish some first.", bad_game: "That game can't be set up.", no_draw_offer: "The draw offer was withdrawn.",
};

export const errText = (e: unknown): string => {
  const err = e as ApiError;
  return ERR[err.code] || (err.status ? "Something went wrong. Try again." : "Could not reach the server. Check your connection.");
};

/** Saves an item (create or update) and keeps the local list in step. Returns an error message or null. */
export async function saveItem<K extends ItemKind>(kind: K, data: DataOf<K>, id = uid()): Promise<string | null> {
  try { await putItem(kind, data, id); return null; } catch (e) { return errText(e); }
}
/** Like saveItem, but throws the ApiError (for callers that react to codes such as "conflict"). */
export async function putItem<K extends ItemKind>(kind: K, data: DataOf<K>, id = uid()): Promise<FamilyItem<DataOf<K>>> {
  const r = await api<{ item: { owner: string; data: DataOf<K>; updated: number } }>("PUT", "/api/items/" + id, { kind, data });
  const xs = listOf(kind);
  let it = xs.find((x) => x.id === id);
  if (it) { it.data = r.item.data; it.updated = r.item.updated; }
  else { it = { id, kind, owner: r.item.owner, data: r.item.data, created: r.item.updated, updated: r.item.updated }; setList(kind, [it, ...xs]); }
  render();
  return it;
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
