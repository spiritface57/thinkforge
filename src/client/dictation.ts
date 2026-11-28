// Dictation via the Web Speech API (Chrome/Edge/Safari). Final results are appended to the
// session field named by S.dictTarget ("ansWork").
import { S, render, type Dictation } from "./store";

interface SpeechResultEvent { resultIndex: number; results: ArrayLike<{ isFinal: boolean; 0: { transcript: string } }> }
interface Recognizer {
  lang: string; continuous: boolean; interimResults: boolean;
  onresult: ((ev: SpeechResultEvent) => void) | null;
  onend: (() => void) | null;
  onerror: ((ev: { error: string }) => void) | null;
  start(): void; stop(): void;
}
type RecognizerCtor = new () => Recognizer;

function appendTo(target: string | null, text: string): void {
  const ss = S.session;
  if (!ss || target !== "ansWork" || ss.phase !== "solve" || !text) return;
  const v = ss.answer.work;
  ss.answer.work = v + (v && !/\s$/.test(v) ? " " : "") + text;
  render();
}

export function setupDictation(): Dictation | null {
  const w = window as unknown as { SpeechRecognition?: RecognizerCtor; webkitSpeechRecognition?: RecognizerCtor };
  const SR = w.SpeechRecognition || w.webkitSpeechRecognition; if (!SR) return null;
  let rec: Recognizer | null = null;
  const setState = (st: "idle" | "listening") => { S.dictState = st; render(); };
  return {
    start() {
      rec = new SR(); rec.lang = "en-CA"; rec.continuous = true; rec.interimResults = false;
      rec.onresult = (ev) => {
        for (let i = ev.resultIndex; i < ev.results.length; i++) {
          const r = ev.results[i]!; if (!r.isFinal) continue;
          appendTo(S.dictTarget, r[0].transcript.trim());
        }
      };
      rec.onend = () => setState("idle");
      rec.onerror = (e) => { setState("idle"); if (e.error === "not-allowed" || e.error === "service-not-allowed") { S.dictOff = true; render(); } };
      try { rec.start(); setState("listening"); } catch { setState("idle"); }
    },
    stop() { try { rec && rec.stop(); } catch { /* already stopped */ } setState("idle"); },
  };
}
