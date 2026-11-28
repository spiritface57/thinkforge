import { logout, nav } from "../actions";
import { unreadNotes } from "../coach";
import { Flame, Logo } from "../icons";
import { missionMin, rank, todaySec } from "../logic";
import { S, hud, prof } from "../store";
import type { View } from "../types";

function HudMin() {
  hud.use();
  return <span className="hud-item mono small" id="hudMin" title="Minutes today">{Math.floor(todaySec() / 60)}/{missionMin()} min</span>;
}

export function Header() {
  const p = prof();
  const r = rank(); const pct = Math.round((p.xp - r.cur) / (r.next - r.cur) * 100);
  const nm = Object.keys(S.mistakes).length; const v = S.view === "session" || S.view === "break" || S.view === "done" ? "today" : S.view;
  const unread = unreadNotes().length;
  const tab = (id: View, label: string, extra?: React.ReactNode) => (
    <button data-v={id} aria-current={v === id ? "page" : undefined} onClick={() => nav(id)}>{label}{extra}</button>
  );
  return (
    <header className="top"><div className="top-in">
      <div className="brand"><Logo /><span>Thinkforge</span></div>
      <nav className="tabs" aria-label="Sections">
        {tab("today", "Today")}{tab("history", "My problems")}{tab("skills", "Skills")}
        {tab("notes", "Coach notes", unread ? <span className="badge-n">{unread}</span> : null)}
        {tab("mistakes", "Fix-it Notebook", nm ? <span className="badge-n">{nm}</span> : null)}
        {tab("parent", "Parent")}
      </nav>
      <div className="hud">
        <span className="hud-item" title="Day streak" style={{ color: "var(--eng)" }}><Flame /><span className="mono">{p.streak}</span></span>
        <span className="hud-item xpwrap" title={`${r.name}: ${p.xp} XP`}><span className="small">{r.name}</span><span className="xpbar"><i style={{ width: pct + "%" }}></i></span></span>
        <HudMin />
        <button className="btn ghost small" onClick={() => void logout()} style={{ minHeight: 36, padding: "6px 10px" }}>Sign out</button>
      </div>
    </div></header>
  );
}
