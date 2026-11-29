// Lessons and chess content, loaded on first visit to the Learn page.
import type { ChessPuzzle, ChessTip, CourseUnit, EndgameDrill, Lesson, OpeningLine, RatedPuzzle } from "./types";
import { safeSvg } from "./bank";

export const LEARN = {
  loaded: false,
  loading: null as Promise<void> | null,
  lessons: [] as Lesson[],
  bySkill: {} as Record<string, Lesson[]>,
  puzzles: [] as ChessPuzzle[],
  tips: [] as ChessTip[],
  course: [] as CourseUnit[],
  rated: [] as RatedPuzzle[],
  endgames: [] as EndgameDrill[],
  openings: [] as OpeningLine[],
};

const getJson = async <T,>(url: string, fallback: T): Promise<T> => {
  try { const r = await fetch(url, { cache: "no-cache" }); return r.ok ? ((await r.json()) as T) : fallback; } catch { return fallback; }
};

const str = (v: unknown) => (typeof v === "string" ? v : "");

export function loadLearn(): Promise<void> {
  if (LEARN.loaded) return Promise.resolve();
  if (LEARN.loading) return LEARN.loading;
  LEARN.loading = (async () => {
    const idx = await getJson<{ files?: string[] }>("/lessons/index.json", { files: [] });
    const files = await Promise.all((idx.files || []).map((f) => getJson<Lesson[]>(`/lessons/${encodeURIComponent(f)}`, [])));
    LEARN.lessons = files.flat().filter((l) => l && str(l.id) && str(l.skill) && Array.isArray(l.sections)).map((l) => ({
      ...l, checks: Array.isArray(l.checks) ? l.checks : [], diagramSvg: safeSvg(l.diagramSvg),
    }));
    LEARN.bySkill = {};
    for (const l of LEARN.lessons) (LEARN.bySkill[l.skill] ||= []).push(l);
    for (const k of Object.keys(LEARN.bySkill)) LEARN.bySkill[k]!.sort((a, b) => (a.level === b.level ? 0 : a.level === "core" ? -1 : 1));
    const [pz, tips] = await Promise.all([getJson<ChessPuzzle[]>("/chess/puzzles.json", []), getJson<ChessTip[]>("/chess/tips.json", [])]);
    LEARN.puzzles = pz.filter((p) => p && str(p.fen) && Array.isArray(p.moves) && p.moves.length).sort((a, b) => a.level - b.level || a.id.localeCompare(b.id));
    LEARN.tips = tips.filter((t) => t && str(t.id) && str(t.body));
    const [course, rated, eg, op] = await Promise.all([
      getJson<CourseUnit[]>("/chess/course.json", []), getJson<RatedPuzzle[]>("/chess/rated.json", []),
      getJson<EndgameDrill[]>("/chess/endgames.json", []), getJson<OpeningLine[]>("/chess/openings.json", []),
    ]);
    LEARN.course = course.filter((u) => u && str(u.id) && Array.isArray(u.steps));
    LEARN.rated = rated.filter((p) => p && str(p.fen) && Array.isArray(p.moves) && p.moves.length).sort((a, b) => a.rating - b.rating);
    LEARN.endgames = eg.filter((e) => e && str(e.fen));
    LEARN.openings = op.filter((o) => o && Array.isArray(o.line) && o.line.length);
    LEARN.loaded = true;
  })();
  return LEARN.loading;
}
