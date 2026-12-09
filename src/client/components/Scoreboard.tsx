import { useEffect } from "react";
import { championLine, champions, scoreboard } from "../../shared/scoreboard";
import { WEEK, loadWeek, thisWeek, todayDuel } from "../duel";
import { FAM, myId } from "../family";
import { avatarOf } from "../progress";
import { S } from "../store";
import { Avatar, Initial } from "./AvatarArt";

const plural = (n: number, one: string, many = one + "s") => `${n} ${n === 1 ? one : many}`;

/** This week's family scoreboard (Monday to Sunday). Today page and parent dashboard. */
export function FamilyScoreboard() {
  useEffect(() => { void loadWeek(true); }, []);
  const wk = WEEK.data;
  if (!wk) return null;
  const rows = scoreboard(wk.members, FAM.duels.map((d) => d.data), FAM.games.map((g) => g.data), thisWeek());
  const champ = new Set(champions(rows).map((r) => r.id)), me = myId();
  // Only one profile is loaded: the student's own (or, for a parent, the child being viewed). Everyone else keeps an initial.
  const withAvatar = S.role === "kid" ? me : S.as;
  const hiddenToday = Object.values(todayDuel()?.data.results || {}).some((e) => e.hidden);
  return (
    <section className="card stack">
      <div className="row"><span className="label">Family scoreboard · this week</span></div>
      <h3>{championLine(rows, me)}</h3>
      <div className="stack" style={{ gap: 6 }}>{rows.map((r) => (
        <div key={r.id} className={`score-row ${r.id === me ? "me" : ""}`}>
          <div className="row" style={{ gap: 8 }}>
            {r.id === withAvatar && S.profile ? <Avatar a={avatarOf(S.profile)} size={26} /> : <Initial name={r.display} size={26} />}
            <strong>{r.id === me ? "You" : r.display}</strong>{champ.has(r.id) ? <span aria-label="champion">🏆</span> : null}
            <span className="spacer" /><span className="chip mono">{plural(r.points, "pt")}</span>
          </div>
          <span className="small muted">
            {[plural(r.duelWins, "duel win"), plural(r.gamesWon, "game won", "games won"),
              ...(r.role === "student" ? [plural(r.puzzles || 0, "puzzle"), plural(r.problems || 0, "problem"), `${r.xp || 0} XP`] : [])].join(" · ")}
          </span>
        </div>
      ))}</div>
      <p className="small muted">3 points for each duel or chess game won, 1 for each puzzle or problem solved.{hiddenToday ? " Today's duel counts once you've played it." : ""}</p>
    </section>
  );
}
