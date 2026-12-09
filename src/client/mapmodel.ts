// Adventure map rules: regions, node positions, medals and locks. Pure (no app state), so it is unit-tested.
import { SKILLS } from "./content";
import type { ChessProgress, Profile, SkillState, Subject } from "./types";

export type Tier = "bronze" | "silver" | "gold";
export type NodeState = "locked" | "open" | Tier;
export type RegionId = Subject | "chess";
export type NodeKind = "skill" | "stretch" | "boss" | "chess";

export const TIERS: Tier[] = ["bronze", "silver", "gold"];
/** Skill level needed for each medal. */
export const TIER_AT: Record<Tier, number> = { bronze: 2.5, silver: 3.5, gold: 4.5 };
const ORDER: NodeState[] = ["locked", "open", "bronze", "silver", "gold"];
/** 0 locked, 1 open, 2 bronze, 3 silver, 4 gold. */
export const stateRank = (s: NodeState): number => ORDER.indexOf(s);
export const TIER_NAME: Record<Tier, string> = { bronze: "Bronze", silver: "Silver", gold: "Gold" };

/** A first-try, no-hint solve at or above the skill's level adds 0.4 (see recordResult). */
export const STRONG_STEP = 0.4;

export function medalFor(level: number): Tier | null {
  return level >= TIER_AT.gold ? "gold" : level >= TIER_AT.silver ? "silver" : level >= TIER_AT.bronze ? "bronze" : null;
}

/** The next medal and roughly how many strong solves it takes; null once gold. */
export function nextMedal(level: number): { tier: Tier; solves: number } | null {
  const tier = TIERS.find((t) => level < TIER_AT[t]);
  if (!tier) return null;
  return { tier, solves: Math.max(1, Math.ceil((TIER_AT[tier] - level) / STRONG_STEP - 1e-9)) };
}

export interface RegionDef { id: RegionId; name: string; story: string; color: string; x0: number; x1: number }
export const REGIONS: RegionDef[] = [
  { id: "math", name: "Number Mountains", color: "var(--math)", x0: 0, x1: 420,
    story: "Your adventure starts at the foot of the Number Mountains. Climb the trail one topic at a time and plant your flag at the top!" },
  { id: "science", name: "Science Archipelago", color: "var(--sci)", x0: 420, x1: 800,
    story: "The bridge to the Science Archipelago is open! Hop from island to island and test every idea you find." },
  { id: "english", name: "Word Forest", color: "var(--eng)", x0: 800, x1: 1110,
    story: "A trail opens into the Word Forest. Every tree hides a story, so read closely and listen to the leaves." },
  { id: "chess", name: "Chess Castle", color: "var(--rev)", x0: 1110, x1: 1400,
    story: "The gates of the Chess Castle swing open! Climb its three towers: puzzles, rating and the course." },
];
export const REGION: Record<RegionId, RegionDef> = Object.fromEntries(REGIONS.map((r) => [r.id, r])) as Record<RegionId, RegionDef>;

/** Map drawing size (SVG viewBox units). */
export const MAP_W = 1400, MAP_H = 560;

interface Spot { x: number; y: number; short: string; anchor?: string }
/** Where each skill sits on the map. Main topics follow the trail in course order; stretch topics hang off an anchor. */
export const SPOTS: Record<string, Spot> = {
  "m-number": { x: 60, y: 500, short: "Numbers" },
  "m-fraction": { x: 175, y: 465, short: "Fractions" },
  "m-ratio": { x: 95, y: 395, short: "Ratios" },
  "m-integer": { x: 215, y: 340, short: "Integers" },
  "m-algebra": { x: 115, y: 275, short: "Algebra" },
  "m-geometry": { x: 240, y: 215, short: "Geometry" },
  "m-data": { x: 160, y: 155, short: "Data" },
  "m-finance": { x: 270, y: 105, short: "Money" },
  "m-numtheory": { x: 335, y: 300, short: "Number theory", anchor: "m-integer" },
  "m-logic": { x: 38, y: 215, short: "Logic", anchor: "m-algebra" },
  "m-counting": { x: 60, y: 120, short: "Counting", anchor: "m-data" },

  "s-inquiry": { x: 470, y: 490, short: "Inquiry" },
  "s-bio": { x: 580, y: 425, short: "Ecosystems" },
  "s-flight": { x: 495, y: 335, short: "Flight" },
  "s-elec": { x: 615, y: 255, short: "Circuits" },
  "s-space": { x: 715, y: 170, short: "Space" },
  "s-data": { x: 690, y: 495, short: "Estimation", anchor: "s-inquiry" },
  "s-energy": { x: 480, y: 200, short: "Energy", anchor: "s-flight" },
  "s-matter": { x: 735, y: 335, short: "Matter", anchor: "s-elec" },

  "e-infer": { x: 850, y: 495, short: "Inference" },
  "e-main": { x: 965, y: 440, short: "Main idea" },
  "e-craft": { x: 865, y: 365, short: "Craft" },
  "e-vocab": { x: 985, y: 300, short: "Vocabulary" },
  "e-grammar": { x: 875, y: 225, short: "Grammar" },
  "e-argue": { x: 990, y: 160, short: "Argument" },
  "e-create": { x: 1060, y: 370, short: "Creative", anchor: "e-craft" },
};
export const BOSS_SPOT: Record<Subject, { x: number; y: number }> = {
  math: { x: 365, y: 72 }, science: { x: 735, y: 72 }, english: { x: 925, y: 82 },
};

export interface ChessTrack { id: "puz" | "rat" | "crs"; name: string; x: number; steps: number[]; what: string }
export const CHESS_TRACKS: ChessTrack[] = [
  { id: "puz", name: "Puzzles", x: 1165, steps: [10, 25, 50, 100], what: "puzzles solved" },
  { id: "rat", name: "Rating", x: 1255, steps: [1000, 1200, 1400, 1600], what: "puzzle rating" },
  { id: "crs", name: "Course", x: 1345, steps: [3, 8, 16, 24], what: "course units finished" },
];
export const CHESS_Y = [480, 410, 340, 270];
/** Milestone medals climb with the tower: bronze, silver, gold, gold. */
const MILESTONE_TIER: Tier[] = ["bronze", "silver", "gold", "gold"];

/** Everything the map needs from a profile. */
export interface MapInput {
  skills: Record<string, Pick<SkillState, "level" | "n">>;
  chess: { puzzles: number; rating: number | null; units: number };
  bosses: Partial<Record<Subject, number>>;
}

/** Puzzles solved (course puzzles plus clean rated solves), rating (null before the first rated puzzle) and finished course units. */
export function chessStats(c: ChessProgress | undefined, courseSteps: Record<string, number> | null): MapInput["chess"] {
  if (!c) return { puzzles: 0, rating: null, units: 0 };
  const rated = Object.values(c.rated || {});
  const units = courseSteps ? Object.entries(c.course || {}).filter(([id, done]) => courseSteps[id] !== undefined && new Set(done).size >= courseSteps[id]!).length : 0;
  return { puzzles: Object.keys(c.solved || {}).length + rated.filter((r) => r.ok).length, rating: rated.length ? c.rating ?? 1000 : null, units };
}

export function mapInput(p: Pick<Profile, "skills" | "chess" | "bossWins">, courseSteps: Record<string, number> | null): MapInput {
  return { skills: p.skills, chess: chessStats(p.chess, courseSteps), bosses: p.bossWins || {} };
}

export interface MapNode {
  id: string; region: RegionId; kind: NodeKind; state: NodeState;
  name: string; short: string; x: number; y: number;
  /** Trail link: the node this one is reached from (drawn as a path). */
  from?: string;
  skillId?: string;
  level?: number;
  /** One line about what's next ("About 2 more strong solves for silver"). */
  progress: string;
}
export interface RegionState { id: RegionId; open: boolean; need: string; medals: number; total: number }
export interface MapResult { regions: Record<RegionId, RegionState>; nodes: MapNode[] }

const plural = (n: number, one: string, many = one + "s") => `${n} ${n === 1 ? one : many}`;
const skillsOf = (s: Subject) => SKILLS.filter((k) => k.s === s);
/** Problems done in a subject (every recorded try counts). */
export const regionProblems = (inp: MapInput, s: Subject): number => skillsOf(s).reduce((a, k) => a + (inp.skills[k.id]?.n || 0), 0);
const totalProblems = (inp: MapInput) => (["math", "science", "english"] as const).reduce((a, s) => a + regionProblems(inp, s), 0);

/** Regions open one after another: the mountains from the start, the rest after a little practice (or any work in that subject). */
export function regionOpen(id: RegionId, inp: MapInput): { open: boolean; need: string } {
  const tot = totalProblems(inp);
  switch (id) {
    case "math": return { open: true, need: "" };
    case "science": return { open: regionProblems(inp, "science") >= 1 || tot >= 2, need: `Do ${plural(Math.max(1, 2 - tot), "more problem")} (or any science problem) to open the bridge.` };
    case "english": return { open: regionProblems(inp, "english") >= 1 || tot >= 4, need: `Do ${plural(Math.max(1, 4 - tot), "more problem")} (or any English problem) to open the trail.` };
    case "chess": {
      const c = inp.chess;
      return { open: c.puzzles > 0 || c.rating !== null || c.units > 0 || tot >= 6, need: `Solve a chess puzzle, or do ${plural(Math.max(1, 6 - tot), "more problem")}, to open the gates.` };
    }
  }
}

/** A topic counts as reached once it has been tried and is at level 2 or more. */
const reached = (k: Pick<SkillState, "level" | "n"> | undefined) => !!k && k.n >= 1 && k.level >= 2;

function skillProgress(level: number, state: NodeState): string {
  if (state === "locked") return "";
  const nx = nextMedal(level);
  if (!nx) return "Gold medal! You have mastered this spot on the map.";
  return `About ${plural(nx.solves, "more strong solve")} for ${nx.tier}. A strong solve is right on the first try with no hints.`;
}

export function computeMap(inp: MapInput): MapResult {
  const regions = {} as Record<RegionId, RegionState>;
  const nodes: MapNode[] = [];
  for (const r of REGIONS) regions[r.id] = { id: r.id, ...regionOpen(r.id, inp), medals: 0, total: 0 };

  for (const subj of ["math", "science", "english"] as const) {
    const reg = regions[subj], probs = regionProblems(inp, subj);
    const main = skillsOf(subj).filter((s) => !s.stretch);
    const all = [...main, ...skillsOf(subj).filter((s) => s.stretch)];
    for (const s of all) {
      const spot = SPOTS[s.id]!, k = inp.skills[s.id];
      const level = k?.level ?? (s.stretch ? 1.6 : 2);
      const prev = s.stretch ? spot.anchor : main[main.indexOf(s) - 1]?.id;
      const reachable = reg.open && (!prev || reached(inp.skills[prev]) || probs >= 2);
      const state: NodeState = !reachable ? "locked" : medalFor(level) ?? "open";
      const prevName = prev ? SKILLS.find((x) => x.id === prev)!.name : "";
      nodes.push({
        id: s.id, region: subj, kind: s.stretch ? "stretch" : "skill", state, name: s.name, short: spot.short, x: spot.x, y: spot.y,
        from: prev, skillId: s.id, level,
        progress: state === "locked" ? (reg.open ? `Try ${prevName} first, or do 2 problems anywhere in ${REGION[subj].name}.` : reg.need) : skillProgress(level, state),
      });
    }
    // Region boss: every main topic at bronze or better.
    const mainNodes = nodes.filter((n) => n.region === subj && n.kind === "skill");
    const behind = mainNodes.filter((n) => stateRank(n.state) < stateRank("bronze"));
    const wins = inp.bosses[subj] || 0;
    const bstate: NodeState = behind.length ? "locked" : wins > 0 ? "gold" : "open";
    nodes.push({
      id: "boss-" + subj, region: subj, kind: "boss", state: bstate, name: `${REGION[subj].name} Boss`, short: "Boss", ...BOSS_SPOT[subj],
      from: main[main.length - 1]!.id,
      progress: behind.length
        ? `Unlocks when every main topic has at least bronze. ${plural(behind.length, "topic")} to go: ${behind.map((n) => n.short).join(", ")}.`
        : wins > 0 ? `Defeated ${plural(wins, "time")}! A new Boss Puzzle waits every day.` : "The boss is awake! Beat a Boss Puzzle from this region.",
    });
  }

  const c = inp.chess, creg = regions.chess;
  for (const t of CHESS_TRACKS) {
    const value = t.id === "puz" ? c.puzzles : t.id === "crs" ? c.units : c.rating ?? 0;
    t.steps.forEach((target, i) => {
      const got = t.id === "rat" ? c.rating !== null && value >= target : value >= target;
      const prevGot = i === 0 || (t.id === "rat" ? c.rating !== null && value >= t.steps[i - 1]! : value >= t.steps[i - 1]!);
      const state: NodeState = got ? MILESTONE_TIER[i]! : creg.open && prevGot ? "open" : "locked";
      const left = target - value;
      const progress = got ? `Reached! ${t.id === "rat" ? `Rating ${target}` : `${target} ${t.what}`}.`
        : !creg.open ? creg.need
        : t.id === "rat" ? (c.rating === null ? "Play a rated puzzle to get your first rating." : `Reach a puzzle rating of ${target} (you have ${c.rating}).`)
        : `${plural(left, t.id === "puz" ? "more puzzle" : "more unit")} to go (${value} of ${target}).`;
      nodes.push({
        id: `c-${t.id}-${target}`, region: "chess", kind: "chess", state, name: t.id === "rat" ? `Rating ${target}` : `${target} ${t.what}`,
        short: String(target), x: t.x, y: CHESS_Y[i]!, from: i ? `c-${t.id}-${t.steps[i - 1]}` : undefined, progress,
      });
    });
  }

  for (const n of nodes) {
    if (n.kind === "boss") continue;
    regions[n.region].total++;
    if (stateRank(n.state) >= stateRank("bronze")) regions[n.region].medals++;
  }
  return { regions, nodes };
}

/* ---- seen keys: stories and medals shown once ---- */
export const storyKey = (r: RegionId): string => "story:" + r;
export const medalKey = (n: Pick<MapNode, "id" | "state">): string => `medal:${n.id}:${n.state}`;
const hasMedal = (n: MapNode) => stateRank(n.state) >= stateRank("bronze");

/** Medal keys for everything earned right now. */
export const medalKeys = (m: MapResult): string[] => m.nodes.filter(hasMedal).map(medalKey);
/** Medals not celebrated yet. */
export const newMedals = (m: MapResult, seen: readonly string[]): MapNode[] => {
  const s = new Set(seen);
  return m.nodes.filter((n) => hasMedal(n) && !s.has(medalKey(n)));
};
/** Open regions whose story hasn't been read. */
export const unseenStories = (m: MapResult, seen: readonly string[]): RegionDef[] =>
  REGIONS.filter((r) => m.regions[r.id].open && !seen.includes(storyKey(r.id)));

export function medalMessage(n: MapNode): string {
  if (n.kind === "boss") return `You defeated the ${n.name}!`;
  if (n.kind === "chess") return `Chess Castle milestone: ${n.name}!`;
  return `${TIER_NAME[n.state as Tier]} medal: ${n.name}!`;
}

/** Best medal on any topic (skills only), or null. */
export function bestTier(m: MapResult): Tier | null {
  let best = 0;
  for (const n of m.nodes) if (n.kind === "skill" || n.kind === "stretch") best = Math.max(best, stateRank(n.state));
  return best >= 2 ? (ORDER[best] as Tier) : null;
}
/** Every main topic in a region at bronze or better (the region boss is awake). */
export const regionAllBronze = (m: MapResult, s: Subject): boolean => {
  const b = m.nodes.find((n) => n.id === "boss-" + s);
  return !!b && b.state !== "locked";
};

/** Validates the stored map record. */
export function validateMapSeen(v: unknown): { seen: string[] } | undefined {
  if (!v || typeof v !== "object") return undefined;
  const seen = (v as { seen?: unknown }).seen;
  return { seen: Array.isArray(seen) ? [...new Set(seen.filter((x): x is string => typeof x === "string" && x.length <= 60))].slice(0, 400) : [] };
}
