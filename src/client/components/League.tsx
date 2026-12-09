import { useEffect, useState } from "react";
import { leagueNudge } from "../../worker/leagues";
import { createLeague, getLeagues, joinLeague, leaveLeague, type League, type Standing } from "../league";
import { byNumber, byText, stableSort, thenBy, type Cmp, type Dir } from "../listutil";
import { SortHeader, useTableSort, type SortCol } from "./ListTools";
import { S, ask, toast } from "../store";
import { avatarOf } from "../progress";
import { Avatar, Initial } from "./AvatarArt";

function useLeagues(): [League[] | null, () => void] {
  const [ls, setLs] = useState<League[] | null>(null);
  const refresh = () => { void getLeagues().then(setLs).catch(() => setLs([])); };
  useEffect(refresh, []);
  return [ls, refresh];
}

const LEAGUE_COLS: SortCol[] = [
  { id: "place", label: "Place", short: "#", className: "lg-place" },
  { id: "name", label: "Name", className: "lg-name" },
  { id: "xp", label: "XP", first: "desc", className: "lg-num" },
  { id: "solved", label: "Solved", first: "desc", className: "lg-num small" },
];
const LEAGUE_SORT: Record<string, (d: Dir) => Cmp<Standing>> = {
  place: (d) => byNumber((r) => r.place, d),
  name: (d) => byText((r) => r.display, d),
  xp: (d) => byNumber((r) => r.xp, d),
  solved: (d) => byNumber((r) => r.solved, d),
};

/** This week's table: place, name, XP and problems. Only display names and the two numbers ever reach the client. Column headers sort it. */
function Table({ l }: { l: League }) {
  const sort = useTableSort("place");
  if (!l.standings.length) return <p className="small muted">No students in this league yet.</p>;
  const rows = stableSort(l.standings, thenBy(LEAGUE_SORT[sort.col]!(sort.dir), byNumber((r) => r.place)));
  return (
    <div className="league-table" role="table" aria-label={`${l.name} standings`}>
      {l.standings.length > 1 ? <SortHeader cols={LEAGUE_COLS} sort={sort} className="lg-row lg-head" /> : null}
      {rows.map((r, i) => (
        <div key={i} role="row" className={`lg-row ${r.me ? "me" : r.mine ? "mine" : ""}`}>
          <span role="cell" className="lg-place mono">{r.place}</span>
          <span role="cell" className="lg-name">{r.me && S.role === "kid" && S.profile ? <Avatar a={avatarOf(S.profile)} size={24} /> : <Initial name={r.display} size={24} />}<span>{r.display}{r.me ? " (you)" : ""}</span></span>
          <span role="cell" className="lg-num mono">{r.xp} XP</span>
          <span role="cell" className="lg-num small muted">{r.solved} solved</span>
        </div>
      ))}
    </div>
  );
}

/** Student Today page: the league table for this week, own row highlighted. */
export function StudentLeague() {
  const [ls] = useLeagues();
  if (!ls) return null;
  return (
    <section className="card stack">
      <span className="label">League · this week</span>
      {ls.length ? ls.map((l) => (
        <div key={l.id} className="stack" style={{ gap: 8 }}>
          <div className="row"><h3>{l.name}</h3><span className="spacer" /><span className="small muted">{l.families} famil{l.families === 1 ? "y" : "ies"}</span></div>
          {leagueNudge(l.standings) ? <p><strong>{leagueNudge(l.standings)}</strong></p> : null}
          <Table l={l} />
        </div>
      )) : (
        <>
          <h3>No league yet</h3>
          <p className="small muted">A Friends league lets you race friends on weekly XP. Ask your parent to start one with another family.</p>
        </>
      )}
      {ls.length ? <p className="small muted">Weekly XP from Monday to Sunday. Everyone starts at zero each Monday.</p> : null}
    </section>
  );
}

/** Parent dashboard: create a league, share its code, join with a code, leave. */
export function ParentLeague() {
  const [ls, refresh] = useLeagues();
  const [name, setName] = useState("");
  const [code, setCode] = useState("");
  const [msg, setMsg] = useState("");
  const [fresh, setFresh] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const create = async () => {
    if (!name.trim()) { setMsg("Give the league a name."); return; }
    setBusy(true); const r = await createLeague(name.trim()); setBusy(false);
    if (typeof r === "string") { setMsg(r); return; }
    setName(""); setMsg(""); setFresh(r.id); refresh(); toast("League created. Share the code!");
  };
  const join = async () => {
    if (!code.trim()) { setMsg("Type the code the other parent gave you."); return; }
    setBusy(true); const r = await joinLeague(code); setBusy(false);
    if (typeof r === "string") { setMsg(r); return; }
    setCode(""); setMsg(""); refresh(); toast(`You joined ${r.name}!`);
  };
  const leave = (l: League) => ask({
    title: `Leave ${l.name}?`, text: "Your children drop out of this league's table. You can join again later with the code.", ok: "Leave league",
    onOk: () => void leaveLeague(l.id).then((e) => { if (e) toast(e); else { toast("You left the league."); refresh(); } }),
  });
  const copy = async (c: string) => { try { await navigator.clipboard.writeText(c); toast("Code copied"); } catch { toast("Copy it by hand: " + c); } };
  const kids = S.family.filter((m) => m.role === "student").length;
  return (
    <section className="card stack">
      <h3>Friends league</h3>
      <p className="small muted">Race another family's children on weekly XP. Other families see only your children's display names, their XP this week and how many problems they solved. Never usernames, scores or mistakes. Parents aren't ranked.</p>
      {ls === null ? <p className="small muted">Loading…</p> : ls.map((l) => (
        <div key={l.id} className={`stack lg-box ${fresh === l.id ? "fresh" : ""}`} style={{ gap: 8 }}>
          <div className="row" style={{ gap: 8 }}><strong>{l.name}</strong><span className="small muted">{l.families} famil{l.families === 1 ? "y" : "ies"}</span><span className="spacer" />
            <button className="btn small ghost" onClick={() => leave(l)}>Leave</button></div>
          {l.code ? <div className="row small" style={{ gap: 8 }}><span>Join code:</span><strong className="mono" style={{ letterSpacing: ".08em" }}>{l.code}</strong><button className="btn small ghost" onClick={() => void copy(l.code!)}>Copy</button></div> : null}
          {fresh === l.id ? <p className="small">Send this code to the other family's parent. They enter it under <em>Join a league</em> on their dashboard.</p> : null}
          <Table l={l} />
        </div>
      ))}
      {ls && !ls.length ? <div className="status info">No league yet. Start one and share the code, or join with a code from another parent.{kids ? "" : " (Add a child first, so someone is in the table.)"}</div> : null}
      <div className="grid g2">
        <div className="field"><label htmlFor="lgName">Start a league</label>
          <div className="row" style={{ gap: 8 }}><input id="lgName" type="text" maxLength={40} placeholder="Maple Street puzzlers" value={name} onChange={(e) => setName(e.target.value)} style={{ flex: 1, minWidth: 0 }} />
            <button className="btn small primary" disabled={busy} onClick={() => void create()}>Create</button></div></div>
        <div className="field"><label htmlFor="lgCode">Join a league</label>
          <div className="row" style={{ gap: 8 }}><input id="lgCode" type="text" maxLength={12} placeholder="ABCD-EFGH" autoCapitalize="characters" autoComplete="off" value={code} onChange={(e) => setCode(e.target.value)} style={{ flex: 1, minWidth: 0 }} className="mono" />
            <button className="btn small" disabled={busy} onClick={() => void join()}>Join</button></div></div>
      </div>
      {msg ? <p className="small" role="alert" style={{ color: "var(--bad)" }}>{msg}</p> : null}
    </section>
  );
}
