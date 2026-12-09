import { useEffect, useRef, useState } from "react";
import { logout, nav } from "../actions";
import { unreadNotes } from "../coach";
import { myTurnGames } from "../duel";
import { unreadFamilyNotes } from "../family";
import { Flame, IcChevron, IcLock, IcSmile, IcClock, IcFix, IcLearn, IcLogout, IcNotes, IcParent, IcProblems, IcSkills, IcToday, Logo } from "../icons";
import { missionMin, rank, todaySec } from "../logic";
import { S, hud, prof, render } from "../store";
import type { View } from "../types";
import { ThemeSwitch } from "./ThemeSwitch";
import { avatarOf, freshCount } from "../progress";
import { Avatar, Initial } from "./AvatarArt";

function HudMin() {
  hud.use();
  const done = Math.floor(todaySec() / 60), total = missionMin(), f = Math.min(1, done / Math.max(1, total));
  return (
    <span className="chip-stat" title={`${done} of ${total} minutes today`}>
      <span className="mini-ring" style={{ ["--f" as string]: f }} aria-hidden="true"><IcClock /></span>
      <span className="mono">{done}<span className="muted">/{total}m</span></span>
    </span>
  );
}

function AccountMenu() {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const close = (e: Event) => { if (e instanceof KeyboardEvent ? e.key === "Escape" : !ref.current?.contains(e.target as Node)) setOpen(false); };
    document.addEventListener("pointerdown", close); document.addEventListener("keydown", close);
    return () => { document.removeEventListener("pointerdown", close); document.removeEventListener("keydown", close); };
  }, [open]);
  const p = prof(), r = rank(), pct = Math.round((p.xp - r.cur) / (r.next - r.cur) * 100);
  const go = (v: View) => { setOpen(false); nav(v); };
  const me = S.user, isParent = S.role === "parent", name = me?.display || p.name || "?", fresh = freshCount();
  // Students see their own avatar; a parent keeps the initial (the profile on screen is their child's).
  const face = (size: number) => (isParent ? <Initial name={name} size={size} /> : <Avatar a={avatarOf(p)} size={size} />);
  return (
    <div className="acct" ref={ref}>
      <button className="acct-btn" aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen(!open)}>
        <span className="acct-face">{face(30)}{fresh ? <span className="new-dot" aria-hidden="true" /> : null}</span>
        <IcChevron />
        <span className="sr-only">Account menu{fresh ? " (new avatar items)" : ""}</span>
      </button>
      {open ? (
        <div className="menu" role="menu">
          <div className="menu-head">
            <span className="acct-face lg">{face(44)}</span>
            <div style={{ minWidth: 0 }}>
              <strong>{me?.display || p.name}</strong>{me ? <div className="small muted mono">@{me.username}{isParent ? " · parent" : ""}</div> : null}
              <div className="small muted">{isParent ? `Viewing ${p.name}: ` : ""}{r.name} · {p.xp} XP</div>
              <span className="xpbar" style={{ width: "100%", marginTop: 6 }}><i style={{ width: pct + "%" }}></i></span>
            </div>
          </div>
          <div className="menu-sec"><span className="label">Theme</span><ThemeSwitch /></div>
          {isParent ? <button role="menuitem" className="menu-item" onClick={() => go("parent")}><IcParent />Parent dashboard</button> : null}
          {isParent ? null : <button role="menuitem" className="menu-item" onClick={() => go("avatar")}><IcSmile />Customize avatar{fresh ? <span className="chip warn menu-new">New!</span> : null}</button>}
          <button role="menuitem" className="menu-item" onClick={() => { setOpen(false); S.pwDialog = true; render(); }}><IcLock />Change password</button>
          <button role="menuitem" className="menu-item danger" onClick={() => { setOpen(false); void logout(); }}><IcLogout />Sign out</button>
        </div>
      ) : null}
    </div>
  );
}

export function Header() {
  const p = prof();
  const nm = Object.keys(S.mistakes).length; const v = S.view === "session" || S.view === "break" || S.view === "done" ? "today" : S.view;
  const unread = unreadNotes().length + (S.role === "kid" ? unreadFamilyNotes().length : 0);
  const tabs: { id: View; label: string; short: string; Icon: () => JSX.Element; badge?: number }[] = [
    { id: "today", label: "Today", short: "Today", Icon: IcToday },
    { id: "history", label: "My problems", short: "Problems", Icon: IcProblems },
    { id: "learn", label: "Learn", short: "Learn", Icon: IcLearn, badge: myTurnGames().length },
    { id: "skills", label: "Topics", short: "Topics", Icon: IcSkills },
    { id: "notes", label: "Coach notes", short: "Notes", Icon: IcNotes, badge: unread },
    { id: "mistakes", label: "Fix-it", short: "Fix-it", Icon: IcFix, badge: nm },
  ];
  const tabBtn = (t: (typeof tabs)[number], cls: string) => (
    <button key={t.id} className={cls} aria-current={v === t.id ? "page" : undefined} onClick={() => nav(t.id)}>
      <span className="ic"><t.Icon />{t.badge ? <span className="dot-n">{t.badge}</span> : null}</span>
      <span className="tl">{cls === "btab" ? t.short : t.label}</span>
    </button>
  );
  return (
    <>
      <header className="top"><div className="top-in">
        <button className="brand brand-btn" onClick={() => nav("today")} aria-label="Thinkforge, go to Today"><Logo /><span>Thinkforge</span></button>
        <nav className="tabs" aria-label="Sections">{tabs.map((t) => tabBtn(t, "tab"))}</nav>
        <div className="hud">
          <span className="chip-stat streak" title="Day streak"><Flame /><span className="mono">{p.streak}</span></span>
          <HudMin />
          <AccountMenu />
        </div>
      </div></header>
      <nav className="bottom-tabs" aria-label="Sections">{tabs.map((t) => tabBtn(t, "btab"))}</nav>
    </>
  );
}
