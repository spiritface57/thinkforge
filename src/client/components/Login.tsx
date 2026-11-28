import { useState } from "react";
import { login } from "../actions";
import { Logo } from "../icons";
import { S } from "../store";
import type { Role } from "../types";

export function Login() {
  const [role, setRole] = useState<Role>(S.loginRole || "kid");
  const [pw, setPw] = useState("");
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!(await login(role, pw))) setPw("");
  };
  return (
    <main className="center"><div className="card stack" style={{ width: "100%", maxWidth: 440, justifySelf: "center", gap: 16 }}>
      <div className="brand" style={{ fontSize: "1.4rem" }}><Logo /><span>Thinkforge</span></div>
      <h1>Sign in to the lab</h1>
      <form className="stack" style={{ gap: 14 }} onSubmit={submit}>
        <div className="row" role="radiogroup" aria-label="Who is signing in">
          <label className="interest"><input type="radio" name="role" id="roleKid" value="kid" checked={role === "kid"} onChange={() => setRole("kid")} /><span>Student</span></label>
          <label className="interest"><input type="radio" name="role" id="roleParent" value="parent" checked={role === "parent"} onChange={() => setRole("parent")} /><span>Parent</span></label>
        </div>
        <div className="field"><label htmlFor="loginPw">Password</label><input id="loginPw" type="password" autoComplete="current-password" required value={pw} onChange={(e) => setPw(e.target.value)} /></div>
        {S.loginErr ? <p className="small" style={{ color: "var(--bad)" }}>{S.loginErr}</p> : null}
        <button className="btn primary" type="submit">Sign in</button>
      </form>
    </div></main>
  );
}
