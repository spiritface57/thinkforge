import { useState } from "react";
import { FAM, deleteItem, memberName, myId, saveItem } from "../family";
import { checkStump, stumpData, stumpStatus, validateStump, type StumpForm } from "../familylogic";
import { ask, toast } from "../store";
import type { FamilyItem, StumpAnswer, StumpData } from "../types";
import { Prompt } from "./Html";

const blank = (): StumpForm => ({ title: "", text: "", type: "number", answer: "", hints: ["", "", ""], explain: "" });

/* ---------------- student: Learn > Stump the parent ---------------- */
export function StumpStudent() {
  const [form, setForm] = useState<StumpForm | null>(null);
  const [editId, setEditId] = useState<string | null>(null);
  const [err, setErr] = useState("");
  const me = myId(), mine = FAM.stumps.filter((s) => s.owner === me);

  const save = async () => {
    if (!form) return;
    const e = validateStump(form); if (e) { setErr(e); return; }
    const old = editId ? mine.find((s) => s.id === editId) : undefined;
    const r = await saveItem("stump", stumpData(form, old?.data.answers || []), editId || undefined);
    if (r) { setErr(r); return; }
    toast(editId ? "Problem updated" : "Sent! Let's see if they can crack it."); setForm(null); setEditId(null); setErr("");
  };
  const edit = (s: FamilyItem<StumpData>) => { setEditId(s.id); setErr(""); setForm({ title: s.data.title, text: s.data.text, type: s.data.type, answer: s.data.answer, hints: [...s.data.hints, "", "", ""].slice(0, 3), explain: s.data.explain }); window.scrollTo(0, 0); };
  const remove = (s: FamilyItem<StumpData>) => ask({ title: "Delete this problem?", text: `"${s.data.title}" will be gone for your parents too.`, ok: "Delete", onOk: () => void deleteItem("stump", s.id) });
  const set = (patch: Partial<StumpForm>) => form && setForm({ ...form, ...patch });

  return (
    <section className="stack">
      <div className="card stack">
        <h2>Stump the parent</h2>
        <p className="muted">Make up a tricky problem and challenge your parents. You get <strong>+15 XP</strong> when they try it, and bragging rights if they can't solve it.</p>
        {!form ? <div><button className="btn primary" onClick={() => { setForm(blank()); setEditId(null); setErr(""); }}>Make a new problem</button></div> : (
          <div className="stack">
            <div className="field"><label htmlFor="stTitle">Title</label><input id="stTitle" type="text" maxLength={80} placeholder="The sneaky staircase" value={form.title} onChange={(e) => set({ title: e.target.value })} /></div>
            <div className="field"><label htmlFor="stText">The problem</label><textarea id="stText" maxLength={2000} value={form.text} onChange={(e) => set({ text: e.target.value })} placeholder="Write it so a grown-up can understand it. You can use **bold** and lists with - at the start of a line." />
              {form.text.trim() ? <details className="sol"><summary>Preview</summary><Prompt src={form.text} /></details> : null}</div>
            <div className="grid g2">
              <div className="field"><label htmlFor="stType">Answer type</label><select id="stType" value={form.type} onChange={(e) => set({ type: e.target.value as StumpForm["type"] })}><option value="number">A number</option><option value="short">A short word or phrase</option></select></div>
              <div className="field"><label htmlFor="stAns">The correct answer</label><input id="stAns" type="text" maxLength={60} value={form.answer} onChange={(e) => set({ answer: e.target.value })} placeholder={form.type === "number" ? "42" : "a triangle"} /></div>
            </div>
            <div className="field"><span className="label">Hints (up to 3, optional)</span>
              {form.hints.map((h, i) => <input key={i} type="text" maxLength={200} aria-label={`Hint ${i + 1}`} placeholder={`Hint ${i + 1}`} value={h} onChange={(e) => set({ hints: form.hints.map((x, j) => (j === i ? e.target.value : x)) })} />)}</div>
            <div className="field"><label htmlFor="stEx">How I solved it</label><textarea id="stEx" maxLength={2000} value={form.explain} onChange={(e) => set({ explain: e.target.value })} placeholder="Your parent sees this after they solve it or give up." /></div>
            {err ? <p className="small" role="alert" style={{ color: "var(--bad)" }}>{err}</p> : null}
            <div className="row"><button className="btn primary" onClick={() => void save()}>{editId ? "Save changes" : "Challenge them!"}</button><button className="btn ghost" onClick={() => { setForm(null); setEditId(null); }}>Cancel</button></div>
          </div>
        )}
      </div>
      {mine.length ? <h3>Your challenges</h3> : null}
      {mine.map((s) => {
        const st = stumpStatus(s.data);
        return (
          <article key={s.id} className="card stack">
            <div className="row"><strong>{s.data.title}</strong><span className="spacer" />
              {st.stumped ? <span className="chip ok">You stumped them! 🏆</span> : st.solved ? <span className="chip">Solved by your parent</span> : st.tried ? <span className="chip warn">They're working on it</span> : <span className="chip">Not tried yet</span>}</div>
            <span className="small muted">{st.tried ? `${st.tries} ${st.tries === 1 ? "try" : "tries"} · ${st.hintsUsed} of ${s.data.hints.length} hints used${st.gaveUp ? " · they gave up" : ""}` : "Waiting for a parent to try it."}</span>
            <div className="row">{!st.tried ? <button className="btn small" onClick={() => edit(s)}>Edit</button> : null}<button className="btn small ghost" onClick={() => remove(s)}>Delete</button></div>
          </article>
        );
      })}
    </section>
  );
}

/* ---------------- parent: dashboard card ---------------- */
const HINT_KEY = "tf-stump-hints";
const hintStore = (): Record<string, number> => { try { return JSON.parse(localStorage.getItem(HINT_KEY) || "{}") as Record<string, number>; } catch { return {}; } };

function StumpSolve({ s, onClose }: { s: FamilyItem<StumpData>; onClose: () => void }) {
  const me = myId(), st = stumpStatus(s.data, me);
  const [hints, setHints] = useState(() => Math.max(hintStore()[s.id] || 0, st.hintsUsed));
  const [val, setVal] = useState("");
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const showHint = () => { const n = Math.min(s.data.hints.length, hints + 1); setHints(n); const h = hintStore(); h[s.id] = n; try { localStorage.setItem(HINT_KEY, JSON.stringify(h)); } catch { /* storage blocked */ } };
  const append = async (a: StumpAnswer) => {
    setBusy(true);
    const e = await saveItem("stump", { ...s.data, answers: [...s.data.answers, a] }, s.id);
    setBusy(false); return e;
  };
  const submit = async () => {
    const v = val.trim(); if (!v) { setMsg({ ok: false, text: "Type an answer first." }); return; }
    const correct = checkStump(s.data, v);
    const e = await append({ by: me, value: v.slice(0, 200), correct, ts: Date.now(), hintsUsed: hints });
    if (e) { setMsg({ ok: false, text: e }); return; }
    setMsg(correct ? { ok: true, text: "Correct! Nicely done." } : { ok: false, text: "Not quite. Try again, or take a hint." });
  };
  const giveUp = () => ask({ title: "Give up?", text: "You'll see the answer and how your child solved it. They'll know they stumped you!", ok: "Show me", onOk: () => void append({ by: me, value: "", correct: false, ts: Date.now(), hintsUsed: hints, gaveUp: true }) });
  return (
    <div className="stack stump-open">
      <Prompt src={s.data.text} />
      {s.data.hints.slice(0, hints).map((h, i) => <div key={i} className="hint small"><b>Hint {i + 1}:</b> {h}</div>)}
      {st.done ? (
        <>
          <div className={`status ${st.solved ? "ok" : "info"}`}>{st.solved ? "You solved it." : "You gave up — your child stumped you!"} Answer: <span className="mono">{s.data.answer}</span></div>
          <span className="label">How {memberName(s.owner) || "your child"} solved it</span><Prompt src={s.data.explain} />
        </>
      ) : (
        <>
          <div className="row">
            <input type="text" inputMode={s.data.type === "number" ? "decimal" : "text"} maxLength={200} aria-label="Your answer" placeholder={s.data.type === "number" ? "Your answer (a number)" : "Your answer"} value={val} onChange={(e) => setVal(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") void submit(); }} style={{ flex: 1, minWidth: 160 }} />
            <button className="btn primary" disabled={busy} onClick={() => void submit()}>Check</button>
          </div>
          {msg ? <div className={`status ${msg.ok ? "ok" : "bad"}`} role="status">{msg.text}</div> : null}
          <div className="row">
            {hints < s.data.hints.length ? <button className="btn small" onClick={showHint}>Show hint {hints + 1} of {s.data.hints.length}</button> : null}
            <button className="btn small ghost" onClick={giveUp}>I give up</button>
          </div>
        </>
      )}
      {st.tried ? <span className="small muted">Your tries: {st.tries} · hints used: {st.hintsUsed}</span> : null}
      <div><button className="btn small ghost" onClick={onClose}>Close</button></div>
    </div>
  );
}

export function ParentStumps() {
  const [open, setOpen] = useState<string | null>(null);
  const [showDone, setShowDone] = useState(false);
  const me = myId();
  if (!FAM.stumps.length) return null;
  const rows = FAM.stumps.map((s) => ({ s, st: stumpStatus(s.data, me) }));
  const openOnes = rows.filter((x) => !x.st.done || x.s.id === open), done = rows.filter((x) => x.st.done && x.s.id !== open);
  const item = ({ s, st }: (typeof rows)[number]) => (
    <div key={s.id} className="stump-row stack">
      <div className="row"><span className="chip">{memberName(s.owner) || "Your child"}</span><strong>{s.data.title}</strong><span className="spacer" />
        {st.solved ? <span className="chip ok">Solved</span> : st.gaveUp ? <span className="chip bad">Stumped</span> : st.tried ? <span className="chip warn">{st.tries} {st.tries === 1 ? "try" : "tries"}</span> : null}
        {open !== s.id ? <button className="btn small" onClick={() => setOpen(s.id)}>{st.done ? "See it" : st.tried ? "Keep going" : "Take the challenge"}</button> : null}</div>
      {open === s.id ? <StumpSolve key={s.id} s={s} onClose={() => setOpen(null)} /> : null}
    </div>
  );
  return (
    <section className="card stack">
      <h3>Your child challenges you!</h3>
      <p className="small muted">They wrote these problems for you. Trying one gives them a little XP boost.</p>
      {openOnes.length ? openOnes.map(item) : <p className="small muted">You've done them all. Nice!</p>}
      {done.length ? <div><button className="btn small ghost" aria-expanded={showDone} onClick={() => setShowDone(!showDone)}>{showDone ? "Hide" : "Show"} finished ({done.length})</button></div> : null}
      {showDone ? done.map(item) : null}
    </section>
  );
}
