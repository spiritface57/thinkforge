import { useEffect } from "react";
import { championLine, champions, scoreboard, type ScoreRow } from "../../shared/scoreboard";
import { byNumber, byText, stableSort, thenBy, type Cmp, type Dir } from "../listutil";
import { WEEK, loadWeek, thisWeek, todayDuel } from "../duel";
import { FAM, myId } from "../family";
import { avatarOf } from "../progress";
import { S } from "../store";
import { Avatar, Initial } from "./AvatarArt";
import { SortHeader, useTableSort, type SortCol } from "./ListTools";

const plural = (n: number, one: string, many = one + "s") => `${n} ${n === 1 ? one : many}`;

/** This week's family scoreboard (Monday to Sunday). Today page and parent dashboard. */
const SCORE_COLS: SortCol[] = [
  { id: "name", label: "Name" }, { id: "points", label: "Points", first: "desc" }, { id: "duelWins", label: "Duel wins", short: "Duels", first: "desc" },
  { id: "gamesWon", label: "Games won", short: "Games", first: "desc" }, { id: "puzzles", label: "Puzzles", first: "desc" },
  { id: "problems", label: "Problems", first: "desc" }, { id: "xp", label: "XP", first: "desc" },
];
const num = (k: "points" | "duelWins" | "gamesWon" | "puzzles" | "problems" | "xp") => (d: Dir): Cmp<ScoreRow> => byNumber((r) => r[k], d);
const SCORE_SORT: Record<string, (d: Dir) => Cmp<ScoreRow>> = {
  name: (d) => byText((r) => r.display, d), points: num("points"), duelWins: num("duelWins"), gamesWon: num("gamesWon"), puzzles: num("puzzles"), problems: num("problems"), xp: num("xp"),
};

export function FamilyScoreboard() {
  useEffect(() => { void loadWeek(true); }, []);
  // Points, high to low, is the usual ranking (ties keep the champion order).
  const sort = useTableSort("points", "desc");
  const wk = WEEK.data;
  if (!wk) return null;
  const rows = scoreboard(wk.members, FAM.duels.map((d) => d.data), FAM.games.map((g) => g.data), thisWeek());
  const rank = new Map(rows.map((r, i) => [r.id, i]));
  const shown = stableSort(rows, thenBy(SCORE_SORT[sort.col]!(sort.dir), byNumber((r) => rank.get(r.id))));
  const champ = new Set(champions(rows).map((r) => r.id)), me = myId();
  // Only one profile is loaded: the student's own (or, for a parent, the child being viewed). Everyone else keeps an initial.
  const withAvatar = S.role === "kid" ? me : S.as;
  const hiddenToday = Object.values(todayDuel()?.data.results || {}).some((e) => e.hidden);
  return (
    <section className="card stack">
      <div className="row"><span className="label">Family scoreboard · this week</span></div>
      <h3>{championLine(rows, me)}</h3>
      <div className="score-table" role="table" aria-label="Family scoreboard">
        {rows.length > 1 ? <SortHeader cols={SCORE_COLS} sort={sort} /> : null}
        {shown.map((r) => (
          <div key={r.id} role="row" className={`score-row ${r.id === me ? "me" : ""}`}>
            <div className="row" style={{ gap: 8 }}>
              <span role="cell" className="row" style={{ gap: 8 }}>
                {r.id === withAvatar && S.profile ? <Avatar a={avatarOf(S.profile)} size={26} /> : <Initial name={r.display} size={26} />}
                <strong>{r.id === me ? "You" : r.display}</strong>{champ.has(r.id) ? <span aria-label="champion">🏆</span> : null}
              </span>
              <span className="spacer" /><span role="cell" className="chip mono">{plural(r.points, "pt")}</span>
            </div>
            <span className="small muted score-cells">
              <span role="cell">{plural(r.duelWins, "duel win")}</span>
              <span role="cell">{plural(r.gamesWon, "game won", "games won")}</span>
              {/* Parents have no practice of their own: empty cells keep the columns lined up for screen readers. */}
              <span role="cell">{r.role === "student" ? plural(r.puzzles || 0, "puzzle") : ""}</span>
              <span role="cell">{r.role === "student" ? plural(r.problems || 0, "problem") : ""}</span>
              <span role="cell">{r.role === "student" ? `${r.xp || 0} XP` : ""}</span>
            </span>
          </div>
        ))}
      </div>
      <p className="small muted">3 points for each duel or chess game won, 1 for each puzzle or problem solved.{hiddenToday ? " Today's duel counts once you've played it." : ""}</p>
    </section>
  );
}
