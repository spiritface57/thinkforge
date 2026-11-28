// Block timer: counts seconds into today's block while a session is open, the tab is visible and
// the student was active in the last 3 minutes. Saves the day every 60 counted seconds.
import { S, hud, render, store, tick, today } from "./store";
import { dayStr } from "./util";

let lastInput = Date.now();

export function startActivityTimer(): void {
  (["keydown", "pointerdown", "input", "scroll"] as const).forEach((ev) =>
    document.addEventListener(ev, () => { lastInput = Date.now(); if (S.idle) { S.idle = false; render(); } }, { capture: true, passive: true }));
  setInterval(() => {
    const ss = S.session; if (!ss || S.view !== "session" || !S.profile) return;
    if (document.visibilityState !== "visible") return;
    if (Date.now() - lastInput > 180000) { if (!S.idle) { S.idle = true; render(); } return; }
    const d = today(); d.sec[ss.block] = (d.sec[ss.block] || 0) + 1; ss.dirty = (ss.dirty || 0) + 1;
    tick.emit();
    if (ss.dirty % 30 === 0) hud.emit();
    if (ss.dirty >= 60) { ss.dirty = 0; store.day(d.date); }
  }, 1000);
  document.addEventListener("visibilitychange", () => { if (document.visibilityState === "hidden" && S.session) store.day(dayStr()); });
}

export function dismissIdle(): void { S.idle = false; lastInput = Date.now(); render(); }
