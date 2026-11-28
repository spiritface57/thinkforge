import { LEVEL_NAME, SKILLS, SUBJ } from "../content";
import { prof } from "../store";
import { cvar } from "./Html";

export function Skills() {
  const p = prof();
  return (
    <main>
      <div className="stack"><h1>Your skill map</h1><p className="muted">Levels go from 1 (Grade 6 core) to 5 (Olympiad). Solving without hints on the first try moves you up fastest.</p></div>
      <div className="grid">{(["math", "science", "english"] as const).map((sub) => (
        <section key={sub} className="card"><h2 style={{ color: SUBJ[sub].c, marginBottom: 8 }}>{SUBJ[sub].name}</h2>
          {SKILLS.filter((s) => s.s === sub).map((s) => {
            const k = p.skills[s.id]!; const acc = k.n ? Math.round(k.good / k.n * 100) + "%" : "—";
            return (
              <div key={s.id} className="skill-row" style={cvar(SUBJ[sub].c)}>
                <div style={{ minWidth: 0 }}><strong>{s.name}</strong>{s.stretch ? <> <span className="chip">stretch</span></> : null}<div className="small muted">{LEVEL_NAME[Math.round(k.level)]} · {k.n} done · {acc} solved</div></div>
                <span className="meter" title={`Level ${k.level.toFixed(1)} of 5`}><i style={{ width: (k.level - 1) / 4 * 100 + "%" }}></i></span>
                <span className="mono small">{k.level.toFixed(1)}/5</span>
              </div>
            );
          })}
        </section>
      ))}</div>
    </main>
  );
}
