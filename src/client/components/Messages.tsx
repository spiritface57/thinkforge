import { useEffect, useRef, useState } from "react";
import { FAM, deleteItem, markRead, memberName, myId, saveItem } from "../family";
import { NOTE_MAX, STICKERS, talkPicks } from "../familylogic";
import { students } from "../actions";
import { byDate, matchesQuery, stableSort } from "../listutil";
import { S, ask, toast } from "../store";
import { ListTools, NoMatch, useListState, withAll } from "./ListTools";
import type { FamilyItem, NoteData } from "../types";

const when = (t: number) => new Date(t).toLocaleDateString("en-CA", { month: "short", day: "numeric" });

/** Writes a note to `to`: quick stickers plus free text. */
export function SendNote({ to, attemptId, problemTitle, replyTo, label = "Send a note", stickers = true, onSent }: {
  to: string; attemptId?: string; problemTitle?: string; replyTo?: string; label?: string; stickers?: boolean; onSent?: () => void;
}) {
  const [text, setText] = useState("");
  const [sticker, setSticker] = useState<string>("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const send = async () => {
    if (!text.trim() && !sticker) { setErr("Write a message or pick a sticker."); return; }
    setBusy(true);
    const data: NoteData = { to, text: text.trim().slice(0, NOTE_MAX), ...(sticker ? { sticker } : {}), ...(attemptId ? { attemptId } : {}), ...(problemTitle ? { problemTitle: problemTitle.slice(0, 120) } : {}), ...(replyTo ? { replyTo } : {}) };
    const e = await saveItem("note", data);
    setBusy(false);
    if (e) { setErr(e); return; }
    setText(""); setSticker(""); setErr(""); toast("Sent!"); onSent?.();
  };
  return (
    <div className="stack note-box" style={{ gap: 8 }}>
      <span className="label">{label}</span>
      {stickers ? <div className="row" style={{ gap: 6 }} role="group" aria-label="Stickers">{STICKERS.map((s) => (
        <button key={s} type="button" className={`chip sticker ${sticker === s ? "on" : ""}`} aria-pressed={sticker === s} onClick={() => setSticker(sticker === s ? "" : s)}>{s}</button>
      ))}</div> : null}
      <textarea className="note-ta" maxLength={NOTE_MAX} value={text} onChange={(e) => setText(e.target.value)} placeholder={stickers ? "Add a few words (optional)" : "Write your message"} aria-label={label} />
      <div className="row"><button className="btn small primary" disabled={busy} onClick={() => void send()}>Send</button><span className="small muted mono">{text.length}/{NOTE_MAX}</span>
        {err ? <span className="small" role="alert" style={{ color: "var(--bad)" }}>{err}</span> : null}</div>
    </div>
  );
}

function NoteBody({ n }: { n: FamilyItem<NoteData> }) {
  return <>{n.data.sticker ? <span className="sticker-big">{n.data.sticker}</span> : null}{n.data.text ? <p style={{ whiteSpace: "pre-wrap", overflowWrap: "anywhere" }}>{n.data.text}</p> : null}</>;
}

/** Notes linked to one attempt (My problems and the parent's attempt list). */
export function AttemptNotes({ attemptId }: { attemptId: string }) {
  const xs = FAM.notes.filter((n) => n.data.attemptId === attemptId);
  if (!xs.length) return null;
  return <div className="stack" style={{ gap: 6 }}>{xs.map((n) => (
    <div key={n.id} className="home-note small"><strong>{n.data.from || memberName(n.owner)}:</strong> <NoteBody n={n} /></div>
  ))}</div>;
}

/**
 * Ids that were unread at some point while this view was open. Notes are marked read right after they show,
 * so this keeps their "New" chip (and the "unread" filter) until the next visit, even when they arrive after the first render.
 */
export function useSeen(unreadIds: string[]): Set<string> {
  const seen = useRef<Set<string>>(new Set());
  for (const id of unreadIds) seen.current.add(id);
  return seen.current;
}

/* ---------------- student: "From home" in Coach notes ---------------- */
/** Notes from home for the signed-in student, plus the ones that were new when the page opened. Marks them read. */
export function useHomeInbox(on: boolean): { inbox: FamilyItem<NoteData>[]; fresh: Set<string> } {
  const me = myId();
  // Remember what was new when the page opened, so the "New" chips stay until the next visit.
  const fresh = useSeen(on ? FAM.notes.filter((n) => n.data.to === me && !n.data.readAt).map((n) => n.id) : []);
  const unread = on ? FAM.notes.filter((n) => n.data.to === me && !n.data.readAt).map((n) => n.id).join(",") : "";
  useEffect(() => { if (unread) markRead(unread.split(",")); }, [unread]);
  return { inbox: on ? FAM.notes.filter((n) => n.data.to === me) : [], fresh };
}

/** The "From home" section of Coach notes (the list is already filtered and sorted). */
export function FromHome({ list, fresh }: { list: FamilyItem<NoteData>[]; fresh: Set<string> }) {
  const me = myId();
  const [replyTo, setReplyTo] = useState<string | null>(null);
  if (!list.length) return null;
  const replies = (id: string) => FAM.notes.filter((n) => n.owner === me && n.data.replyTo === id);
  return (
    <section className="stack">
      <h2>From home</h2>
      {list.map((n) => {
        const a = n.data.attemptId ? S.attempts.find((x) => x.id === n.data.attemptId) : undefined;
        return (
          <article key={n.id} className="card stack home-card" style={fresh.has(n.id) ? { borderColor: "var(--accent)" } : undefined}>
            <div className="row">{fresh.has(n.id) ? <span className="chip warn">New</span> : null}<strong>{n.data.from || "Your parent"}</strong><span className="spacer" /><span className="small muted mono">{when(n.created)}</span></div>
            {n.data.problemTitle || a ? <span className="small muted">About: {n.data.problemTitle || a?.title}</span> : null}
            <NoteBody n={n} />
            {replies(n.id).map((r) => <div key={r.id} className="msg me small">{r.data.text}<span className="small" style={{ opacity: 0.75 }}> · {r.data.readAt ? "read" : "sent"}</span></div>)}
            {replyTo === n.id ? <SendNote to={n.owner} replyTo={n.id} label="Your reply" stickers={false} onSent={() => setReplyTo(null)} />
              : <div><button className="btn small" onClick={() => setReplyTo(n.id)}>Reply</button></div>}
          </article>
        );
      })}
    </section>
  );
}

/* ---------------- parent: messages list ---------------- */
export function ParentMessages() {
  const kid = S.as || "", me = myId(), name = memberName(kid) || "your child";
  const kids = students();
  const fresh = useSeen(FAM.notes.filter((n) => n.data.to === me && !n.data.readAt).map((n) => n.id));
  const L = useListState("parent-messages", { q: "", sort: "new", who: "current", unread: "all", about: "all" }, {
    page: 8, step: 10,
    filters: [
      { id: "who", label: "Child", options: kids.length > 1 ? [["current", `With ${name}`], ["all", "All children"]] : [["current", `With ${name}`]] },
      { id: "unread", label: "Unread", options: [["all", "Read and unread"], ["unread", "Unread replies"]] },
      { id: "about", label: "About", options: withAll("Any topic", [["attempt", "About a problem"], ["general", "General"]]) },
    ],
    sort: [["new", "Newest first"], ["old", "Oldest first"]],
  });
  const { s } = L;
  const ids = new Set(s.who === "all" ? kids.map((k) => k.id) : [kid]);
  const thread = FAM.notes.filter((n) => ids.has(n.data.to) || ids.has(n.owner));
  const unread = thread.filter((n) => n.data.to === me && !n.data.readAt).map((n) => n.id).join(",");
  useEffect(() => { if (unread) markRead(unread.split(",")); }, [unread]);
  const list = stableSort(thread.filter((x) => {
    if (s.unread === "unread" && !(ids.has(x.owner) && fresh.has(x.id))) return false;
    const aboutProblem = !!(x.data.attemptId || x.data.problemTitle);
    if (s.about !== "all" && (s.about === "attempt") !== aboutProblem) return false;
    return matchesQuery([x.data.text, x.data.problemTitle, x.data.from, memberName(x.owner)], s.q);
  }), byDate((x) => x.created, s.sort === "old" ? "asc" : "desc"));
  const del = (x: FamilyItem<NoteData>) => ask({ title: "Delete this note?", text: `${memberName(x.data.to) || name} won't see it any more.`, ok: "Delete", onOk: () => void deleteItem("note", x.id) });
  if (!kid) return null;
  return (
    <section className="card stack">
      <h3>Messages with {name}</h3>
      <SendNote to={kid} label={`Message ${name}`} />
      {thread.length > 1 || L.dirty ? <ListTools state={L} label="Messages" search="Search messages" shown={list.length} total={thread.length} /> : null}
      {list.length ? <div className="stack" style={{ gap: 8 }}>{list.slice(0, L.limit).map((x) => {
        const mine = x.owner === me, fromKid = ids.has(x.owner);
        return (
          <div key={x.id} className={`msg-row ${fromKid ? "kid" : ""}`}>
            <div className="row small" style={{ gap: 8 }}>
              <strong>{fromKid ? memberName(x.owner) || name : x.data.from || memberName(x.owner)}</strong>
              {s.who === "all" && !fromKid ? <span className="muted">to {memberName(x.data.to)}</span> : null}
              {x.data.problemTitle ? <span className="muted">on "{x.data.problemTitle}"</span> : x.data.replyTo ? <span className="muted">replied</span> : null}
              <span className="spacer" />
              {fromKid && fresh.has(x.id) ? <span className="chip warn">New</span> : null}
              {!fromKid ? <span className={`chip ${x.data.readAt ? "ok" : ""}`}>{x.data.readAt ? "Read" : "Not read yet"}</span> : null}
              <span className="muted mono">{when(x.created)}</span>
              {mine ? <button className="btn small ghost" onClick={() => del(x)} aria-label="Delete note">Delete</button> : null}
            </div>
            <NoteBody n={x} />
          </div>
        );
      })}</div> : thread.length ? <NoMatch state={L} card={false} /> : <p className="small muted">No messages yet. A short note after a tough problem goes a long way.</p>}
      {list.length > L.limit ? <div><button className="btn small" onClick={L.more}>Show more</button></div> : null}
    </section>
  );
}

/* ---------------- parent: weekly talk prompt ---------------- */
export function TalkPrompt() {
  const { hardest, struggled } = talkPicks(S.attempts);
  const name = memberName(S.as || "") || "your child";
  if (!hardest && !struggled) return null;
  return (
    <section className="card stack">
      <h3>Ask {name} about this</h3>
      <p className="small muted">Two problems from this week worth a chat at dinner.</p>
      <div className="grid g2">
        {hardest ? <div className="talk ok stack"><span className="label">Hardest one solved · level {hardest.a.diff}</span><strong>{hardest.a.title}</strong><p>“{hardest.ask}”</p></div> : null}
        {struggled ? <div className="talk warn stack"><span className="label">Toughest moment · score {struggled.a.parentScore ?? struggled.a.score}{struggled.a.hints ? ` · ${struggled.a.hints} hint${struggled.a.hints > 1 ? "s" : ""}` : ""}</span><strong>{struggled.a.title}</strong><p>“{struggled.ask}”</p></div> : null}
      </div>
    </section>
  );
}
