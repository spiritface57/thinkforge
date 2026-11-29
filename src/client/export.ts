// Weekly export for Claude (thinkforge-export-v1) and the short text summary.
import { BANK, remaining, unseen } from "./bank";
import { COACH } from "./coach";
import { SKILLS } from "./content";
import { S, prof, render, store, toast } from "./store";
import type { ExportV1 } from "./types";
import { dayStr } from "./util";

const daySum = (k: string): number => { const d = S.days[k]; return d ? Object.values(d.sec).reduce((x, y) => x + y, 0) : 0; };

export function buildExport(): ExportV1 {
  const p = prof(), since = p.lastExport || 0;
  const atts = S.attempts.filter((a) => a.ts > since || !p.lastExport).slice(0, 250).map((a) => {
    const pr = BANK.byId[a.problemId];
    return {
      attemptId: a.id, day: a.day, problemId: a.problemId, title: a.title, skill: a.skillId, diff: a.diff, answerType: pr ? pr.answerType : ("" as const),
      question: pr ? pr.prompt.slice(0, 1500) : "", correctAnswer: pr ? pr.finalAnswer : "", rubric: pr ? pr.rubric : [],
      studentFinal: a.final, studentWork: a.work, autoCorrect: a.correct, selfScore: a.score, parentScore: a.parentScore ?? null,
      rubricMissed: a.missed || [], hints: a.hints, tries: a.tries, review: a.review, boss: a.boss,
    };
  });
  return {
    format: "thinkforge-export-v1", exportedAt: new Date().toISOString(), since: since ? new Date(since).toISOString() : null,
    student: { name: p.name, username: studentUsername(), grade: "6 (Ontario)", interests: p.interests, streak: p.streak },
    banks: BANK.weeks, remaining: { math: remaining("math"), science: remaining("science"), english: remaining("english"), boss: unseen((x) => x.boss).length },
    minutesPerDay: Object.fromEntries([...Array(14)].map((_, i) => dayStr(i - 13)).map((k) => [k, Math.round(daySum(k) / 60)])),
    skills: Object.fromEntries(SKILLS.map((s) => [s.id, { level: p.skills[s.id]!.level, done: p.skills[s.id]!.n, solved: p.skills[s.id]!.good }])),
    openMistakes: Object.values(S.mistakes).map((m) => ({ problemId: m.problemId, title: m.title, skill: m.skillId, stage: m.stage, due: m.due, note: m.misconception })),
    coachNotesAlreadyGiven: COACH.notes.filter((n) => n.attemptId).map((n) => n.attemptId!),
    attempts: atts,
    request: "Claude: read the attempts, write personal feedback for the explanations and writing (feedback/<date>.json), and write the next weekly bank targeting the weak spots.",
  };
}

export function buildSummary(): string {
  const p = prof(), now = Date.now(), wk = S.attempts.filter((a) => now - a.ts < 8 * 864e5);
  const L: string[] = [];
  L.push(`THINKFORGE WEEKLY SUMMARY (${dayStr(-7)} to ${dayStr()}), student: ${p.name}, Grade 6 Ontario`);
  L.push(`Banks loaded: ${BANK.weeks.join(", ") || "none"}. Problems left unseen: math ${remaining("math")}, science ${remaining("science")}, english ${remaining("english")}, boss ${unseen((x) => x.boss).length}.`);
  L.push("Minutes per day: " + [...Array(7)].map((_, i) => dayStr(i - 6)).map((k) => k.slice(5) + "=" + Math.round(daySum(k) / 60)).join(", "));
  L.push(""); L.push("SKILLS (level 1-5 | attempts this week | avg score this week | avg hints):");
  SKILLS.forEach((s) => {
    const xs = wk.filter((a) => a.skillId === s.id);
    L.push(`- ${s.id} ${s.name}: L${p.skills[s.id]!.level.toFixed(1)} | ${xs.length} | ${xs.length ? Math.round(xs.reduce((a, b) => a + b.score, 0) / xs.length) : "-"} | ${xs.length ? (xs.reduce((a, b) => a + b.hints, 0) / xs.length).toFixed(1) : "-"}`);
  });
  L.push(""); L.push("STRUGGLES THIS WEEK (score < 70):");
  wk.filter((a) => a.score < 70).slice(0, 25).forEach((a) => {
    L.push(`- [${a.problemId}] ${a.title} (${a.skillId}, L${a.diff}) score ${a.score}${a.parentScore != null ? " (parent-checked)" : ""}, tries ${a.tries}, hints ${a.hints}${a.correct === false ? `, gave "${(a.final || "").slice(0, 40)}"` : ""}${a.missed && a.missed.length ? `, missed: ${a.missed.join(" / ")}` : ""}`);
    if (a.work) L.push(`  work: ${a.work.replace(/\s+/g, " ").slice(0, 260)}`);
  });
  const ws = wk.filter((a) => BANK.byId[a.problemId] && BANK.byId[a.problemId]!.answerType === "writing").slice(0, 3);
  if (ws.length) { L.push(""); L.push("WRITING SAMPLES:"); ws.forEach((a) => L.push(`- ${a.title} (score ${a.score}): ${a.work.replace(/\s+/g, " ").slice(0, 600)}`)); }
  L.push(""); L.push(`Open Fix-it items: ${Object.keys(S.mistakes).length}. Streak: ${p.streak}. Interests: ${p.interests.join(", ")}.`);
  L.push(""); L.push("Please write the next weekly Thinkforge bank using the same JSON format, targeting the weak skills above, raising difficulty where he scored well.");
  return L.join("\n");
}

/** Downloads the export. `all` ignores the last export date (everything, up to 250 attempts). */
export function doExport(all: boolean): void {
  const p = prof(); const keep = p.lastExport; if (all) p.lastExport = 0;
  const data = buildExport(); if (all) p.lastExport = keep;
  const blob = new Blob([JSON.stringify(data, null, 1)], { type: "application/json" });
  const url = URL.createObjectURL(blob); const a = document.createElement("a");
  a.href = url; a.download = `thinkforge-export-${studentUsername() || "student"}-${dayStr()}.json`; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 2000);
  p.lastExport = Date.now(); store.profile(); toast("File downloaded"); render();
}

/** Username of the student being exported (the coach-note files use it to target that student). */
function studentUsername(): string {
  return (S.role === "parent" ? S.family.find((m) => m.id === S.as)?.username : S.user?.username) || "";
}
