import { useEffect, useRef } from "react";
import { S, render } from "../store";

/** "Are you sure?" dialog for actions that can't be undone. */
export function ConfirmDialog() {
  const c = S.confirm;
  const okRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    okRef.current?.focus();
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") { S.confirm = null; render(); } };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [c]);
  if (!c) return null;
  const close = () => { S.confirm = null; render(); };
  const ok = () => { S.confirm = null; c.onOk(); render(); };
  return (
    <div className="overlay" onClick={(e) => { if (e.target === e.currentTarget) close(); }}>
      <div className="card" role="alertdialog" aria-modal="true" aria-labelledby="cfTitle" aria-describedby="cfText">
        <h2 id="cfTitle">{c.title}</h2>
        <p className="muted" id="cfText">{c.text}</p>
        <div className="row" style={{ justifyContent: "center" }}>
          <button className="btn" type="button" onClick={close}>Not yet</button>
          <button className="btn primary" type="button" ref={okRef} onClick={ok}>{c.ok}</button>
        </div>
      </div>
    </div>
  );
}
