import { useEffect, useState } from "react";
import { students } from "../actions";
import { FAM, deleteItem, myId, saveItem } from "../family";
import { REWARD_GOALS, REWARD_ICONS, goalText, rewardFor, rewardProgress } from "../familylogic";
import { S, ask, prof, toast } from "../store";
import { byDate, byNumber, byText, stableSort, thenBy, type Cmp } from "../listutil";
import type { FamilyItem, RewardData, RewardGoal } from "../types";
import { ListTools, NoMatch, useListState, withAll } from "./ListTools";

type RewardRow = { r: FamilyItem<RewardData>; pr: ReturnType<typeof rewardProgress> | null };
const RANK = { earned: 0, progress: 1, given: 2 } as const;
const newestReward: Cmp<RewardRow> = byDate((x) => x.r.created);
/** Earned (waiting to be given) first, then the nearest goals, then the ones already given. */
const closest: Cmp<RewardRow> = thenBy(byNumber((x) => (x.pr ? RANK[x.pr.state] : null)), byNumber((x) => x.pr?.frac, "desc"), newestReward);
const STATE_OPTS = withAll("Any status", [["progress", "In progress"], ["earned", "Earned"], ["given", "Given"]]);

function Bar({ frac, done }: { frac: number; done?: boolean }) {
  return <span className={`rw-bar ${done ? "done" : ""}`} role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(frac * 100)}><i style={{ width: Math.round(frac * 100) + "%" }} /></span>;
}

/** A short burst of CSS confetti (hidden when the user prefers reduced motion). */
export function Confetti() {
  const colours = ["var(--accent)", "var(--mark)", "var(--ok)", "var(--eng)", "var(--rev)", "var(--bad)"];
  return (
    <div className="confetti" aria-hidden="true">
      {Array.from({ length: 28 }, (_, i) => (
        <i key={i} style={{ left: ((i * 37) % 100) + "%", background: colours[i % colours.length], animationDelay: ((i % 7) * 0.08).toFixed(2) + "s", ["--dx" as string]: ((i % 5) - 2) * 22 + "px", ["--rot" as string]: (i * 47) % 360 + "deg" }} />
      ))}
    </div>
  );
}

/* ---------------- student: Today page ---------------- */
const SEEN_KEY = "tf-rewards-seen";
const readSeen = (): Record<string, number> => { try { return JSON.parse(localStorage.getItem(SEEN_KEY) || "{}") as Record<string, number>; } catch { return {}; } };

export function StudentRewards() {
  const [party, setParty] = useState(false);
  const me = myId(), p = prof();
  const mine = FAM.rewards.filter((r) => rewardFor(r.data, me));
  const rows = mine.map((r) => ({ r, pr: rewardProgress(r.data, me, p) }));
  const L = useListState("rewards", { q: "", sort: "closest", state: "all" }, {
    off: rows.length < 3,
    filters: [{ id: "state", label: "Status", options: STATE_OPTS }],
    sort: [["closest", "Closest to earning"], ["new", "Newest first"]],
  });
  const shown = stableSort(rows.filter((x) => L.s.state === "all" || x.pr.state === L.s.state), L.s.sort === "new" ? newestReward : closest);
  const earnedIds = rows.filter((x) => x.pr.state === "earned").map((x) => x.r.id).join(",");
  useEffect(() => {
    if (!earnedIds) return;
    const seen = readSeen(), fresh = rows.filter((x) => x.pr.state === "earned" && !seen[x.r.id]);
    if (!fresh.length) return;
    fresh.forEach((x) => (seen[x.r.id] = Date.now()));
    try { localStorage.setItem(SEEN_KEY, JSON.stringify(seen)); } catch { /* storage blocked */ }
    toast(`You earned ${fresh[0]!.r.data.icon} ${fresh[0]!.r.data.title}! Ask your parent.`);
    setParty(true);
    const t = setTimeout(() => setParty(false), 2600);
    return () => clearTimeout(t);
  }, [earnedIds]);
  if (!rows.length) return null;
  return (
    <section className="card stack rewards-card">
      {party ? <Confetti /> : null}
      <span className="label">Your rewards</span>
      {rows.length >= 3 ? <ListTools state={L} label="Your rewards" shown={shown.length} total={rows.length} /> : null}
      {!shown.length ? <NoMatch state={L} card={false} /> : null}
      {shown.map(({ r, pr }) => (
        <div key={r.id} className="rw-row">
          <span className="rw-icon" aria-hidden="true">{r.data.icon}</span>
          <div className="stack" style={{ gap: 4, minWidth: 0, flex: 1 }}>
            <div className="row" style={{ gap: 8 }}><strong>{r.data.title}</strong><span className="spacer" />
              {pr.state === "given" ? <span className="chip ok">Given 🎉</span> : pr.state === "earned" ? <span className="chip warn">Earned! Ask your parent</span> : <span className="small muted mono">{Math.min(pr.value, pr.target)} / {pr.target}</span>}</div>
            <Bar frac={pr.frac} done={pr.state !== "progress"} />
            <span className="small muted">Goal: {goalText(r.data)}</span>
          </div>
        </div>
      ))}
    </section>
  );
}

/* ---------------- parent: dashboard card ---------------- */
interface Form { title: string; icon: string; goal: RewardGoal; target: string; for: string }
const blank = (): Form => ({ title: "", icon: REWARD_ICONS[0], goal: "solved", target: "20", for: "all" });

export function ParentRewards() {
  const [form, setForm] = useState<Form | null>(null);
  const [editId, setEditId] = useState<string | null>(null);
  const [err, setErr] = useState("");
  const kids = students(), kid = S.as || "", p = S.profile;
  const kidName = (id: string) => kids.find((k) => k.id === id)?.display || "your child";
  const list = FAM.rewards;
  const L = useListState("rewards-parent", { q: "", sort: "new", kid: "all", state: "all" }, {
    off: list.length < 2,
    filters: [
      { id: "kid", label: "Child", options: kids.length > 1 ? withAll("All children", kids.map((k) => [k.id, `For ${k.display}`] as const)) : [["all", "All children"]] },
      { id: "state", label: "Status", options: withAll("Any status", [["earned", "Earned — give it"], ["progress", "In progress"], ["given", "Given"]]) },
    ],
    sort: [["new", "Newest first"], ["closest", "Closest to earning"], ["az", "A–Z"]],
  });
  const rows: RewardRow[] = list.map((r) => ({ r, pr: kid && p && rewardFor(r.data, kid) ? rewardProgress(r.data, kid, p) : null }));
  const shown = stableSort(rows.filter(({ r, pr }) => (L.s.kid === "all" || r.data.for === "all" || r.data.for === L.s.kid) && (L.s.state === "all" || pr?.state === L.s.state)),
    L.s.sort === "closest" ? closest : L.s.sort === "az" ? thenBy(byText((x) => x.r.data.title), newestReward) : newestReward);

  const edit = (r: FamilyItem<RewardData>) => { setEditId(r.id); setErr(""); setForm({ title: r.data.title, icon: r.data.icon, goal: r.data.goal, target: String(r.data.target), for: r.data.for }); };
  const save = async () => {
    if (!form) return;
    const target = Math.round(Number(form.target));
    if (!form.title.trim()) { setErr("Give the reward a name."); return; }
    if (!(target >= 1 && target <= 1_000_000)) { setErr("The goal needs a number from 1 up."); return; }
    const old = editId ? list.find((x) => x.id === editId) : undefined;
    const data: RewardData = { title: form.title.trim().slice(0, 60), icon: form.icon, goal: form.goal, target, for: form.for, ...(old?.data.givenAt ? { givenAt: old.data.givenAt } : {}) };
    const e = await saveItem("reward", data, editId || undefined);
    if (e) { setErr(e); return; }
    toast(editId ? "Reward updated" : "Reward added"); setForm(null); setEditId(null); setErr("");
  };
  const give = async (r: FamilyItem<RewardData>) => {
    const e = await saveItem("reward", { ...r.data, givenAt: { ...(r.data.givenAt || {}), [kid]: Date.now() } }, r.id);
    toast(e || "Marked as given. Enjoy!");
  };
  const remove = (r: FamilyItem<RewardData>) => ask({ title: "Delete this reward?", text: `"${r.data.title}" disappears for your child too.`, ok: "Delete", onOk: () => void deleteItem("reward", r.id) });

  return (
    <section className="card stack">
      <div className="row"><h3>Rewards</h3><span className="spacer" />{form ? null : <button className="btn small" onClick={() => { setForm(blank()); setEditId(null); setErr(""); }}>Add a reward</button>}</div>
      <p className="small muted">Set something to look forward to. Your child sees the progress bar on their Today page.</p>
      {form ? (
        <div className="stack rw-form">
          <div className="grid g2">
            <div className="field"><label htmlFor="rwTitle">Reward</label><input id="rwTitle" type="text" maxLength={60} placeholder="Movie night" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} /></div>
            <div className="field"><label htmlFor="rwFor">For</label><select id="rwFor" value={form.for} onChange={(e) => setForm({ ...form, for: e.target.value })}>
              <option value="all">All children</option>{kids.map((k) => <option key={k.id} value={k.id}>{k.display}</option>)}</select></div>
            <div className="field"><label htmlFor="rwGoal">Goal</label><select id="rwGoal" value={form.goal} onChange={(e) => setForm({ ...form, goal: e.target.value as RewardGoal })}>
              {REWARD_GOALS.map((g) => <option key={g.id} value={g.id}>{g.label}</option>)}</select></div>
            <div className="field"><label htmlFor="rwTarget">Target</label><input id="rwTarget" type="number" min={1} max={1000000} value={form.target} onChange={(e) => setForm({ ...form, target: e.target.value })} /></div>
          </div>
          <div className="field"><span className="label">Icon</span>
            <div className="rw-icons" role="radiogroup" aria-label="Icon">{REWARD_ICONS.map((ic) => (
              <button key={ic} type="button" role="radio" aria-checked={form.icon === ic} className="rw-pick" onClick={() => setForm({ ...form, icon: ic })}>{ic}</button>
            ))}</div></div>
          {err ? <p className="small" role="alert" style={{ color: "var(--bad)" }}>{err}</p> : null}
          <div className="row"><button className="btn primary" onClick={() => void save()}>{editId ? "Save changes" : "Add reward"}</button><button className="btn ghost" onClick={() => { setForm(null); setEditId(null); }}>Cancel</button></div>
        </div>
      ) : null}
      {list.length > 1 ? <ListTools state={L} label="Rewards" shown={shown.length} total={list.length} /> : null}
      {list.length && !shown.length ? <NoMatch state={L} card={false} /> : null}
      {list.length ? shown.map(({ r, pr }) => {
        return (
          <div key={r.id} className="rw-row">
            <span className="rw-icon" aria-hidden="true">{r.data.icon}</span>
            <div className="stack" style={{ gap: 4, minWidth: 0, flex: 1 }}>
              <div className="row" style={{ gap: 8 }}><strong>{r.data.title}</strong><span className="small muted">{goalText(r.data)} · {r.data.for === "all" ? "all children" : kidName(r.data.for)}</span></div>
              {pr ? <>
                <Bar frac={pr.frac} done={pr.state !== "progress"} />
                <div className="row" style={{ gap: 8 }}>
                  {pr.state === "given" ? <span className="chip ok">Given to {kidName(kid)}</span>
                    : pr.state === "earned" ? <><span className="chip warn">Earned — give it!</span><button className="btn small primary" onClick={() => void give(r)}>Given</button></>
                      : <span className="small muted mono">{kidName(kid)}: {pr.value} / {pr.target}</span>}
                </div>
              </> : <span className="small muted">Not for {kidName(kid)}.</span>}
            </div>
            <div className="row" style={{ gap: 4 }}>
              <button className="btn small ghost" onClick={() => edit(r)} aria-label={`Edit ${r.data.title}`}>Edit</button>
              <button className="btn small ghost" onClick={() => remove(r)} aria-label={`Delete ${r.data.title}`}>Delete</button>
            </div>
          </div>
        );
      }) : !form ? <p className="muted small">No rewards yet.</p> : null}
    </section>
  );
}
