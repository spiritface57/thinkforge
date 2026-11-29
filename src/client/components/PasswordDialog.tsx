import { useState } from "react";
import { changePassword } from "../actions";
import { S, render, toast } from "../store";

/** Change your own password (opened from the account menu). */
export function PasswordDialog() {
  const [old, setOld] = useState(""), [pw, setPw] = useState(""), [pw2, setPw2] = useState(""), [err, setErr] = useState("");
  if (!S.pwDialog) return null;
  const close = () => { S.pwDialog = false; render(); };
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (pw.length < 6) { setErr("Passwords need at least 6 characters."); return; }
    if (pw !== pw2) { setErr("The two new passwords don't match."); return; }
    const r = await changePassword(old, pw);
    if (r) { setErr(r); return; }
    toast("Password changed"); close();
  };
  return (
    <div className="overlay" onClick={(e) => { if (e.target === e.currentTarget) close(); }}>
      <form className="card stack" role="dialog" aria-modal="true" aria-labelledby="pwTitle" onSubmit={submit} style={{ textAlign: "left", justifyItems: "stretch", width: "100%" }}>
        <h2 id="pwTitle">Change your password</h2>
        <div className="field"><label htmlFor="pwOld">Current password</label><input id="pwOld" type="password" autoComplete="current-password" required value={old} onChange={(e) => setOld(e.target.value)} /></div>
        <div className="field"><label htmlFor="pwNew">New password</label><input id="pwNew" type="password" autoComplete="new-password" required value={pw} onChange={(e) => setPw(e.target.value)} /></div>
        <div className="field"><label htmlFor="pwNew2">New password again</label><input id="pwNew2" type="password" autoComplete="new-password" required value={pw2} onChange={(e) => setPw2(e.target.value)} /></div>
        {err ? <p className="small" role="alert" style={{ color: "var(--bad)" }}>{err}</p> : null}
        <div className="row"><button className="btn primary" type="submit">Change password</button><button className="btn ghost" type="button" onClick={close}>Cancel</button></div>
      </form>
    </div>
  );
}
