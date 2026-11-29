import { useEffect, useState } from "react";
import { createInvite, listInvites, resetStudentPassword, revokeInvite, students, switchStudent, type Invite } from "../actions";
import { S, toast } from "../store";

/** Parent dashboard: children, invite codes and password resets. */
export function Family() {
  const [invites, setInvites] = useState<Invite[] | null>(null);
  const [newCode, setNewCode] = useState<Invite | null>(null);
  const [reset, setReset] = useState<{ id: string; pw: string } | null>(null);
  const [msg, setMsg] = useState("");
  const refresh = () => { void listInvites().then(setInvites).catch(() => setInvites([])); };
  useEffect(refresh, []);
  const kids = students(), parents = S.family.filter((m) => m.role === "parent");

  const make = async (role: "student" | "parent") => {
    const r = await createInvite(role);
    if (typeof r === "string") { setMsg(r); return; }
    setNewCode(r); setMsg(""); refresh();
  };
  const copy = async (code: string) => { try { await navigator.clipboard.writeText(code); toast("Code copied"); } catch { toast("Copy it by hand: " + code); } };
  const doReset = async () => {
    if (!reset) return; if (reset.pw.length < 6) { setMsg("Passwords need at least 6 characters."); return; }
    const e = await resetStudentPassword(reset.id, reset.pw); setMsg(e || ""); if (!e) { toast("Password changed. Tell your child the new one."); setReset(null); }
  };
  const days = (t: number) => Math.max(0, Math.ceil((t - Date.now()) / 864e5));

  return (
    <section className="card stack" style={{ gap: 14 }}>
      <div className="row"><h2>Family</h2><span className="spacer" /><span className="small muted">Signed in as {S.user?.display} ({S.user?.username})</span></div>
      {kids.length ? (
        <div className="stack"><span className="label">Children</span>
          <div className="row">{kids.map((k) => (
            <button key={k.id} className={`btn ${S.as === k.id ? "primary" : ""}`} aria-pressed={S.as === k.id} onClick={() => void switchStudent(k.id)}>{k.display} <span className="small mono" style={{ opacity: 0.75 }}>@{k.username}</span></button>
          ))}</div>
          <p className="small muted">The dashboard below shows the highlighted child. The weekly export is per child, too.</p>
        </div>
      ) : <div className="status info">No child accounts yet. Create an invite code below and give it to your child.</div>}
      {parents.length > 1 ? <p className="small muted">Parents: {parents.map((p) => p.display).join(", ")}</p> : null}

      <div className="stack"><span className="label">Invite someone</span>
        <div className="row">
          <button className="btn" onClick={() => void make("student")}>New code for a child</button>
          <button className="btn ghost" onClick={() => void make("parent")}>New code for another parent</button>
        </div>
        {newCode ? (
          <div className="status ok stack" style={{ gap: 6 }}>
            <span>Code for {newCode.role === "parent" ? "a parent" : "a child"}: <strong className="mono" style={{ fontSize: "1.2rem", letterSpacing: ".08em" }}>{newCode.code}</strong> <button className="btn small ghost" onClick={() => void copy(newCode.code)}>Copy</button></span>
            <span className="small">On the sign-in page, they tap <em>I have an invite code</em>, enter it, and choose their own username and password. It works once and expires in 7 days.</span>
          </div>
        ) : null}
        {invites?.length ? (
          <div className="stack small">{invites.map((i) => (
            <div key={i.code} className="row"><span className="mono">{i.code}</span><span className="chip">{i.role === "parent" ? "parent" : "child"}</span><span className="muted">expires in {days(i.expires)} day{days(i.expires) === 1 ? "" : "s"}</span>
              <button className="btn small ghost" onClick={() => void revokeInvite(i.code).then(refresh)}>Cancel</button></div>
          ))}</div>
        ) : null}
      </div>

      {kids.length ? (
        <div className="stack"><span className="label">Forgot password?</span>
          {reset ? (
            <div className="row">
              <span className="small">New password for {kids.find((k) => k.id === reset.id)?.display}:</span>
              <input type="password" autoComplete="new-password" value={reset.pw} onChange={(e) => setReset({ ...reset, pw: e.target.value })} style={{ maxWidth: 200 }} aria-label="New password" />
              <button className="btn small primary" onClick={() => void doReset()}>Set password</button><button className="btn small ghost" onClick={() => setReset(null)}>Cancel</button>
            </div>
          ) : <div className="row">{kids.map((k) => <button key={k.id} className="btn small ghost" onClick={() => setReset({ id: k.id, pw: "" })}>Reset {k.display}'s password</button>)}</div>}
        </div>
      ) : null}
      {msg ? <p className="small" role="alert" style={{ color: "var(--bad)" }}>{msg}</p> : null}
    </section>
  );
}
