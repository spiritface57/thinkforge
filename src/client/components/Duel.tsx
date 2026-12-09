import { useEffect, useState } from "react";
import { rankDuel } from "../../shared/duel";
import { nav } from "../actions";
import { duelClock, findPuzzle, familyName, myDuelEntry, openTodayDuel, saveDuelResult, todayDuel } from "../duel";
import { myId } from "../family";
import { IcBack } from "../icons";
import { S } from "../store";
import type { DuelData, FamilyItem } from "../types";
import { fmt } from "../util";
import { Loading } from "./Html";
import { PuzzlePlayer, type PuzzleResult } from "./chess/Puzzle";
import { sideName } from "./chess/util";

const MEDAL = ["🥇", "🥈", "🥉"];

/** Everyone's result, best first; members who haven't played yet are listed after. No moves are ever shown. */
export function DuelResults({ d }: { d: FamilyItem<DuelData> }) {
  const ranked = rankDuel(d.data.results), me = myId();
  const waiting = S.family.filter((m) => !d.data.results[m.id]);
  return (
    <div className="stack" style={{ gap: 6 }}>
      {ranked.map((x) => (
        <div key={x.id} className={`duel-row ${x.id === me ? "me" : ""}`}>
          <span className="duel-place" aria-label={`Place ${x.place}`}>{x.entry.solved ? MEDAL[x.place - 1] || x.place : "·"}</span>
          <strong className="duel-name">{familyName(x.id)}</strong>
          <span className="small muted">{x.entry.solved ? "Solved" : "Gave up"} · {x.entry.hints} hint{x.entry.hints === 1 ? "" : "s"} · <span className="mono">{fmt(x.entry.ms / 1000)}</span></span>
        </div>
      ))}
      {waiting.length ? <p className="small muted">Not played yet: {waiting.map((m) => familyName(m.id)).join(", ")}</p> : null}
    </div>
  );
}

/** Today page (student) and parent dashboard: today's puzzle for the whole family. */
export function DuelCard() {
  const d = todayDuel(), mine = myDuelEntry(d);
  const played = d ? Object.keys(d.data.results) : [];
  const winner = d && mine ? rankDuel(d.data.results)[0] : undefined;
  return (
    <section className="card stack duel-card">
      <div className="row"><span className="label">Today's duel</span><span className="spacer" />{played.length ? <span className="small muted">{played.length} of {S.family.length || 1} played</span> : null}</div>
      {d && mine ? (
        <>
          <h3>{winner && winner.entry.solved ? (winner.id === myId() ? "You're in the lead! 🎉" : `${familyName(winner.id)} leads today.`) : "Nobody has cracked it yet."}</h3>
          <DuelResults d={d} />
          <p className="small muted">Fewest hints wins, then the fastest. New puzzle tomorrow.</p>
        </>
      ) : (
        <>
          <h3>One puzzle, the whole family. Who solves it best?</h3>
          <p className="small muted">Everyone gets the same chess puzzle today and has one go. Fewest hints wins, then the fastest. You'll see everyone's results after you play.</p>
          {played.length ? <div className="row" style={{ gap: 6 }}>{played.map((id) => <span key={id} className="chip ok">{familyName(id)} played ✓</span>)}</div> : null}
          <div><button className="btn primary" onClick={() => nav("duel")}>Play today's duel</button></div>
        </>
      )}
    </section>
  );
}

/** Full-page duel (also how a parent plays, without needing a student profile). */
export function DuelView() {
  const [d, setD] = useState<FamilyItem<DuelData> | null>(() => todayDuel() || null);
  const [err, setErr] = useState("");
  const [ready, setReady] = useState(false);
  const [saving, setSaving] = useState(false);
  useEffect(() => { void openTodayDuel().then((r) => { if (typeof r === "string") setErr(r); else { setD(r); duelClock(r.data.date); } setReady(true); }); }, []);
  const back = () => nav(S.role === "parent" ? "parent" : "today");
  const crumbs = <div className="crumbs"><button className="btn ghost small" onClick={back}><IcBack /> {S.role === "parent" ? "Dashboard" : "Today"}</button><span className="chip">Family duel</span></div>;
  if (!ready) return <main>{crumbs}<Loading><p>Setting up today's puzzle…</p></Loading></main>;
  if (err || !d) return <main>{crumbs}<section className="card stack"><h2>The duel couldn't start</h2><p className="muted">{err || "Try again in a moment."}</p></section></main>;
  const live = todayDuel() || d, mine = myDuelEntry(live), pz = findPuzzle(live.data.puzzleId);
  if (mine) {
    return (
      <main>{crumbs}
        <section className="card stack"><h2>{mine.solved ? `Solved in ${fmt(mine.ms / 1000)}!` : "Good try!"}</h2>
          <p className="muted">Here's how the family did today. Results update as others play.</p>
          <DuelResults d={live} /></section>
      </main>
    );
  }
  if (!pz) return <main>{crumbs}<section className="card stack"><h2>Today's puzzle is missing</h2><p className="muted">It may have been removed in an update. A new one comes tomorrow.</p></section></main>;
  const onResult = async (r: PuzzleResult) => {
    setSaving(true); const e = await saveDuelResult(live, r); setSaving(false);
    if (e) setErr(e); else setD(todayDuel() || live);
  };
  const p = pz.p, side = p.fen.split(" ")[1] === "b" ? "b" : "w";
  return (
    <main>{crumbs}
      <PuzzlePlayer key={live.id} duel fen={p.fen} moves={p.moves} goal={p.goal} hints={p.hints} lastMove={pz.kind === "rated" ? pz.p.lastMove : undefined}
        title={`${sideName(side)} to move`} onResult={(r) => void onResult(r)}
        meta={<p className="small muted">One go only. Every hint counts against you, and the clock is running. Good luck!</p>}
        after={() => <p className="small muted">{saving ? "Saving your result…" : err || "Saved."}</p>} />
    </main>
  );
}
