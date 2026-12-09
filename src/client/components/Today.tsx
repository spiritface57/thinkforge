import { nav } from "../actions";
import { unreadNotes } from "../coach";
import { BADGES, BLOCK_ORDER, SKILLS, SUBJ } from "../content";
import { Check, Star } from "../icons";
import { blockDone, dueMistakes, missionMin, openProblems, openSession, startBlock, todaySec } from "../logic";
import { S, prof, today } from "../store";
import { clamp } from "../util";
import { cvar } from "./Html";
import { StudentRewards } from "./Rewards";
import { unreadFamilyNotes } from "../family";
import { DuelCard } from "./Duel";
import { StudentLeague } from "./League";
import { FamilyScoreboard } from "./Scoreboard";
import { avatarOf } from "../progress";
import { Avatar } from "./AvatarArt";
import { MapNews } from "./WorldMap";

function Ring({ frac, label, sub }: { frac: number; label: string; sub: string }) {
  const r = 46, c = 2 * Math.PI * r, off = c * (1 - clamp(frac, 0, 1));
  return (
    <svg className="ring" viewBox="0 0 108 108" role="img" aria-label={`${label} ${sub}`}>
      <circle cx="54" cy="54" r={r} fill="none" stroke="var(--card-2)" strokeWidth="10" />
      <circle cx="54" cy="54" r={r} fill="none" stroke="var(--accent)" strokeWidth="10" strokeLinecap="round" strokeDasharray={c.toFixed(1)} strokeDashoffset={off.toFixed(1)} transform="rotate(-90 54 54)" />
      <text x="54" y="56" textAnchor="middle" fontSize="22">{label}</text>
      <text x="54" y="74" textAnchor="middle" fontSize="10" style={{ fill: "var(--ink-2)" }}>{sub}</text>
    </svg>
  );
}

export function Today() {
  const p = prof(), d = today(), total = missionMin() * 60, done = todaySec();
  const due = dueMistakes().length;
  const hour = new Date().getHours(); const greet = hour < 12 ? "Good morning" : hour < 18 ? "Good afternoon" : "Good evening";
  const next = BLOCK_ORDER.find((b) => !blockDone(b));
  const unread = unreadNotes().length, homeNotes = unreadFamilyNotes().length;
  return (
    <main>
      {S.notice ? <div className="notice">{S.notice}</div> : null}
      {openProblems().map((ss) => (
        <div key={ss.key} className="notice row"><span>Unfinished {ss.practice ? "practice" : SUBJ[ss.block].name} problem: <strong>{ss.problem!.title}</strong></span><span className="spacer"></span><button className="btn primary" onClick={() => openSession(ss.key)}>Continue</button></div>
      ))}
      <MapNews onOpen={() => nav("skills")} />
      {unread ? (
        <div className="notice row"><span>You have {unread} new coach note{unread > 1 ? "s" : ""}.</span><span className="spacer"></span><button className="btn primary" onClick={() => nav("notes")}>Read them</button></div>
      ) : null}
      {homeNotes ? (
        <div className="notice row"><span>You have {homeNotes} new message{homeNotes > 1 ? "s" : ""} from home.</span><span className="spacer"></span><button className="btn primary" onClick={() => nav("notes")}>Read</button></div>
      ) : null}
      <section className="card mission-head">
        <Ring frac={done / total} label={Math.floor(done / 60) + "m"} sub={"of " + Math.round(total / 60) + " min"} />
        <div className="stack" style={{ flex: 1, minWidth: 220 }}>
          <span className="label">Today's mission · {new Date().toLocaleDateString("en-CA", { weekday: "long", month: "long", day: "numeric" })}</span>
          <div className="row greet" style={{ gap: 12, flexWrap: "nowrap" }}>
            {S.role === "kid"
              ? <button className="av-btn" onClick={() => nav("avatar")} title="Customize avatar"><Avatar a={avatarOf(p)} size={56} /><span className="sr-only">Customize your avatar</span></button>
              : <Avatar a={avatarOf(p)} size={56} />}
            <h1>{greet}, {p.name}.</h1>
          </div>
          <p className="muted">{done >= total ? "Mission complete. Anything more today is bonus XP." : next ? <>Next up: <strong>{SUBJ[next].name}</strong>. Take the 5-minute break between blocks, your brain needs it.</> : ""}</p>
        </div>
        {next ? <button className="btn primary" onClick={() => startBlock(next)}>Start {SUBJ[next].short}</button> : null}
      </section>
      <section className="blocks">{BLOCK_ORDER.map((b) => {
        const mins = p.settings.blocks[b], sec = d.sec[b] || 0, f = Math.min(1, sec / (mins * 60)), isDone = f >= 1;
        const sub = b === "review" ? (due ? `${due} mistake${due > 1 ? "s" : ""} to fix · Boss Puzzle` : "Boss Puzzle + weakest skill") : SKILLS.filter((s) => s.s === b).length + " skills";
        return (
          <button key={b} className={`block ${isDone ? "done" : ""}`} style={cvar(SUBJ[b].c)} onClick={() => startBlock(b)}>
            {isDone ? <span className="tick"><Check /></span> : null}
            <span className="label">{mins} min</span><h3>{SUBJ[b].name}</h3><span className="small muted">{sub}</span>
            <span className="bar"><i style={{ width: Math.round(f * 100) + "%" }}></i></span>
            <span className="small mono">{Math.floor(sec / 60)} / {mins} min</span>
          </button>
        );
      })}</section>
      <StudentRewards />
      <section className="grid g2 fam-grid">
        <DuelCard />
        <FamilyScoreboard />
      </section>
      <StudentLeague />
      <section className="grid g2">
        <div className="card stack"><span className="label">Today so far</span>
          <div className="row" style={{ gap: 28 }}>
            <div><div className="statn mono">{d.solved}</div><span className="small muted">problems solved</span></div>
            <div><div className="statn mono">{d.xp}</div><span className="small muted">XP earned</span></div>
            <div><div className="statn mono">{p.streak}</div><span className="small muted">day streak</span></div>
          </div></div>
        <div className="card stack"><span className="label">Badges</span><div className="badges">{Object.entries(BADGES).map(([k, b]) => (
          <span key={k} className={`bdg ${p.badges[k] ? "" : "locked"}`} title={b.d}><Star />{b.n}</span>
        ))}</div></div>
      </section>
    </main>
  );
}
