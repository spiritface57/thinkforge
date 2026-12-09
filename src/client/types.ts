// Data shapes. Profile, Day, Attempt and Mistake are stored as JSON in D1 by the worker;
// Problem files live in public/bank, feedback files in public/feedback. Keep keys stable.

export type Subject = "math" | "science" | "english";
export type BlockId = Subject | "review";
export type Role = "kid" | "parent";
/** A signed-in account (role "student" maps to the app role "kid"). */
export interface Member { id: string; username: string; display: string; role: "student" | "parent" }
/** One small guiding question: the student answers it (checked when it has an answer) and moves one step closer. */
export interface GuideStep { ask: string; answer?: string; accept?: string[]; nudge?: string }

export type AnswerType = "number" | "short" | "explain" | "writing" | "visual";

/** Interactive question tools. Each one carries its own correct answer, checked by visual/check.ts. */
export type Visual =
  | { kind: "numberline"; min: number; max: number; step: number; labels?: number[]; target: number; tol?: number; marker?: string }
  | { kind: "grid"; min: number; max: number; shapes?: { points: [number, number][]; labels?: string[]; color?: string }[]; pick: number; answer: [number, number][]; connect?: boolean }
  | { kind: "shade"; rows: number; cols: number; target: number | number[]; given?: number[] }
  | { kind: "bars"; labels: string[]; values: (number | null)[]; max: number; step: number; unit?: string; answer: number[]; tol?: number }
  | { kind: "circuit"; parts: CircuitPart[]; goal: CircuitGoal }
  | { kind: "lab"; sim: "pendulum" | "ramp" };
export interface CircuitPart { id: string; type: "battery" | "bulb" | "switch"; x: number; y: number }
export interface CircuitGoal { lit?: string[]; dark?: string[]; parallel?: boolean; series?: boolean; controls?: { sw: string; bulbs: string[] } }
/** What the student built: a number, picked points, shaded cells, bar values, or wires + switch states. */
export type VisualAnswer = number | [number, number][] | number[] | { wires: [string, string][]; closed: Record<string, boolean> } | null;

export interface SkillDef {
  id: string;
  s: Subject;
  name: string;
  d: string;
  stretch?: boolean;
}

export interface SkillState {
  level: number;
  n: number;
  good: number;
  last: number;
}

export interface Settings {
  blocks: Record<BlockId, number>;
  breakMin: number;
}

export interface Profile {
  name: string;
  interests: string[];
  xp: number;
  streak: number;
  lastDay: string;
  badges: Record<string, number>;
  skills: Record<string, SkillState>;
  stats: { solved: number; nohint: number; fixed: number; writing: number };
  settings: Settings;
  boss: { day: string; done: boolean };
  pin: string;
  createdAt: number;
  notesRead?: Record<string, number>;
  lastExport?: number;
  /** Lessons the student marked as learned (id -> time). */
  learned?: Record<string, number>;
  /** Chess puzzle progress. */
  chess?: ChessProgress;
  /** Stumps a parent has tried, already paid out as bonus XP (stump id -> time). */
  stumpBonus?: Record<string, number>;
  /** Unfinished problems, keyed by session key (block id or "practice"), so they survive reloads and devices. */
  drafts?: Record<string, Draft>;
  /** Adventure map: story and medal keys already shown (see mapmodel.ts). */
  map?: { seen: string[] };
  /** Region Boss Puzzles beaten, per subject. */
  bossWins?: Partial<Record<Subject, number>>;
  /** Composed avatar (validated on load, see avatarmodel.ts). */
  avatar?: AvatarConfig;
  /** Chess board colour theme. */
  boardTheme?: BoardTheme;
  /** Avatar items already unlocked ("slot:id"), and the ones not yet looked at (the "New!" dot). */
  unlocks?: { known: string[]; fresh: string[] };
}

export interface AvatarConfig { skin: string; hair: string; eyes: string; hat: string; bg: string; frame: string }
export type BoardTheme = "blue" | "wood" | "green" | "ice" | "night";

/** A saved, unfinished problem. */
export interface Draft {
  key: string;
  block: BlockId;
  problemId: string;
  boss: boolean;
  mistakeId: string | null;
  practice: boolean;
  phase: Phase;
  answer: { final: string; work: string; vis?: VisualAnswer };
  tries: number;
  hintsShown: number;
  /** Guide steps opened so far. */
  steps?: number;
  /** Guide steps answered, and the student's answers to them. */
  guideDone?: number;
  guideAns?: string[];
  /** Saved for later without solving. */
  parked?: boolean;
  ticks: boolean[];
  correct: boolean | null;
  ts: number;
}

export interface Day {
  date: string;
  sec: Record<BlockId, number>;
  solved: number;
  xp: number;
}

export interface Attempt {
  id: string;
  ts: number;
  day: string;
  problemId: string;
  week: string;
  skillId: string;
  subj: Subject;
  block: BlockId;
  diff: number;
  title: string;
  final: string;
  work: string;
  score: number;
  correct: boolean | null;
  missed: string[];
  misconception: string;
  hints: number;
  tries: number;
  boss: boolean;
  review: boolean;
  xp: number;
  self: boolean;
  /** A "try again" from My problems: no XP, no level change. */
  practice?: boolean;
  /** Saved for later without solving (goes to the Fix-it Notebook). */
  parked?: boolean;
  /** Guide steps opened, and answered. */
  steps?: number;
  guideDone?: number;
  parentScore?: number;
  coachScore?: number;
  /** Never written by the client; read by the parent view as in the original app. */
  prompt?: string;
}

export interface Mistake {
  id: string;
  problemId: string;
  skillId: string;
  subj: Subject;
  title: string;
  misconception: string;
  created: number;
  due: string;
  stage: number;
  /** Never written by the client; read by the notebook view as in the original app. */
  prompt?: string;
  solution?: string;
}

/** One entry of a bank file (public/bank/week-NN/*.json), as written by Claude. */
export interface RawProblem {
  id?: string;
  skill?: string;
  diff?: number | string;
  boss?: boolean;
  title?: string;
  prompt?: unknown;
  answerType?: string;
  answerLabel?: string;
  finalAnswer?: string | number | null;
  accept?: unknown[];
  hints?: unknown[];
  solution?: string;
  rubric?: string | unknown[];
  funFact?: string;
  diagramSvg?: unknown;
  visual?: unknown;
  tolerance?: number | string;
  guide?: unknown;
}

export interface BankIndex {
  weeks?: { id: string; files?: string[] }[];
}

/** A normalized problem as used by the app. */
export interface Problem {
  id: string;
  week: string;
  skillId: string;
  subj: Subject;
  diff: number;
  boss: boolean;
  title: string;
  prompt: string;
  answerType: AnswerType;
  answerLabel: string;
  finalAnswer: string;
  accept: string[];
  solution: string;
  rubric: string[];
  hints: string[];
  svg: string;
  funFact: string;
  visual?: Visual;
  /** Allowed difference for number answers (labs and measurements). */
  tolerance?: number;
  /** Guiding questions that lead to the solution without showing it. */
  guide: GuideStep[];
}

/** public/feedback/<date>.json */
export interface FeedbackDoc {
  id?: string;
  /** Username this feedback is for; files without it show to every student. */
  student?: string;
  date?: string;
  notes?: { title?: string; text?: string }[];
  attempts?: {
    attemptId?: string;
    problemId?: string;
    title?: string;
    strength?: string;
    feedback?: string;
    nextStep?: string;
    misconception?: string;
    score?: number;
  }[];
}

export interface FeedbackIndex {
  files?: string[];
}

export interface CoachNote {
  id: string;
  kind: "general" | "attempt";
  title: string;
  text: string;
  date: string;
  attemptId?: string;
  problemId?: string;
  strength?: string;
  nextStep?: string;
  misconception?: string;
  coachScore?: number | null;
}

export interface StateResponse {
  role: Role;
  profile: Partial<Profile> | null;
  days: Record<string, Day>;
  attempts: Attempt[];
  mistakes: Record<string, Mistake>;
}

export type Phase = "pick" | "loading" | "solve" | "retry" | "selfcheck" | "review" | "feedback";

export interface Session {
  /** Where this session is kept: its block id, or "practice" for a try-again from My problems. */
  key: string;
  block: BlockId;
  practice?: boolean;
  phase: Phase;
  answer: { final: string; work: string; vis?: VisualAnswer };
  tries: number;
  hintsShown: number;
  /** Guide steps opened so far. */
  steps?: number;
  /** Guide steps answered, and the student's answers to them. */
  guideDone?: number;
  guideAns?: string[];
  /** Saved for later without solving. */
  parked?: boolean;
  dirty: number;
  problem?: Problem;
  skillId?: string;
  boss?: boolean;
  mistakeId?: string | null;
  result?: { score: number } | null;
  ticks?: boolean[];
  correct?: boolean | null;
  xp?: number;
  focused?: boolean;
}

export interface ExportAttempt {
  attemptId: string;
  day: string;
  problemId: string;
  title: string;
  skill: string;
  diff: number;
  answerType: AnswerType | "";
  question: string;
  correctAnswer: string;
  rubric: string[];
  studentFinal: string;
  studentWork: string;
  autoCorrect: boolean | null;
  selfScore: number;
  parentScore: number | null;
  rubricMissed: string[];
  hints: number;
  tries: number;
  review: boolean;
  boss: boolean;
}

/** The weekly export file (thinkforge-export-YYYY-MM-DD.json). */
export interface ExportV1 {
  format: "thinkforge-export-v1";
  exportedAt: string;
  since: string | null;
  student: { name: string; username?: string; grade: string; interests: string[]; streak: number };
  banks: string[];
  remaining: { math: number; science: number; english: number; boss: number };
  minutesPerDay: Record<string, number>;
  skills: Record<string, { level: number; done: number; solved: number }>;
  openMistakes: { problemId: string; title: string; skill: string; stage: number; due: string; note: string }[];
  coachNotesAlreadyGiven: string[];
  attempts: ExportAttempt[];
  request: string;
}

export type View = "loading" | "login" | "onboard" | "today" | "session" | "break" | "done" | "skills" | "mistakes" | "notes" | "parent" | "history" | "learn" | "duel" | "games" | "avatar";

export interface Lesson {
  id: string;
  skill: string;
  level: "core" | "advanced";
  title: string;
  minutes: number;
  summary: string;
  sections: { heading: string; body: string }[];
  checks: { q: string; a: string }[];
  diagramSvg?: string;
}

export interface ChessPuzzle {
  id: string;
  title: string;
  theme: string;
  level: number;
  fen: string;
  moves: string[];
  goal: string;
  hints: string[];
  keyIdea: string;
  explanation: string;
}

export interface ChessTip {
  id: string;
  title: string;
  level: string;
  category: string;
  body: string;
  example?: { fen: string; caption: string };
}

export interface ChessGame { ts: number; level: number; color: "w" | "b"; result: "win" | "loss" | "draw"; moves: number; pgn: string; accuracy?: number }
export interface ChessProgress {
  solved: Record<string, { ts: number; clean: boolean }>;
  tries: number;
  /** Puzzle rating for the Lichess set (starts at 1000). */
  rating?: number;
  rated?: Record<string, { ts: number; ok: boolean }>;
  course?: Record<string, number[]>;
  endgames?: Record<string, number>;
  openings?: Record<string, { learned?: number; practised?: number; best?: number }>;
  games?: ChessGame[];
}

export interface CourseStep {
  type: "explain" | "move";
  text: string;
  fen?: string;
  arrows?: string[];
  highlight?: string[];
  orientation?: "w" | "b";
  best?: string;
  alsoOk?: string[];
  hint?: string;
  explain?: string;
}
export interface CourseUnit { id: string; title: string; level: string; category: string; minutes: number; intro: string; steps: CourseStep[]; summary: string }
export interface RatedPuzzle { id: string; rating: number; themes: string[]; fen: string; moves: string[]; lastMove?: string; goal: string; hints: string[] }
export interface EndgameDrill { id: string; title: string; level: string; fen: string; goal: "win" | "promote" | "draw"; maxMoves: number; intro: string; technique: string; tips: string[] }
export interface OpeningLine {
  id: string; name: string; side: "w" | "b"; level: string; intro: string;
  line: { uci: string; san: string; note: string }[];
  traps?: { name: string; fen: string; moves: string[]; explain: string }[];
}

/* ---- family items (stored by the worker in family_items; rules in src/worker/items.ts) ---- */
export type ItemKind = "reward" | "note" | "stump" | "duel" | "game";
export type { DuelData, DuelEntry } from "../shared/duel";
export type { GameData } from "../shared/chessgame";
export interface FamilyItem<T> { id: string; kind: ItemKind; owner: string; data: T; created: number; updated: number }

export type RewardGoal = "xp" | "streak" | "solved" | "chess" | "lessons";
export interface RewardData {
  title: string;
  icon: string;
  goal: RewardGoal;
  target: number;
  /** A student id, or "all" for every child (each child earns it on their own). */
  for: string;
  /** When the parent handed it over, per child (student id -> time). */
  givenAt?: Record<string, number>;
}

export interface NoteData {
  /** Recipient's user id. */
  to: string;
  text: string;
  sticker?: string;
  attemptId?: string;
  problemTitle?: string;
  /** The note this one answers. */
  replyTo?: string;
  /** Sender's display name (set by the server). */
  from?: string;
  readAt?: number;
}

export interface StumpAnswer { by: string; value: string; correct: boolean; ts: number; hintsUsed: number; gaveUp?: boolean }
export interface StumpData {
  title: string;
  text: string;
  type: "number" | "short";
  answer: string;
  hints: string[];
  explain: string;
  answers: StumpAnswer[];
}
