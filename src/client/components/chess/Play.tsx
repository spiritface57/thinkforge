import { Chess } from "chess.js";
import { useEffect, useRef, useState } from "react";
import { LEVELS, engine, pawns } from "../../engine";
import { Bulb, IcBack, IcFlip, IcUndo } from "../../icons";
import { saveProfileSoon } from "../../store";
import type { ChessGame } from "../../types";
import { ChessBoard } from "../ChessBoard";
import { MoveList, NavButtons } from "./MoveList";
import { byDate, byNumber, stableSort, thenBy, type Cmp } from "../../listutil";
import { ListTools, NoMatch, ShowMore, useListState, withAll } from "../ListTools";
import { arrow, chessProg, go, playLine, sanOf, sideName, uci } from "./util";

const START = new Chess().fen();
type Phase = "setup" | "game" | "review";
interface Mark { ply: number; san: string; best: string; bestSan: string; loss: number; cls: "blunder" | "mistake" | "inacc" }

function resultText(g: Chess, me: "w" | "b", resigned: boolean): { r: ChessGame["result"]; text: string } {
  if (resigned) return { r: "loss", text: "You resigned." };
  if (g.isCheckmate()) return g.turn() === me ? { r: "loss", text: "Checkmate. The computer won this one." } : { r: "win", text: "Checkmate! You won!" };
  if (g.isStalemate()) return { r: "draw", text: "Stalemate: a draw." };
  if (g.isThreefoldRepetition()) return { r: "draw", text: "Draw by repetition." };
  if (g.isInsufficientMaterial()) return { r: "draw", text: "Draw: not enough pieces left to mate." };
  return { r: "draw", text: "Draw (50-move rule)." };
}

const GAME_SORTS: [string, string, Cmp<ChessGame>][] = [
  ["new", "Newest first", byDate((g) => g.ts)],
  ["old", "Oldest first", byDate((g) => g.ts, "asc")],
  ["acc", "Best accuracy", thenBy(byNumber((g) => g.accuracy, "desc"), byDate((g) => g.ts))],
];

/** Setup screen: the last games against the computer (up to 20 are kept). */
function RecentGames({ games }: { games: ChessGame[] }) {
  const L = useListState("chess-recent", { q: "", sort: "new", result: "all", level: "all" }, {
    page: 8, off: games.length < 2,
    filters: [
      { id: "result", label: "Result", options: withAll("All results", [["win", "Wins"], ["loss", "Losses"], ["draw", "Draws"]]) },
      { id: "level", label: "Level", options: withAll("All levels", LEVELS.filter((l) => games.some((g) => g.level === l.n)).map((l) => [String(l.n), `Level ${l.n}`] as const)) },
    ],
    sort: GAME_SORTS.map(([v, l]) => [v, l] as const),
  });
  const { s } = L;
  const list = stableSort(games.filter((g) => (s.result === "all" || g.result === s.result) && (s.level === "all" || String(g.level) === s.level)),
    (GAME_SORTS.find(([v]) => v === s.sort) || GAME_SORTS[0]!)[2]);
  return (
    <section className="card stack"><h3>Recent games</h3>
      {games.length > 1 ? <ListTools state={L} label="Recent games" shown={list.length} total={games.length} /> : null}
      {!list.length ? <NoMatch state={L} card={false} /> : null}
      {list.slice(0, L.limit).map((g) => (
        <div key={g.ts} className="row small"><span className={`chip ${g.result === "win" ? "ok" : g.result === "loss" ? "bad" : ""}`}>{g.result}</span>
          <span>Level {g.level} · you played {sideName(g.color)} · {g.moves} moves</span>{g.accuracy != null ? <span className="muted">accuracy {g.accuracy}%</span> : null}
          <span className="spacer" /><span className="muted">{new Date(g.ts).toLocaleDateString("en-CA", { month: "short", day: "numeric" })}</span></div>
      ))}
      <ShowMore state={L} shown={list.length} />
    </section>
  );
}

export function PlayView() {
  const pr = chessProg();
  const [phase, setPhase] = useState<Phase>("setup");
  const [level, setLevel] = useState<number>(pr.games?.[0]?.level ?? 3);
  const [pick, setPick] = useState<"w" | "b" | "r">("w");
  const [me, setMe] = useState<"w" | "b">("w");
  const [line, setLine] = useState<string[]>([]);
  const [view, setView] = useState(0);
  const [thinking, setThinking] = useState(false);
  const [hintAt, setHintAt] = useState<{ fen: string; move: string } | null>(null);
  const [over, setOver] = useState<{ r: ChessGame["result"]; text: string } | null>(null);
  const [takebacks, setTakebacks] = useState(0);
  const [flip, setFlip] = useState(false);
  const token = useRef(0);
  useEffect(() => () => { token.current++; engine.clear(); }, []);

  const cur = playLine(START, line);
  const hint = hintAt && hintAt.fen === cur.g.fen() ? hintAt.move : null;
  const setHint = (_: null) => setHintAt(null);
  const shown = playLine(START, line.slice(0, view));
  const atEnd = view === line.length;

  // Computer's turn.
  useEffect(() => {
    if (phase !== "game" || over) return;
    const g = cur.g;
    if (g.isGameOver()) { endGame(false); return; }
    if (g.turn() === me) return;
    const t = ++token.current; setThinking(true);
    const fen = g.fen();
    void engine.play(fen, level).then((m) => {
      if (t !== token.current || !m) return;
      setThinking(false);
      const nl = [...line, m]; setLine(nl); setView(nl.length);
    }).catch(() => { if (t === token.current) setThinking(false); });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase, line, me, over]);

  function endGame(resigned: boolean) {
    const res = resultText(cur.g, me, resigned); setOver(res); setThinking(false); token.current++;
    const games = (pr.games ||= []);
    games.unshift({ ts: Date.now(), level, color: me, result: res.r, moves: Math.ceil(line.length / 2), pgn: cur.g.pgn().slice(0, 4000) });
    pr.games = games.slice(0, 20); saveProfileSoon();
  }

  const start = () => {
    const c = pick === "r" ? (Math.random() < 0.5 ? "w" : "b") : pick;
    token.current++; setMe(c); setLine([]); setView(0); setOver(null); setHint(null); setTakebacks(0); setFlip(false); setPhase("game");
  };
  const onMove = (from: string, to: string, promotion?: string) => {
    if (phase !== "game" || over || !atEnd || cur.g.turn() !== me) return;
    const g = new Chess(cur.g.fen());
    let mv; try { mv = g.move({ from, to, promotion: promotion || "q" }); } catch { return; }
    setHint(null); const nl = [...line, uci(mv)]; setLine(nl); setView(nl.length);
  };
  const takeback = () => {
    if (over || !line.length) return; token.current++; engine.clear(); setThinking(false);
    const n = cur.g.turn() === me ? 2 : 1; const nl = line.slice(0, Math.max(0, line.length - n)); setLine(nl); setView(nl.length); setHint(null); setTakebacks(takebacks + 1);
  };
  const getHint = async () => {
    if (over || cur.g.turn() !== me) return;
    const fen = cur.g.fen(); const a = await engine.analyse(fen, { depth: 14 }); setHintAt({ fen, move: a.best });
  };

  if (phase === "setup") {
    const recent = pr.games || [];
    return (
      <main>
        <div className="crumbs"><button className="btn ghost small" onClick={() => go({})}><IcBack /> Chess</button></div>
        <section className="card stack" style={{ gap: 16 }}>
          <h1>Play the computer</h1>
          <p className="muted">Pick a strength. Start where you win about half your games, then move up. After each game, the review shows your mistakes and the better move.</p>
          <div className="level-pick" role="group" aria-label="Computer strength">{LEVELS.map((L) => (
            <button key={L.n} aria-pressed={level === L.n} onClick={() => setLevel(L.n)}><strong>Level {L.n}</strong><span className="small">{L.label}</span><span className="small muted mono">{L.elo}</span></button>
          ))}</div>
          <div className="row"><span className="label">You play</span>
            <div className="seg" role="radiogroup" aria-label="Your colour">{([["w", "White"], ["b", "Black"], ["r", "Random"]] as const).map(([k, l]) => (
              <button key={k} role="radio" aria-checked={pick === k} onClick={() => setPick(k)}>{l}</button>
            ))}</div>
          </div>
          <div className="row"><button className="btn primary" onClick={start}>Start game</button></div>
        </section>
        {recent.length ? <RecentGames games={recent} /> : null}
      </main>
    );
  }

  if (phase === "review") return <Review moves={line} me={me} level={level} onBack={() => setPhase("setup")} />;

  const orient = flip ? (me === "w" ? "b" : "w") : me;
  const myTurn = !over && cur.g.turn() === me;
  return (
    <main>
      <div className="crumbs"><button className="btn ghost small" onClick={() => go({})}><IcBack /> Chess</button><span className="chip">Level {level} · {LEVELS[level - 1]!.label}</span><span className="small muted">You play {sideName(me)}</span></div>
      <div className="chess-layout">
        <div className="stack">
          <ChessBoard fen={shown.g.fen()} orientation={orient} interactive={myTurn && atEnd} onMove={onMove}
            lastMove={view ? [line[view - 1]!.slice(0, 2), line[view - 1]!.slice(2, 4)] : null} arrows={atEnd ? arrow(hint) : []} />
          <div className="ctrl">
            <NavButtons view={view} len={line.length} setView={setView} />
            <button className="btn" onClick={takeback} disabled={!!over || !line.length}><IcUndo /> Take back</button>
            <button className="btn" onClick={() => setFlip(!flip)} title="Flip board"><IcFlip /><span className="sr-only">Flip</span></button>
          </div>
        </div>
        <div className="stack">
          <h1 style={{ fontSize: "1.6rem" }}>{over ? "Game over" : myTurn ? "Your move" : "Computer is thinking…"}</h1>
          {over ? <div className={`status ${over.r === "win" ? "ok" : over.r === "loss" ? "bad" : "info"}`} role="status">{over.text}</div>
            : cur.g.inCheck() ? <div className="status bad" role="status">{myTurn ? "You are in check!" : "Check!"}</div> : null}
          {hint && !over ? <div className="hint"><b>Hint:</b> the computer suggests {sanOf(cur.g.fen(), hint)} (green arrow). Ask yourself why before you play it.</div> : null}
          {!atEnd ? <p className="small muted">You're looking at an earlier position. Press ⏭ to return.</p> : null}
          <MoveList sans={cur.sans} startFen={START} cur={view - 1} onPick={(k) => setView(k + 1)} />
          {takebacks ? <p className="small muted">Take-backs used: {takebacks}</p> : null}
          {over ? (
            <div className="row"><button className="btn primary" onClick={() => setPhase("review")}>Review my game</button><button className="btn" onClick={start}>Play again</button><button className="btn ghost" onClick={() => setPhase("setup")}>Change level</button></div>
          ) : (
            <div className="row">
              <button className="btn" onClick={() => void getHint()} disabled={!myTurn || thinking}><Bulb /> Hint</button>
              <button className="btn ghost" onClick={() => endGame(true)}>Resign</button>
            </div>
          )}
        </div>
      </div>
    </main>
  );
}

/** Engine review: finds the student's inaccuracies, mistakes and blunders and the better move. */
function Review({ moves, me, level, onBack }: { moves: string[]; me: "w" | "b"; level: number; onBack: () => void }) {
  const [done, setDone] = useState(0);
  const [evals, setEvals] = useState<number[]>([]); // white-POV score before each ply (index = ply), plus final
  const [bests, setBests] = useState<string[]>([]);
  const [view, setView] = useState(0);
  const alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    (async () => {
      const ev: number[] = [], bs: string[] = [];
      for (let i = 0; i <= moves.length; i++) {
        const g = playLine(START, moves.slice(0, i)).g;
        if (g.isGameOver()) { ev.push(g.isCheckmate() ? (g.turn() === "w" ? -20 : 20) : 0); bs.push(""); }
        else {
          try { const a = await engine.analyse(g.fen(), { depth: 11 }); const sc = pawns(a.lines[0]); ev.push(g.turn() === "w" ? sc : -sc); bs.push(a.best); }
          catch { return; }
        }
        if (!alive.current) return;
        setDone(i + 1);
      }
      setEvals(ev); setBests(bs);
    })();
    return () => { alive.current = false; engine.clear(); };
  }, [moves]);

  const total = moves.length + 1, ready = evals.length === total;
  const sans = playLine(START, moves).sans;
  const marks: Mark[] = [];
  let accSum = 0, accN = 0;
  if (ready) {
    for (let i = 0; i < moves.length; i++) {
      const g = playLine(START, moves.slice(0, i)).g; if (g.turn() !== me) continue;
      const clamp = (x: number) => Math.max(-10, Math.min(10, x));
      const sgn = me === "w" ? 1 : -1;
      const loss = Math.max(0, clamp(sgn * evals[i]!) - clamp(sgn * evals[i + 1]!));
      accSum += Math.max(0, Math.min(100, 100 * Math.exp(-0.45 * loss))); accN++;
      const cls = loss >= 3 ? "blunder" : loss >= 1.5 ? "mistake" : loss >= 0.7 ? "inacc" : null;
      if (cls && bests[i] && bests[i] !== moves[i]) marks.push({ ply: i, san: sans[i]!, best: bests[i]!, bestSan: sanOf(g.fen(), bests[i]!), loss, cls });
    }
  }
  const accuracy = accN ? Math.round(accSum / accN) : 0;
  useEffect(() => {
    if (!ready) return; const pr = chessProg(); const g = pr.games?.[0];
    if (g && g.accuracy == null && g.moves === Math.ceil(moves.length / 2)) { g.accuracy = accuracy; saveProfileSoon(); }
  }, [ready, accuracy, moves.length]);

  const shown = playLine(START, moves.slice(0, view));
  const mk = marks.find((m) => m.ply === view);
  const wEval = ready ? evals[view]! : 0;
  const whitePct = Math.max(4, Math.min(96, 50 + wEval * 8));
  const label = { blunder: "Blunder", mistake: "Mistake", inacc: "Inaccuracy" } as const;
  const count = (c: Mark["cls"]) => marks.filter((m) => m.cls === c).length;

  return (
    <main>
      <div className="crumbs"><button className="btn ghost small" onClick={onBack}><IcBack /> Play</button><span className="chip">Game review · Level {level}</span></div>
      {!ready ? (
        <section className="card stack"><h2>Checking your game…</h2><p className="muted">The engine looks at every position. This takes a moment.</p>
          <div className="progressbar"><i style={{ width: Math.round((done / total) * 100) + "%" }} /></div></section>
      ) : (
        <div className="chess-layout">
          <div className="stack">
            <div className="board-row">
              <div className="evalbar" title={`Evaluation ${wEval > 0 ? "+" : ""}${wEval.toFixed(1)}`} style={{ flexDirection: me === "w" ? "column-reverse" : "column" }}><i style={{ height: whitePct + "%" }} /></div>
              <ChessBoard fen={shown.g.fen()} orientation={me} lastMove={view ? [moves[view - 1]!.slice(0, 2), moves[view - 1]!.slice(2, 4)] : null}
                arrows={mk ? arrow(mk.best) : []} />
            </div>
            <div className="ctrl"><NavButtons view={view} len={moves.length} setView={setView} /></div>
            <p className="small muted">Evaluation: <span className="mono">{wEval > 0 ? "+" : ""}{Math.abs(wEval) >= 19 ? (wEval > 0 ? "mate for White" : "mate for Black") : wEval.toFixed(1)}</span> (plus = White is better).</p>
          </div>
          <div className="stack">
            <h1 style={{ fontSize: "1.6rem" }}>Your accuracy: {accuracy}%</h1>
            <div className="row small"><span className="cls-blunder">{count("blunder")} blunders</span><span className="cls-mistake">{count("mistake")} mistakes</span><span className="cls-inacc">{count("inacc")} inaccuracies</span></div>
            {mk ? <div className="status info"><span className={`cls-${mk.cls}`}>{label[mk.cls]}:</span> you played <strong>{mk.san}</strong>. Better was <strong>{mk.bestSan}</strong> (green arrow), about {mk.loss.toFixed(1)} pawns better.</div> : null}
            {marks.length ? <div className="stack">{marks.map((m) => (
              <button key={m.ply} className="mistake-row" onClick={() => setView(m.ply)}>
                <strong className={`cls-${m.cls}`}>{label[m.cls]}</strong><span className="mono">{Math.floor(m.ply / 2) + 1}{m.ply % 2 ? "…" : "."} {m.san}</span><span className="muted small">better: {m.bestSan}</span>
              </button>
            ))}</div> : <div className="status ok">No real mistakes found. Great game!</div>}
            <p className="small muted">Tap a mistake to jump to the position before it. The green arrow shows the better move. Before you look, cover the board and ask: what was my opponent threatening?</p>
            <MoveList sans={sans} startFen={START} cur={view - 1} onPick={(k) => setView(k + 1)} />
          </div>
        </div>
      )}
    </main>
  );
}
