/** Numbered move list; `cur` is the index of the move shown on the board (-1 = start). */
export function MoveList({ sans, startFen, cur, onPick }: { sans: string[]; startFen: string; cur: number; onPick?: (i: number) => void }) {
  if (!sans.length) return null;
  const black = startFen.split(" ")[1] === "b", startNo = Number(startFen.split(" ")[5] || 1);
  return (
    <div className="movelist" aria-label="Moves">{sans.map((s, k) => {
      const ply = k + (black ? 1 : 0), no = startNo + Math.floor(ply / 2);
      const label = (ply % 2 === 0 ? no + ". " : k === 0 ? no + "… " : "") + s;
      return onPick ? <button key={k} type="button" className={`linkish ${k === cur ? "cur" : ""}`} onClick={() => onPick(k)}>{label}</button>
        : <span key={k} className={k === cur ? "cur" : ""}>{label}</span>;
    })}</div>
  );
}

export function NavButtons({ view, len, setView }: { view: number; len: number; setView: (n: number) => void }) {
  return (
    <>
      <button className="btn" onClick={() => setView(0)} disabled={!view} title="Go to start">⏮<span className="sr-only">Start</span></button>
      <button className="btn" onClick={() => setView(Math.max(0, view - 1))} disabled={!view} title="Back one move">◀<span className="sr-only">Back</span></button>
      <button className="btn" onClick={() => setView(Math.min(len, view + 1))} disabled={view >= len} title="Forward one move">▶<span className="sr-only">Forward</span></button>
      <button className="btn" onClick={() => setView(len)} disabled={view >= len} title="Go to latest">⏭<span className="sr-only">Latest</span></button>
    </>
  );
}
