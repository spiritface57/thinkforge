import { useEffect, useRef, useState } from "react";
import { login, register, setupAccounts } from "../actions";
import { Logo } from "../icons";
import { S, render } from "../store";

type Mode = "signin" | "register" | "setup";

function Field({ id, label, type = "text", value, set, hint, auto }: { id: string; label: string; type?: string; value: string; set: (v: string) => void; hint?: string; auto?: string }) {
  return (
    <div className="field"><label htmlFor={id}>{label}</label>
      <input id={id} type={type} required value={value} onChange={(e) => set(e.target.value)} autoComplete={auto} autoCapitalize="none" spellCheck={false} />
      {hint ? <span className="small muted">{hint}</span> : null}</div>
  );
}

export function Login() {
  const [mode, setMode] = useState<Mode>(S.setup?.needed ? "setup" : "signin");
  const [busy, setBusy] = useState(false);
  const touched = useRef(false);
  // The "is setup needed?" answer can arrive after the first draw: switch to setup unless the user already chose a mode.
  useEffect(() => { if (S.setup?.needed && !touched.current && mode === "signin") setMode("setup"); });
  const [f, setF] = useState({ username: "", password: "", password2: "", display: "", code: "", setupPw: "", kDisplay: "", kUser: "", kPass: "", kPass2: "", withKid: true });
  const up = (k: keyof typeof f) => (v: string) => setF({ ...f, [k]: v });
  const go = (m: Mode) => { touched.current = true; S.loginErr = ""; setMode(m); render(); };
  const err = (t: string) => { S.loginErr = t; render(); };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault(); if (busy) return;
    if (mode === "signin") { setBusy(true); if (!(await login(f.username, f.password))) setF({ ...f, password: "" }); setBusy(false); return; }
    if (f.password !== f.password2) return err("The two passwords don't match.");
    if (mode === "register") { setBusy(true); await register({ code: f.code, display: f.display, username: f.username, password: f.password }); setBusy(false); return; }
    if (f.withKid && f.kPass !== f.kPass2) return err("Your child's two passwords don't match.");
    setBusy(true);
    await setupAccounts({ setupPassword: f.setupPw, parent: { display: f.display, username: f.username, password: f.password }, student: f.withKid ? { display: f.kDisplay, username: f.kUser, password: f.kPass } : null });
    setBusy(false);
  };

  const userHint = "3 to 24 characters: letters, numbers, dot, dash or underscore. Not case-sensitive.";
  return (
    <main className="center"><div className="card stack" style={{ width: "100%", maxWidth: mode === "setup" ? 560 : 440, justifySelf: "center", gap: 16 }}>
      <div className="brand" style={{ fontSize: "1.4rem" }}><Logo /><span>Thinkforge</span></div>
      <h1>{mode === "signin" ? "Sign in to the lab" : mode === "register" ? "Join with an invite code" : "Set up your family"}</h1>
      {mode === "setup" ? <p className="muted small">First time with accounts. Create your parent account{S.setup?.legacyData ? " and your child's account. Your child's existing progress moves into their new account" : " and, if you like, your child's account"}. To prove you own this site, enter the current parent password (the PARENT_PASSWORD secret) once.</p> : null}
      {mode === "register" ? <p className="muted small">Your parent gives you a code like <span className="mono">ABCD-2345</span>. Then choose your own username and password: only you need to know it.</p> : null}
      <form className="stack" style={{ gap: 14 }} onSubmit={submit}>
        {mode === "setup" ? <Field id="suPw" label="Current parent password" type="password" value={f.setupPw} set={up("setupPw")} auto="off" /> : null}
        {mode === "register" ? <Field id="rgCode" label="Invite code" value={f.code} set={up("code")} auto="off" /> : null}
        {mode !== "signin" ? <Field id="rgName" label={mode === "setup" ? "Your name (shown in the app)" : "Your first name"} value={f.display} set={up("display")} auto="given-name" /> : null}
        <Field id="lgUser" label={mode === "setup" ? "Your username" : "Username"} value={f.username} set={up("username")} hint={mode !== "signin" ? userHint : undefined} auto="username" />
        <Field id="lgPw" label={mode === "signin" ? "Password" : "Choose a password"} type="password" value={f.password} set={up("password")} hint={mode !== "signin" ? "At least 6 characters." : undefined} auto={mode === "signin" ? "current-password" : "new-password"} />
        {mode !== "signin" ? <Field id="lgPw2" label="Type the password again" type="password" value={f.password2} set={up("password2")} auto="new-password" /> : null}
        {mode === "setup" ? (
          <fieldset className="stack" style={{ border: "1px solid var(--line)", borderRadius: 12, padding: 14, gap: 12 }}>
            <legend className="label" style={{ padding: "0 6px" }}>Your child</legend>
            <label className="row small" style={{ gap: 8 }}><input type="checkbox" checked={f.withKid} disabled={!!S.setup?.legacyData} onChange={(e) => setF({ ...f, withKid: e.target.checked })} />Create my child's account now{S.setup?.legacyData ? " (needed: it receives the existing progress)" : ""}</label>
            {f.withKid ? <>
              <Field id="kName" label="Child's first name" value={f.kDisplay} set={up("kDisplay")} auto="off" />
              <Field id="kUser" label="Child's username" value={f.kUser} set={up("kUser")} hint={userHint} auto="off" />
              <Field id="kPw" label="Child's password" type="password" value={f.kPass} set={up("kPass")} hint="Your child can change it later from their menu." auto="new-password" />
              <Field id="kPw2" label="Child's password again" type="password" value={f.kPass2} set={up("kPass2")} auto="new-password" />
            </> : <p className="small muted">You can invite your child later from the parent dashboard.</p>}
          </fieldset>
        ) : null}
        {S.loginErr ? <p className="small" role="alert" style={{ color: "var(--bad)" }}>{S.loginErr}</p> : null}
        <button className="btn primary" type="submit" disabled={busy}>{busy ? "One moment…" : mode === "signin" ? "Sign in" : mode === "register" ? "Create my account" : "Create accounts"}</button>
      </form>
      {mode === "signin" ? <p className="small muted">New here? <button className="linkbtn" onClick={() => go("register")}>I have an invite code</button>{S.setup?.needed ? <> · <button className="linkbtn" onClick={() => go("setup")}>First-time setup</button></> : null}</p>
        : <p className="small muted"><button className="linkbtn" onClick={() => go("signin")}>Back to sign in</button></p>}
    </div></main>
  );
}
