import { finishOnboarding, logout } from "../actions";
import { INTERESTS } from "../content";
import { Logo } from "../icons";

export function Onboard() {
  const submit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const f = e.currentTarget;
    const name = (f.elements.namedItem("obName") as HTMLInputElement).value.trim(); if (!name) return;
    const ints = [...f.querySelectorAll<HTMLInputElement>("input[type=checkbox]:checked")].map((x) => x.value);
    const other = (f.elements.namedItem("obOther") as HTMLInputElement).value.trim();
    if (other) ints.push(...other.split(",").map((s) => s.trim()).filter(Boolean));
    finishOnboarding(name, ints);
  };
  return (
    <main className="center"><div className="card stack" style={{ maxWidth: 640, justifySelf: "center", gap: 18 }}>
      <div className="brand" style={{ fontSize: "1.4rem" }}><Logo /><span>Thinkforge</span></div>
      <h1>Welcome to your thinking lab.</h1>
      <p className="muted">Every day you get a 2-hour mission across Math, Science and English. No multiple choice: you explain your thinking, check it against a model answer, and the problems get harder as you get stronger, all the way up to contest level. New problems arrive every week.</p>
      <form id="onbForm" className="stack" style={{ gap: 16 }} onSubmit={submit}>
        <div className="field"><label htmlFor="obName">What should we call you?</label><input id="obName" name="obName" type="text" maxLength={30} autoComplete="off" required /></div>
        <div className="field"><span className="label" style={{ fontSize: ".85rem" }}>Pick things you like (problems will sometimes use them)</span>
          <div className="row" style={{ gap: 8 }}>{INTERESTS.map((x, i) => (
            <label className="interest" key={x}><input type="checkbox" id={"int" + i} value={x} /><span>{x}</span></label>
          ))}</div></div>
        <div className="field"><label htmlFor="obOther">Anything else you love?</label><input id="obOther" name="obOther" type="text" maxLength={60} placeholder="e.g. chess, Lego, Pokémon" /></div>
        <div className="row"><button className="btn primary" type="submit">Start my first mission</button></div>
      </form>
      <p className="small muted">Parents: after this first step, the Parent tab shows progress, the weekly export and settings.</p>
      <div className="row"><span className="spacer"></span><button className="btn ghost small" onClick={() => void logout()}>Sign out</button></div>
    </div></main>
  );
}
