import { nav } from "../actions";
import { SUBJ } from "../content";
import { endBreak } from "../logic";
import { S, prof, tick, today } from "../store";
import { fmt } from "../util";

export function Break() {
  tick.use();
  const ss = S.brk || { left: 300, block: undefined, tip: "" };
  return (
    <main><div className="card stack break" style={{ gap: 16, maxWidth: 560, justifySelf: "center" }}>
      <span className="label">{SUBJ[ss.block || "math"].name} complete</span><h1>Brain break.</h1>
      <div className="big-timer" id="breakTimer">{fmt(ss.left)}</div>
      <p className="muted">{ss.tip || ""}</p>
      <div className="row" style={{ justifyContent: "center" }}><button className="btn primary" onClick={endBreak}>{ss.left > 0 ? "I'm back early" : "Back to the mission"}</button></div>
    </div></main>
  );
}

export function Done() {
  const p = prof(), d = today();
  return (
    <main><div className="card stack break" style={{ gap: 16, maxWidth: 600, justifySelf: "center" }}>
      <span className="stamp" style={{ color: "var(--ok)", fontSize: "1.4rem" }}>MISSION COMPLETE</span>
      <h1>Two hours of real thinking. Well done, {p.name}.</h1>
      <p className="muted">Today: {d.solved} problems solved, {d.xp} XP, streak {p.streak} day{p.streak === 1 ? "" : "s"}. Come back tomorrow: your Fix-it twins will be waiting.</p>
      <div className="row" style={{ justifyContent: "center" }}><button className="btn primary" onClick={() => nav("today")}>See today's mission</button><button className="btn" onClick={() => nav("skills")}>See my skills</button></div>
    </div></main>
  );
}
