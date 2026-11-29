// Coach notes: personal feedback written by Claude from the weekly export (public/feedback).
import { S } from "./store";
import type { CoachNote, FeedbackDoc, FeedbackIndex } from "./types";
import { clamp } from "./util";

export const COACH: { notes: CoachNote[]; byAttempt: Record<string, CoachNote>; loaded?: boolean } = { notes: [], byAttempt: {} };

/** Loads coach notes for one student: files with a "student" field only show to that username. */
export async function loadCoach(username: string): Promise<void> {
  COACH.notes = []; COACH.byAttempt = {};
  try {
    const idx = await fetch("/feedback/index.json", { cache: "no-cache" }).then((r) => (r.ok ? (r.json() as Promise<FeedbackIndex>) : { files: [] }));
    const all = await Promise.all((idx.files || []).map((f) =>
      fetch("/feedback/" + encodeURIComponent(f), { cache: "no-cache" })
        .then((r) => (r.ok ? (r.json() as Promise<FeedbackDoc>) : null))
        .catch(() => null)));
    all.filter((d): d is FeedbackDoc => !!d && (!d.student || d.student.toLowerCase() === username.toLowerCase())).forEach((doc) => {
      const general = Array.isArray(doc.notes) ? doc.notes : [];
      general.forEach((n, i) => COACH.notes.push({ id: (doc.id || "fb") + "-g" + i, kind: "general", title: String(n.title || "A note from your coach"), text: String(n.text || ""), date: String(doc.date || "") }));
      (Array.isArray(doc.attempts) ? doc.attempts : []).forEach((f) => {
        if (!f || !f.attemptId) return;
        const n: CoachNote = {
          id: "a-" + f.attemptId, kind: "attempt", attemptId: String(f.attemptId), problemId: String(f.problemId || ""), title: String(f.title || ""),
          text: String(f.feedback || ""), strength: String(f.strength || ""), nextStep: String(f.nextStep || ""), misconception: String(f.misconception || ""),
          coachScore: Number.isFinite(f.score) ? clamp(Math.round(f.score!), 0, 100) : null, date: String(doc.date || ""),
        };
        COACH.notes.push(n); COACH.byAttempt[n.attemptId!] = n;
      });
    });
  } catch (e) { console.warn("coach notes failed", e); }
  COACH.loaded = true;
}

export function unreadNotes(): CoachNote[] { const r = (S.profile && S.profile.notesRead) || {}; return COACH.notes.filter((n) => !r[n.id]); }

/** Coach notes refine the attempt record (error pattern and, if given, a fairer score). */
export function applyCoach(): void {
  S.attempts.forEach((a) => {
    const n = COACH.byAttempt[a.id]; if (!n) return;
    if (n.misconception) a.misconception = n.misconception;
    if (n.coachScore !== null && n.coachScore !== undefined && a.parentScore == null) a.coachScore = n.coachScore;
  });
}
