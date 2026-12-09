// Customize avatar: try any item, see what locked ones need, save the outfit and the chess board theme.
import { useEffect, useState } from "react";
import { nav } from "../actions";
import { ITEM, condHint, condText, isUnlocked, itemKey, itemsFor, outfitAllowed, type Item, type ItemSlot } from "../avatarmodel";
import { IcBack, IcLock } from "../icons";
import { loadLearn } from "../learn";
import { avatarOf, progressOf } from "../progress";
import { S, prof, render, saveProfileSoon, toast } from "../store";
import type { AvatarConfig, BoardTheme } from "../types";
import { Avatar } from "./AvatarArt";

const TABS: { id: ItemSlot; label: string }[] = [
  { id: "hat", label: "Hats & more" }, { id: "hair", label: "Hair" }, { id: "eyes", label: "Eyes" }, { id: "skin", label: "Skin" },
  { id: "bg", label: "Background" }, { id: "frame", label: "Frame" }, { id: "board", label: "Chess board" },
];

function BoardSwatch({ id }: { id: string }) {
  return <span className={`bt-swatch board-wrap bt-${id}`} aria-hidden="true">{Array.from({ length: 16 }, (_, i) => <i key={i} className={`sq ${(Math.floor(i / 4) + i) % 2 ? "d" : "l"}`} />)}</span>;
}

export function AvatarScreen() {
  const p = prof();
  const [draft, setDraft] = useState<AvatarConfig>(() => ({ ...avatarOf(p) }));
  const [board, setBoard] = useState<BoardTheme>(p.boardTheme || "blue");
  const [tab, setTab] = useState<ItemSlot>("hat");
  const [newKeys] = useState(() => new Set(p.unlocks?.fresh || []));
  const [, setReady] = useState(0);
  useEffect(() => {
    void loadLearn().then(() => setReady(1));
    // Looking at the screen clears the "New!" dot.
    if (p.unlocks?.fresh.length) { p.unlocks.fresh = []; saveProfileSoon(); render(); }
  }, [p]);

  if (S.role !== "kid") return <main><div className="card"><p>Only students can change their avatar.</p></div></main>;
  const { ctx } = progressOf(p);
  const known = p.unlocks?.known || [];
  const open = (i: Item) => isUnlocked(itemKey(i), ctx, known);
  const allowed = outfitAllowed(draft, ctx, known) && isUnlocked(`board:${board}`, ctx, known);
  const saved = JSON.stringify(draft) === JSON.stringify(avatarOf(p)) && board === (p.boardTheme || "blue");
  const choose = (i: Item) => { if (i.slot === "board") setBoard(i.id as BoardTheme); else setDraft({ ...draft, [i.slot]: i.id }); };
  const save = () => { p.avatar = { ...draft }; p.boardTheme = board; saveProfileSoon(); toast("Looking great! Your avatar is saved."); render(); };
  const items = itemsFor(tab);
  const unlockedCount = Object.keys(ITEM).filter((k) => isUnlocked(k, ctx, known)).length;

  return (
    <main>
      <div className="row"><button className="btn ghost small" onClick={() => nav("today")}><IcBack /> Today</button></div>
      <div className="stack"><h1>Your avatar</h1><p className="muted">Try on anything. Locked items show what unlocks them; you can preview them too. You've unlocked <strong>{unlockedCount}</strong> of {Object.keys(ITEM).length} items.</p></div>
      <div className="av-layout">
        <section className="card stack av-preview">
          <Avatar a={draft} size={168} label={`Your avatar preview`} />
          <div className="av-side">
            <strong>{p.name}</strong>
            <div className="av-board"><span className="small muted">Chess board</span><BoardSwatch id={board} /></div>
            <button className="btn primary" disabled={!allowed || saved} onClick={save}>{saved ? "Saved" : "Save my look"}</button>
            {!allowed ? <p className="small" role="status" style={{ color: "var(--warn)" }}>Some items are still locked. Swap them for unlocked ones to save.</p> : null}
            {!saved ? <button className="btn ghost small" onClick={() => { setDraft({ ...avatarOf(p) }); setBoard(p.boardTheme || "blue"); }}>Undo changes</button> : null}
          </div>
        </section>
        <section className="card stack" style={{ minWidth: 0 }}>
          <div className="subtabs av-tabs" role="group" aria-label="Item type">
            {TABS.map((t) => {
              const n = itemsFor(t.id).filter((i) => newKeys.has(itemKey(i))).length;
              return <button key={t.id} aria-pressed={tab === t.id} onClick={() => setTab(t.id)}>{t.label}{n ? <span className="dot-n">{n}</span> : null}</button>;
            })}
          </div>
          <div className="av-grid">
            {items.map((i) => {
              const k = itemKey(i), on = open(i), picked = i.slot === "board" ? board === i.id : draft[i.slot] === i.id;
              const hint = on ? "" : condHint(i.cond, ctx);
              return (
                <button key={k} className={`av-tile${on ? "" : " locked"}`} aria-pressed={picked} onClick={() => choose(i)}
                  aria-label={`${i.name}${on ? "" : `, locked: ${condText(i.cond)}${hint ? ", " + hint : ""}`}`}>
                  {newKeys.has(k) ? <span className="chip warn av-new">New!</span> : null}
                  {i.slot === "board" ? <BoardSwatch id={i.id} /> : <Avatar a={{ ...draft, [i.slot]: i.id }} size={64} />}
                  <span className="av-name">{i.name}</span>
                  {on ? null : (
                    <span className="av-cond small"><IcLock /> {condText(i.cond)}{hint ? <em>{hint}</em> : null}</span>
                  )}
                </button>
              );
            })}
          </div>
        </section>
      </div>
    </main>
  );
}
