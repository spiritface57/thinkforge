import { useEffect, useState } from "react";
import { START_FEN, applyMove, colorOf, endText, isMyTurn, opponentOf, toMove, type GameData } from "../../../shared/chessgame";
import { familyName, gameStep, myTurnGames, newGame, refreshGames } from "../../duel";
import { nav } from "../../actions";
import { FAM, deleteItem, myId } from "../../family";
import { IcBack, IcFlip } from "../../icons";
import { S, ask, toast } from "../../store";
import type { FamilyItem } from "../../types";
import { ChessBoard } from "../ChessBoard";
import { MoveList, NavButtons } from "./MoveList";
import { playLine, sideName } from "./util";
import { byDate, stableSort } from "../../listutil";
import { ListTools, NoMatch, useListState, withAll } from "../ListTools";

const ago = (t: number): string => {
  const m = Math.round((Date.now() - t) / 60000);
  return m < 1 ? "just now" : m < 60 ? `${m} min ago` : m < 1440 ? `${Math.round(m / 60)} h ago` : `${Math.round(m / 1440)} d ago`;
};

/** Standalone page (parents reach it from the dashboard, even without a student profile). */
export function GamesPage() {
  return (
    <main>
      <div className="crumbs"><button className="btn ghost small" onClick={() => nav(S.role === "parent" ? "parent" : "learn")}><IcBack /> {S.role === "parent" ? "Dashboard" : "Learn"}</button></div>
      <FamilyGames />
    </main>
  );
}

/** Dashboard card: how many games are waiting for my move. */
export function FamilyChessCard() {
  const n = myTurnGames().length, active = FAM.games.filter((g) => g.data.status === "active" && colorOf(g.data, myId())).length;
  return (
    <section className="card stack">
      <div className="row"><h3>Family chess</h3><span className="spacer" />{n ? <span className="chip warn">Your move in {n}</span> : null}</div>
      <p className="small muted">{active ? `You have ${active} game${active > 1 ? "s" : ""} going.` : "Challenge your child to a slow game of chess: one move whenever you have a minute."}</p>
      <div><button className={`btn ${n ? "primary" : ""}`} onClick={() => nav("games")}>{n ? "Make your move" : "Open family games"}</button></div>
    </section>
  );
}

/** Mine first: my move, then waiting for the other player, then other people's games, then finished ones. */
function sorted(): FamilyItem<GameData>[] {
  const me = myId();
  const rank = (g: GameData) => (isMyTurn(g, me) ? 0 : g.status === "active" && colorOf(g, me) ? 1 : g.status === "active" ? 2 : 3);
  return FAM.games.slice().sort((a, b) => rank(a.data) - rank(b.data) || (b.data.endedAt || b.data.lastMoveAt) - (a.data.endedAt || a.data.lastMoveAt));
}

/** "Family" chess tab: correspondence games between family members. Polls every 20 s while open. */
export function FamilyGames() {
  const [open, setOpen] = useState<string | null>(null);
  const [making, setMaking] = useState(false);
  useEffect(() => {
    void refreshGames();
    const t = setInterval(() => { if (document.visibilityState === "visible") void refreshGames(); }, 20_000);
    return () => clearInterval(t);
  }, []);
  const me = myId(), others = S.family.filter((m) => m.id !== me);
  const L = useListState("family-games", { q: "", sort: "turn", status: "all", opp: "all" }, {
    filters: [
      { id: "status", label: "Status", options: withAll("All games", [["turn", "Your move"], ["waiting", "Waiting"], ["finished", "Finished"]]) },
      { id: "opp", label: "Player", options: withAll("Everyone", others.map((m) => [m.id, m.display] as const)) },
    ],
    sort: [["turn", "Your move first"], ["recent", "Most recent move"], ["oldest", "Oldest move"]],
    off: FAM.games.length < 2,
  });
  const g = open ? FAM.games.find((x) => x.id === open) : undefined;
  if (g) return <GameView key={g.id} g={g} onBack={() => setOpen(null)} />;
  const { s } = L, last = (d: GameData) => d.endedAt || d.lastMoveAt;
  const all = sorted();
  const filtered = all.filter(({ data: d }) => {
    if (s.status === "turn" && !isMyTurn(d, me)) return false;
    if (s.status === "waiting" && (d.status !== "active" || isMyTurn(d, me))) return false;
    if (s.status === "finished" && d.status === "active") return false;
    return s.opp === "all" || d.white === s.opp || d.black === s.opp;
  });
  const list = s.sort === "turn" ? filtered : stableSort(filtered, byDate((g) => last(g.data), s.sort === "oldest" ? "asc" : "desc"));
  return (
    <section className="stack">
      <div className="row"><h2>Family games</h2><span className="spacer" />{!making && others.length ? <button className="btn primary" onClick={() => setMaking(true)}>New game</button> : null}</div>
      <p className="muted">Play chess with your family, one move at a time. Make your move whenever you're ready; the other player answers when they can.</p>
      {making ? <NewGame onDone={(id) => { setMaking(false); if (id) setOpen(id); }} /> : null}
      {!others.length ? <div className="status info">Nobody else is in your family yet. Once a parent or brother or sister has an account, you can play them here.</div> : null}
      {all.length > 1 ? <ListTools state={L} label="Family games" shown={list.length} total={all.length} /> : null}
      {all.length && !list.length ? <NoMatch state={L} /> : null}
      {list.length ? <div className="grid g2">{list.map((x) => <GameCard key={x.id} g={x} onOpen={() => setOpen(x.id)} />)}</div>
        : !all.length && others.length && !making ? <section className="card stack"><h3>No games yet</h3><p className="muted">Challenge someone in your family. You can take as long as you like for each move.</p></section> : null}
    </section>
  );
}

function GameCard({ g, onOpen }: { g: FamilyItem<GameData>; onOpen: () => void }) {
  const me = myId(), d = g.data, mine = colorOf(d, me), turn = isMyTurn(d, me);
  const title = mine ? `You vs ${familyName(opponentOf(d, me))}` : `${familyName(d.white)} vs ${familyName(d.black)}`;
  return (
    // A div, not a button: the mini board is made of buttons, and buttons can't nest. The title button is the keyboard target.
    <div className={`card stack lesson-card game-card ${turn ? "turn" : ""}`} onClick={onOpen}>
      <div className="row">{turn ? <span className="chip warn">Your move</span> : d.status === "active" ? <span className="chip">{mine ? `Waiting for ${familyName(toMove(d))}` : `${familyName(toMove(d))} to move`}</span> : <span className="chip ok">Finished</span>}
        <span className="spacer" /><span className="small muted">{d.moves.length ? `move ${Math.ceil(d.moves.length / 2)}` : "not started"}</span></div>
      <h3><button type="button" className="game-open" onClick={(e) => { e.stopPropagation(); onOpen(); }}>{title}</button></h3>
      <div className="mini-board" aria-hidden="true"><ChessBoard fen={d.fen} orientation={mine || "w"} /></div>
      <span className="small muted">{d.status === "active" ? (mine ? `You play ${sideName(mine)} · last move ${ago(d.lastMoveAt)}` : `Last move ${ago(d.lastMoveAt)}`) : endText(d, familyName, me)}</span>
    </div>
  );
}

function NewGame({ onDone }: { onDone: (id: string | null) => void }) {
  const me = myId(), others = S.family.filter((m) => m.id !== me);
  const [opp, setOpp] = useState(others[0]?.id || "");
  const [colour, setColour] = useState<"w" | "b" | "random">("random");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const go = async () => {
    if (!opp) return; setBusy(true);
    const r = await newGame(opp, colour); setBusy(false);
    if (typeof r === "string") { setErr(r); return; }
    toast(`Game on! ${r.data.white === me ? "You play White, so you go first." : `${familyName(opp)} plays White and goes first.`}`); onDone(r.id);
  };
  return (
    <div className="card stack rw-form">
      <div className="grid g2">
        <div className="field"><label htmlFor="ngOpp">Play against</label>
          <select id="ngOpp" value={opp} onChange={(e) => setOpp(e.target.value)}>{others.map((m) => <option key={m.id} value={m.id}>{m.display}{m.role === "parent" ? " (parent)" : ""}</option>)}</select></div>
        <div className="field"><span className="label" id="ngCol">Your colour</span>
          <div className="row" role="radiogroup" aria-labelledby="ngCol" style={{ gap: 6 }}>{(["w", "b", "random"] as const).map((c) => (
            <button key={c} type="button" role="radio" aria-checked={colour === c} className={`btn small ${colour === c ? "primary" : ""}`} onClick={() => setColour(c)}>{c === "random" ? "Surprise me" : sideName(c)}</button>
          ))}</div></div>
      </div>
      {err ? <p className="small" role="alert" style={{ color: "var(--bad)" }}>{err}</p> : null}
      <div className="row"><button className="btn primary" disabled={busy || !opp} onClick={() => void go()}>Start the game</button><button className="btn ghost" onClick={() => onDone(null)}>Cancel</button></div>
    </div>
  );
}

function GameView({ g, onBack }: { g: FamilyItem<GameData>; onBack: () => void }) {
  const me = myId(), d = g.data, mine = colorOf(d, me), opp = mine ? opponentOf(d, me) : "";
  const [view, setView] = useState(d.moves.length);
  const [flip, setFlip] = useState(false);
  const [busy, setBusy] = useState(false);
  const [pending, setPending] = useState<string | null>(null);
  const [len, setLen] = useState(d.moves.length);
  // Follow new moves (from polling) when looking at the latest position.
  if (len !== d.moves.length) { setLen(d.moves.length); if (view === len) setView(d.moves.length); }
  const moves = pending ? [...d.moves, pending] : d.moves;
  const line = playLine(START_FEN, moves);
  const shown = view >= moves.length ? (pending ? line.g.fen() : d.fen) : playLine(START_FEN, moves.slice(0, view)).g.fen();
  const atEnd = view >= d.moves.length;
  const turn = isMyTurn(d, me) && !pending;
  const last = view > 0 ? moves[view - 1] : null;
  const orient = (mine || "w") === "w" ? (flip ? "b" : "w") : (flip ? "w" : "b");

  const step = async (data: GameData, ok?: string) => {
    setBusy(true); const e = await gameStep(g, data); setBusy(false); setPending(null);
    if (e) toast(e); else if (ok) toast(ok);
  };
  const onMove = (from: string, to: string, promotion?: string) => {
    if (!turn || !atEnd || busy) return;
    const uci = from + to + (promotion || "");
    const out = applyMove(d.fen, uci); // the server checks again
    if (!out) { toast("That move isn't allowed."); return; }
    setPending(uci); setView(d.moves.length + 1);
    void step({ ...d, moves: [...d.moves, uci] }, out.status === "checkmate" ? "Checkmate! You won! 🎉" : out.status === "draw" ? "It's a draw." : `Sent! Now it's ${familyName(opp)}'s move.`);
  };
  const resign = () => ask({ title: "Resign this game?", text: `${familyName(opp)} wins. Good games are worth finishing, but sometimes it's time.`, ok: "Resign", onOk: () => void step({ ...d, status: "resigned" }, "You resigned. Good game!") });
  const del = () => ask({ title: d.moves.length ? "Delete this game?" : "Cancel this challenge?", text: "It disappears for both players.", ok: "Delete", onOk: () => { void deleteItem("game", g.id); onBack(); } });

  const status = d.status !== "active" ? endText(d, familyName, me)
    : pending ? "Sending your move…"
    : turn ? "Your move!" : mine ? `Waiting for ${familyName(opp)}` : `${familyName(toMove(d))} to move`;
  const canDelete = S.role === "parent" || (!!mine && d.moves.length === 0);
  const otherTurns = myTurnGames().filter((x) => x.id !== g.id).length;

  return (
    <section className="stack">
      <div className="crumbs"><button className="btn ghost small" onClick={onBack}><IcBack /> Family games</button>
        <span className="chip">{mine ? `You play ${sideName(mine)}` : "Watching"}</span><span className="small muted">{familyName(d.white)} (White) vs {familyName(d.black)} (Black)</span></div>
      <div className="chess-layout">
        <div className="stack">
          <ChessBoard fen={shown} orientation={orient} interactive={turn && atEnd && !busy && d.status === "active"} onMove={onMove}
            lastMove={last ? [last.slice(0, 2), last.slice(2, 4)] : null} />
          <div className="ctrl" role="group" aria-label="Board controls">
            <NavButtons view={view} len={moves.length} setView={setView} />
            <button className="btn" onClick={() => setFlip(!flip)} title="Flip board"><IcFlip /><span className="sr-only">Flip board</span></button>
          </div>
        </div>
        <div className="stack">
          <div className={`status ${d.status !== "active" ? "ok" : turn ? "turn" : "info"}`} role="status">{status}</div>
          {d.status === "active" && d.offeredDraw && d.offeredDraw !== me ? (
            <div className="status info stack" style={{ gap: 8 }}>
              <span>{familyName(d.offeredDraw)} offers a draw.</span>
              {mine ? <div className="row"><button className="btn small primary" disabled={busy} onClick={() => void step({ ...d, status: "draw" }, "Draw agreed. Good game!")}>Accept draw</button>
                <button className="btn small" disabled={busy} onClick={() => void step({ ...d, offeredDraw: undefined }, "Draw declined. Play on!")}>Decline</button></div> : null}
            </div>
          ) : null}
          {d.status === "active" && d.offeredDraw === me ? <p className="small muted">You offered a draw. Waiting for an answer. <button className="btn small ghost" disabled={busy} onClick={() => void step({ ...d, offeredDraw: undefined }, "Offer taken back.")}>Take it back</button></p> : null}
          {!atEnd ? <p className="small muted">You're looking at an earlier position. Press ⏭ to return.</p> : null}
          <MoveList sans={line.sans} startFen={START_FEN} cur={view - 1} onPick={(k) => setView(k + 1)} />
          {!moves.length ? <p className="small muted">{d.white === me ? "You play White, so you start. Tap a piece, then tap where it goes." : `${familyName(d.white)} plays White and starts.`}</p> : null}
          <div className="row">
            {mine && d.status === "active" ? <>
              {!d.offeredDraw && d.moves.length >= 2 ? <button className="btn" disabled={busy} onClick={() => void step({ ...d, offeredDraw: me }, "Draw offered.")}>Offer a draw</button> : null}
              {d.moves.length ? <button className="btn ghost" disabled={busy} onClick={resign}>Resign</button> : null}
            </> : null}
            {canDelete ? <button className="btn ghost" onClick={del}>{d.moves.length ? "Delete game" : "Cancel challenge"}</button> : null}
          </div>
          {otherTurns ? <p className="small muted">It's your move in {otherTurns} other game{otherTurns > 1 ? "s" : ""} too.</p> : null}
        </div>
      </div>
    </section>
  );
}
