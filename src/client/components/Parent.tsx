import { useRef, useState } from "react";
import { copySummary, logout, override, parentLogin, saveSettings, type SettingsForm } from "../actions";
import { BANK, remaining } from "../bank";
import { COACH, unreadNotes } from "../coach";
import { BLOCK_ORDER, LEVEL_NAME, SK, SKILLS, SUBJ } from "../content";
import { doExport, buildSummary } from "../export";
import { inline } from "../format";
import { missionMin } from "../logic";
import { S, prof } from "../store";
import type { BlockId, Subject } from "../types";
import { dayStr } from "../util";
import { Family } from "./Family";
import { Prompt } from "./Html";

const SUBJ_LABEL: Record<BlockId, string> = { math: "Math", science: "Science", english: "English", review: "Review" };
const SUBJECTS = ["math", "science", "english"] as const;
const daySec = (k: string) => { const d = S.days[k]; return d ? Object.values(d.sec).reduce((a, b) => a + b, 0) : 0; };

function Chart({ days }: { days: string[] }) {
  const W = 700, H = 200, pl = 34, pb = 24, pt = 10, keys = ["math", "science", "english", "review"] as const;
  const vals = days.map((k) => { const d = S.days[k]; return keys.map((s) => (d ? (d.sec[s] || 0) / 60 : 0)); });
  const max = Math.max(30, ...vals.map((v) => v.reduce((a, b) => a + b, 0))); const topV = Math.ceil(max / 30) * 30;
  const bw = (W - pl - 10) / days.length; const y = (v: number) => H - pb - (v / topV) * (H - pb - pt);
  const grid: React.ReactNode[] = [];
  for (let t = 0; t <= topV; t += 30) {
    grid.push(<line key={"l" + t} x1={pl} x2={W - 6} y1={y(t)} y2={y(t)} style={{ stroke: "var(--line)" }} strokeWidth="1" />);
    grid.push(<text key={"t" + t} x={pl - 6} y={y(t) + 4} textAnchor="end">{t}</text>);
  }
  const target = missionMin();
  return (
    <div style={{ overflowX: "auto" }}><svg className="chart" viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Minutes per day, last 14 days">
      {grid}
      <line x1={pl} x2={W - 6} y1={y(target)} y2={y(target)} style={{ stroke: "var(--ink-2)" }} strokeDasharray="4 4" />
      {vals.map((v, i) => {
        let acc = 0; const x = pl + i * bw + bw * 0.18;
        return (
          <g key={days[i]}>
            {v.map((m, j) => {
              if (m <= 0) return null;
              const y0 = y(acc + m), h = y(acc) - y0; acc += m;
              return <rect key={j} x={x.toFixed(1)} y={y0.toFixed(1)} width={(bw * 0.64).toFixed(1)} height={Math.max(0, h).toFixed(1)} style={{ fill: SUBJ[keys[j]!].c }}><title>{`${days[i]}: ${Math.round(m)} min`}</title></rect>;
            })}
            {i % 2 === 1 || i === days.length - 1 ? <text x={(x + bw * 0.32).toFixed(1)} y={H - 6} textAnchor="middle">{days[i]!.slice(5)}</text> : null}
          </g>
        );
      })}
    </svg></div>
  );
}

export function Parent() {
  const summaryRef = useRef<HTMLTextAreaElement>(null);
  const [formKey, setFormKey] = useState(0);
  if (S.role !== "parent") {
    return (
      <main><div className="card stack" style={{ maxWidth: 420, justifySelf: "center" }}>
        <h2>Parent section</h2>
        <p className="muted">This part is for parents. A parent signs in with their own account.</p>
        <button className="btn primary" onClick={() => void parentLogin()}>Sign out so a parent can sign in</button>
      </div></main>
    );
  }
  if (!S.profile) {
    const kid = S.family.find((m) => m.id === S.as);
    return (
      <main>
        <div className="row"><h1>Parent dashboard</h1><span className="spacer"></span><button className="btn ghost" onClick={() => void logout()}>Sign out</button></div>
        <Family />
        {kid ? <section className="card"><h3>{kid.display} hasn't started yet</h3><p className="muted">Progress appears here after {kid.display} signs in for the first time.</p></section> : null}
      </main>
    );
  }
  const p = prof();
  const now = Date.now(), wk = S.attempts.filter((a) => now - a.ts < 7 * 864e5);
  const days14 = [...Array(14)].map((_, i) => dayStr(i - 13));
  const weekMin = days14.slice(-7).reduce((s, k) => s + daySec(k), 0) / 60;
  const avg = wk.length ? Math.round(wk.reduce((s, a) => s + a.score, 0) / wk.length) : 0;
  const bySub = SUBJECTS.map((sub) => {
    const xs = S.attempts.filter((a) => a.subj === sub).slice(0, 30);
    return { sub, n: xs.length, avg: xs.length ? Math.round(xs.reduce((s, a) => s + a.score, 0) / xs.length) : null, hint: xs.length ? (xs.reduce((s, a) => s + a.hints, 0) / xs.length).toFixed(1) : "—" };
  });
  const mis: Record<string, { t: string; n: number; skill: string }> = {};
  S.attempts.filter((a) => now - a.ts < 30 * 864e5 && a.score < 70 && a.misconception).forEach((a) => {
    const k = a.misconception.toLowerCase(); (mis[k] = mis[k] || { t: a.misconception, n: 0, skill: a.skillId }).n++;
  });
  const misList = Object.values(mis).sort((a, b) => b.n - a.n).slice(0, 8);
  const st = p.settings;
  const newSince = S.attempts.filter((a) => a.ts > (p.lastExport || 0)).length;

  const submitSettings = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const el = e.currentTarget.elements;
    const val = (id: string) => (el.namedItem(id) as HTMLInputElement | HTMLSelectElement).value;
    const f: SettingsForm = {
      name: val("setName"), interests: val("setInt"),
      blocks: Object.fromEntries(BLOCK_ORDER.map((b) => [b, val("setB_" + b)])) as Record<BlockId, string>,
      levels: Object.fromEntries(SUBJECTS.map((s) => [s, val("setL_" + s)])) as Record<Subject, string>,
    };
    saveSettings(f);
    setFormKey((k) => k + 1); // re-create the form from the saved values, like the original re-render
  };

  return (
    <main>
      <div className="row"><h1>Parent dashboard</h1><span className="spacer"></span><button className="btn ghost" onClick={() => void logout()}>Sign out</button></div>
      <Family />
      <h2 style={{ marginTop: 8 }}>{p.name || S.family.find((m) => m.id === S.as)?.display}'s progress</h2>
      <p className="small muted">Problem bank: <span className="mono">{BANK.weeks.join(", ") || "—"}</span> · Problems left: math <span className="mono">{remaining("math")}</span>, science <span className="mono">{remaining("science")}</span>, English <span className="mono">{remaining("english")}</span></p>
      <section className="grid g4">
        <div className="card"><div className="statn mono">{Math.round(weekMin)}</div><span className="small muted">minutes practised in the last 7 days</span></div>
        <div className="card"><div className="statn mono">{wk.length}</div><span className="small muted">problems in the last 7 days</span></div>
        <div className="card"><div className="statn mono">{avg}</div><span className="small muted">average score (out of 100)</span></div>
        <div className="card"><div className="statn mono">{p.streak}</div><span className="small muted">day streak</span></div>
      </section>
      <section className="card stack"><h3>Daily practice time (last 14 days, minutes)</h3><Chart days={days14} />
        <div className="row small">{(["math", "science", "english", "review"] as const).map((s) => <span key={s} className="row" style={{ gap: 6 }}><i className="dot" style={{ background: SUBJ[s].c }}></i>{SUBJ_LABEL[s]}</span>)}</div></section>
      <section className="grid g3">{bySub.map((x) => (
        <div key={x.sub} className="card stack"><h3 style={{ color: SUBJ[x.sub].c }}>{SUBJ_LABEL[x.sub]}</h3><div className="statn mono">{x.avg ?? "—"}</div>
          <span className="small muted">Average of the last 30 attempts · {x.n} attempts · {x.hint} hints on average</span>
          <div className="stack small">{SKILLS.filter((s) => s.s === x.sub).map((s) => <div key={s.id} className="row" style={{ gap: 8 }}><span style={{ flex: 1, minWidth: 0 }}>{s.name}</span><span className="mono">{p.skills[s.id]!.level.toFixed(1)}</span></div>)}</div></div>
      ))}</section>
      <section className="card stack"><h3>Most frequently missed points (last 30 days)</h3>
        {misList.length ? <div className="stack">{misList.map((m) => <div key={m.t} className="row"><span className="chip bad mono">×{m.n}</span><span style={{ flex: 1, minWidth: 0 }}>{m.t}</span><span className="small muted">{SK[m.skill]?.name || ""}</span></div>)}</div>
          : <p className="muted">No clear error pattern recorded yet.</p>}
        <p className="small muted">{Object.keys(S.mistakes).length} items in the Fix-it Notebook are waiting for review.</p></section>
      <section className="card stack"><h3>Weekly export for Claude</h3>
        <p className="muted">Download the export file every week and send it to Claude in a chat. It contains your son's full answers and explanations. Claude writes personal feedback on each one and builds next week's problem bank around his weak spots. Once published, the feedback appears for him as "Coach notes".</p>
        <p className="small muted">{p.lastExport ? <>Last export: <span className="mono">{new Date(p.lastExport).toLocaleDateString("en-CA")}</span>. A new export only includes attempts made after it.</> : "No export yet."} · <span className="mono">{newSince}</span> new attempts</p>
        <div className="row"><button className="btn primary" onClick={() => doExport(false)}>Download export file</button><button className="btn" onClick={() => void copySummary(summaryRef.current)}>Copy short summary</button>{p.lastExport ? <button className="btn ghost" onClick={() => doExport(true)}>Export all attempts</button> : null}</div>
        <textarea id="summaryBox" ref={summaryRef} readOnly hidden value={buildSummary()} />
        {COACH.notes.length ? <p className="small">Published coach notes: <span className="mono">{COACH.notes.length}</span> · Not yet read by the student: <span className="mono">{unreadNotes().length}</span></p> : null}</section>
      <section className="card stack"><h3>Recent attempts (with answers and feedback)</h3>
        {S.attempts.length ? S.attempts.slice(0, 25).map((a) => (
          <details key={a.id} className="att"><summary><span className={`chip ${a.subj}`}>{SK[a.skillId]?.name || a.skillId}</span><span>{a.title}</span><span className="spacer"></span><span className={`chip ${a.score >= 85 ? "ok" : a.score >= 50 ? "warn" : "bad"} mono`}>{a.score}</span><span className="small muted mono">{a.day}</span></summary>
            <div className="body"><div className="small muted">Level {a.diff} · hints {a.hints} · tries {a.tries}{a.boss ? " · Boss" : ""}{a.review ? " · review" : ""}{a.self ? " · self-graded" : ""}{a.parentScore != null ? " · parent-checked" : ""}</div>
              <Prompt src={a.prompt} />{a.final ? <div><strong>Final answer:</strong> {a.final}</div> : null}<div className="box">{a.work || "(no written work)"}</div>
              {a.missed && a.missed.length ? <div><strong>Self-check missed:</strong> {a.missed.join(" · ")}</div> : null}{a.correct === false ? <div><strong>Final answer was wrong.</strong></div> : null}
              {COACH.byAttempt[a.id] ? <div className="hint" dangerouslySetInnerHTML={{ __html: "<b>Coach:</b> " + inline(COACH.byAttempt[a.id]!.text) }} /> : null}
              <div className="row"><span className="small muted">Your review:</span>
                <button className="btn small" onClick={() => override(a.id, 100)}>Full</button>
                <button className="btn small" onClick={() => override(a.id, 60)}>Partial</button>
                <button className="btn small" onClick={() => override(a.id, 20)}>Wrong</button>
                {a.parentScore != null ? <span className="chip ok">Reviewed: {a.parentScore}</span> : null}{a.coachScore != null ? <span className="chip">Coach score: {a.coachScore}</span> : null}</div></div></details>
        )) : <p className="muted">No attempts recorded yet.</p>}</section>
      <section className="card stack"><h3>Settings</h3>
        <form key={formKey} className="stack" onSubmit={submitSettings}>
          <div className="grid g2">
            <div className="field"><label htmlFor="setName">Name</label><input id="setName" name="setName" type="text" defaultValue={p.name} maxLength={30} /></div>
            <div className="field"><label htmlFor="setInt">Interests (comma-separated)</label><input id="setInt" name="setInt" type="text" defaultValue={p.interests.join(", ")} /></div>
          </div>
          <div className="grid g4">{BLOCK_ORDER.map((b) => <div key={b} className="field"><label htmlFor={"setB_" + b}>{SUBJ_LABEL[b]} (minutes)</label><input id={"setB_" + b} name={"setB_" + b} type="number" min={5} max={90} defaultValue={st.blocks[b]} /></div>)}</div>
          <div className="grid g3">{SUBJECTS.map((s) => <div key={s} className="field"><label htmlFor={"setL_" + s}>Reset {SUBJ_LABEL[s]} level</label><select id={"setL_" + s} name={"setL_" + s} defaultValue=""><option value="">No change</option>{[1, 2, 3, 4, 5].map((i) => <option key={i} value={i}>{i} · {LEVEL_NAME[i]}</option>)}</select></div>)}</div>
          <p className="small muted">Sign-in passwords are set as secrets on the server, not here.</p>
          <div className="row"><button className="btn primary" type="submit">Save settings</button></div>
        </form></section>
    </main>
  );
}
