// Avatar items, board themes and their unlock rules. Pure (no app state), so it is unit-tested.
import { BADGES, RANKS } from "./content";
import { REGION, bestTier, regionAllBronze, stateRank, type MapInput, type MapResult, type Tier } from "./mapmodel";
import type { AvatarConfig, BoardTheme, Profile, Subject } from "./types";

export type Slot = keyof AvatarConfig;
export type ItemSlot = Slot | "board";

export type Cond =
  | { k: "free" }
  | { k: "xp"; n: number }
  | { k: "rank"; i: number }
  | { k: "badge"; id: string }
  | { k: "streak"; n: 3 | 7 }
  | { k: "puzzles"; n: number }
  | { k: "rating"; n: number }
  | { k: "course"; n: number }
  | { k: "region"; s: Subject }
  | { k: "medal"; tier: Tier }
  | { k: "boss" };

export interface Item { slot: ItemSlot; id: string; name: string; cond: Cond }

const FREE: Cond = { k: "free" };
export const ITEMS: Item[] = [
  ...(["s1", "s2", "s3", "s4", "s5", "s6"] as const).map((id, i): Item => ({ slot: "skin", id, name: `Tone ${i + 1}`, cond: FREE })),

  { slot: "hair", id: "none", name: "No hair", cond: FREE },
  { slot: "hair", id: "short", name: "Short", cond: FREE },
  { slot: "hair", id: "long", name: "Long", cond: FREE },
  { slot: "hair", id: "curly", name: "Curly", cond: FREE },
  { slot: "hair", id: "spiky", name: "Spiky", cond: { k: "badge", id: "first" } },
  { slot: "hair", id: "bun", name: "Top bun", cond: { k: "xp", n: 100 } },
  { slot: "hair", id: "braids", name: "Braids", cond: { k: "rank", i: 2 } },

  { slot: "eyes", id: "dots", name: "Bright", cond: FREE },
  { slot: "eyes", id: "happy", name: "Happy", cond: FREE },
  { slot: "eyes", id: "wide", name: "Curious", cond: FREE },
  { slot: "eyes", id: "wink", name: "Wink", cond: { k: "xp", n: 50 } },
  { slot: "eyes", id: "star", name: "Starry", cond: { k: "badge", id: "boss" } },

  { slot: "hat", id: "none", name: "Nothing", cond: FREE },
  { slot: "hat", id: "cap", name: "Cap", cond: FREE },
  { slot: "hat", id: "glasses", name: "Glasses", cond: FREE },
  { slot: "hat", id: "toque", name: "Toque", cond: { k: "streak", n: 3 } },
  { slot: "hat", id: "headphones", name: "Headphones", cond: { k: "xp", n: 150 } },
  { slot: "hat", id: "wizard", name: "Wizard hat", cond: { k: "rank", i: 3 } },
  { slot: "hat", id: "crown", name: "Crown", cond: { k: "badge", id: "mission" } },
  { slot: "hat", id: "astronaut", name: "Astronaut helmet", cond: { k: "region", s: "science" } },
  { slot: "hat", id: "chesscrown", name: "Chess king crown", cond: { k: "rating", n: 1300 } },

  { slot: "bg", id: "sky", name: "Sky", cond: FREE },
  { slot: "bg", id: "mint", name: "Mint", cond: FREE },
  { slot: "bg", id: "sunset", name: "Sunset", cond: FREE },
  { slot: "bg", id: "stripes", name: "Stripes", cond: { k: "xp", n: 300 } },
  { slot: "bg", id: "dots", name: "Confetti dots", cond: { k: "streak", n: 7 } },
  { slot: "bg", id: "peaks", name: "Mountain peaks", cond: { k: "region", s: "math" } },
  { slot: "bg", id: "leaves", name: "Forest leaves", cond: { k: "region", s: "english" } },

  { slot: "frame", id: "none", name: "No frame", cond: FREE },
  { slot: "frame", id: "ring", name: "Simple ring", cond: FREE },
  { slot: "frame", id: "bronze", name: "Bronze frame", cond: { k: "medal", tier: "bronze" } },
  { slot: "frame", id: "silver", name: "Silver frame", cond: { k: "medal", tier: "silver" } },
  { slot: "frame", id: "gold", name: "Gold frame", cond: { k: "medal", tier: "gold" } },
  { slot: "frame", id: "champion", name: "Boss champion", cond: { k: "boss" } },

  { slot: "board", id: "blue", name: "Classic blue", cond: FREE },
  { slot: "board", id: "wood", name: "Wood", cond: { k: "puzzles", n: 10 } },
  { slot: "board", id: "green", name: "Tournament green", cond: { k: "course", n: 3 } },
  { slot: "board", id: "ice", name: "Ice", cond: { k: "rating", n: 1150 } },
  { slot: "board", id: "night", name: "Night", cond: { k: "puzzles", n: 50 } },
];

export const itemKey = (i: Pick<Item, "slot" | "id">): string => `${i.slot}:${i.id}`;
export const ITEM: Record<string, Item> = Object.fromEntries(ITEMS.map((i) => [itemKey(i), i]));
export const itemsFor = (slot: ItemSlot): Item[] => ITEMS.filter((i) => i.slot === slot);
export const SLOTS: Slot[] = ["skin", "hair", "eyes", "hat", "bg", "frame"];
export const BOARD_THEMES = itemsFor("board").map((i) => i.id as BoardTheme);

export const DEFAULT_AVATAR: AvatarConfig = { skin: "s3", hair: "short", eyes: "dots", hat: "none", bg: "sky", frame: "none" };
export const DEFAULT_BOARD: BoardTheme = "blue";

/** Unknown or missing values fall back to the default for that slot. */
export function validateAvatar(v: unknown): AvatarConfig {
  const o = v && typeof v === "object" ? (v as Record<string, unknown>) : {};
  const out = { ...DEFAULT_AVATAR };
  for (const s of SLOTS) { const x = o[s]; if (typeof x === "string" && ITEM[`${s}:${x}`]) out[s] = x; }
  return out;
}
export const validateBoardTheme = (v: unknown): BoardTheme => (typeof v === "string" && (BOARD_THEMES as string[]).includes(v) ? (v as BoardTheme) : DEFAULT_BOARD);

export function validateUnlocks(v: unknown): { known: string[]; fresh: string[] } | undefined {
  if (!v || typeof v !== "object") return undefined;
  const o = v as Record<string, unknown>;
  const list = (x: unknown) => (Array.isArray(x) ? [...new Set(x.filter((k): k is string => typeof k === "string" && !!ITEM[k]))] : []);
  return { known: list(o.known), fresh: list(o.fresh) };
}

/** Rank index from XP (same curve as logic.rank). */
export const rankIndex = (xp: number): number => Math.floor(Math.sqrt(Math.max(0, xp) / 60));
const rankXp = (i: number) => 60 * i * i;

/** Everything the unlock rules look at. */
export interface UnlockCtx {
  xp: number; badges: Record<string, number>; streak: number;
  puzzles: number; rating: number | null; units: number;
  regionBronze: Record<Subject, boolean>; best: Tier | null; bosses: number;
}
export function unlockCtx(p: Pick<Profile, "xp" | "badges" | "streak">, inp: MapInput, m: MapResult): UnlockCtx {
  return {
    xp: p.xp || 0, badges: p.badges || {}, streak: p.streak || 0,
    puzzles: inp.chess.puzzles, rating: inp.chess.rating, units: inp.chess.units,
    regionBronze: { math: regionAllBronze(m, "math"), science: regionAllBronze(m, "science"), english: regionAllBronze(m, "english") },
    best: bestTier(m), bosses: Object.values(inp.bosses).reduce<number>((a, b) => a + (b || 0), 0),
  };
}

const TIER_RANK: Record<Tier, number> = { bronze: 2, silver: 3, gold: 4 };
export function condMet(c: Cond, x: UnlockCtx): boolean {
  switch (c.k) {
    case "free": return true;
    case "xp": return x.xp >= c.n;
    case "rank": return rankIndex(x.xp) >= c.i;
    case "badge": return !!x.badges[c.id];
    case "streak": return x.streak >= c.n || !!x.badges["streak" + c.n];
    case "puzzles": return x.puzzles >= c.n;
    case "rating": return x.rating !== null && x.rating >= c.n;
    case "course": return x.units >= c.n;
    case "region": return x.regionBronze[c.s];
    case "medal": return !!x.best && stateRank(x.best) >= TIER_RANK[c.tier];
    case "boss": return x.bosses > 0;
  }
}

const plural = (n: number, one: string, many = one + "s") => `${n} ${n === 1 ? one : many}`;

/** The unlock rule in words. */
export function condText(c: Cond): string {
  switch (c.k) {
    case "free": return "Free";
    case "xp": return `Earn ${c.n} XP`;
    case "rank": return `Reach the ${RANKS[c.i]} rank (${rankXp(c.i)} XP)`;
    case "badge": return `Earn the ${BADGES[c.id]?.n || c.id} badge`;
    case "streak": return `Practise ${c.n} days in a row`;
    case "puzzles": return `Solve ${c.n} chess puzzles`;
    case "rating": return `Reach a chess puzzle rating of ${c.n}`;
    case "course": return `Finish ${plural(c.n, "chess course unit")}`;
    case "region": return `Get bronze on every main topic in ${REGION[c.s].name}`;
    case "medal": return `Win a ${c.tier} medal on any topic of the map`;
    case "boss": return "Defeat a region boss on the map";
  }
}

/** How far there is to go ("12 more XP"); "" once unlocked. */
export function condHint(c: Cond, x: UnlockCtx): string {
  if (condMet(c, x)) return "";
  switch (c.k) {
    case "free": return "";
    case "xp": return `${c.n - x.xp} more XP`;
    case "rank": return `${rankXp(c.i) - x.xp} more XP`;
    case "badge": return BADGES[c.id]?.d || "";
    case "streak": return x.streak ? `You're on ${plural(x.streak, "day")}. ${plural(c.n - x.streak, "more day")} to go!` : `Start today: ${plural(c.n, "day")} in a row`;
    case "puzzles": return `${plural(c.n - x.puzzles, "more puzzle")}`;
    case "rating": return x.rating === null ? "Play a rated puzzle to get a rating" : `${c.n - x.rating} more rating points`;
    case "course": return `${plural(c.n - x.units, "more unit")}`;
    case "region": return "See the Adventure map in Topics";
    case "medal": return x.best ? `Your best is ${x.best}` : "Practise one topic until it shines";
    case "boss": return "Bosses wake up when a region is all bronze";
  }
}

/** Item keys unlocked by the rules right now (free ones included). */
export const unlockedByRules = (x: UnlockCtx): string[] => ITEMS.filter((i) => condMet(i.cond, x)).map(itemKey);
/** Unlocked now, or ever before (unlocks never go away). */
export const isUnlocked = (key: string, x: UnlockCtx, known: readonly string[]): boolean =>
  known.includes(key) || (!!ITEM[key] && condMet(ITEM[key]!.cond, x));

/** Keys that are unlocked by the rules but not yet known. Free items never count as new. */
export const newUnlocks = (x: UnlockCtx, known: readonly string[]): string[] => {
  const k = new Set(known);
  return ITEMS.filter((i) => i.cond.k !== "free" && condMet(i.cond, x) && !k.has(itemKey(i))).map(itemKey);
};

/** True if every item in the outfit is unlocked. */
export const outfitAllowed = (a: AvatarConfig, x: UnlockCtx, known: readonly string[]): boolean =>
  SLOTS.every((s) => isUnlocked(`${s}:${a[s]}`, x, known));
