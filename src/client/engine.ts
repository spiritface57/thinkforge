// Stockfish (WebAssembly, single-threaded) in a Web Worker. One search at a time; calls queue up.
// Scores are from the point of view of the side to move in the analysed position.

export interface Line { move: string; cp: number | null; mate: number | null; pv: string[] }
export interface Analysis { best: string; lines: Line[]; depth: number }

/** Play strength presets for "Play vs computer". Elo values are rough guides for a child. */
export const LEVELS = [
  { n: 1, label: "Beginner", elo: "~600", skill: 0, depth: 1, ms: 40 },
  { n: 2, label: "Novice", elo: "~800", skill: 2, depth: 2, ms: 60 },
  { n: 3, label: "Club starter", elo: "~1000", skill: 4, depth: 4, ms: 100 },
  { n: 4, label: "Club player", elo: "~1200", skill: 7, depth: 6, ms: 150 },
  { n: 5, label: "Strong club", elo: "~1450", skill: 10, depth: 8, ms: 250 },
  { n: 6, label: "Expert", elo: "~1700", skill: 14, depth: 11, ms: 400 },
  { n: 7, label: "Master", elo: "~2000", skill: 17, depth: 14, ms: 700 },
  { n: 8, label: "Full strength", elo: "2500+", skill: 20, depth: 18, ms: 1200 },
] as const;

type Job = { cmds: string[]; multipv: number; resolve: (a: Analysis) => void; reject: (e: unknown) => void };

class Engine {
  private w: Worker | null = null;
  private ready: Promise<void> | null = null;
  private queue: Job[] = [];
  private busy = false;
  private onLine: ((s: string) => void) | null = null;

  private start(): Promise<void> {
    if (this.ready) return this.ready;
    this.ready = new Promise((resolve, reject) => {
      try { this.w = new Worker("/engine/stockfish.js"); } catch (e) { reject(e); return; }
      this.w.onmessage = (ev: MessageEvent) => { const s = String(ev.data); this.onLine?.(s); };
      this.w.onerror = (e) => reject(e);
      this.onLine = (s) => { if (s === "readyok") { this.onLine = null; resolve(); } };
      this.w.postMessage("uci");
      this.w.postMessage("setoption name Hash value 16");
      this.w.postMessage("isready");
    });
    return this.ready;
  }

  private run(cmds: string[], multipv = 1): Promise<Analysis> {
    return new Promise((resolve, reject) => { this.queue.push({ cmds, multipv, resolve, reject }); void this.pump(); });
  }

  private async pump(): Promise<void> {
    if (this.busy) return;
    const job = this.queue.shift(); if (!job) return;
    this.busy = true;
    try {
      await this.start();
      const res = await new Promise<Analysis>((resolve) => {
        const lines: Line[] = []; let depth = 0;
        this.onLine = (s) => {
          if (s.startsWith("info") && s.includes(" pv ")) {
            const d = /\bdepth (\d+)/.exec(s), mp = /\bmultipv (\d+)/.exec(s), cp = /\bscore cp (-?\d+)/.exec(s), mt = /\bscore mate (-?\d+)/.exec(s);
            const pv = s.slice(s.indexOf(" pv ") + 4).trim().split(/\s+/);
            const k = mp ? Number(mp[1]) - 1 : 0;
            if (d) depth = Math.max(depth, Number(d[1]));
            lines[k] = { move: pv[0]!, cp: cp ? Number(cp[1]) : null, mate: mt ? Number(mt[1]) : null, pv };
          } else if (s.startsWith("bestmove")) {
            this.onLine = null;
            const best = s.split(/\s+/)[1] || "";
            resolve({ best: best === "(none)" ? "" : best, lines: lines.filter(Boolean), depth });
          }
        };
        this.w!.postMessage(`setoption name MultiPV value ${job.multipv}`);
        for (const c of job.cmds) this.w!.postMessage(c);
      });
      job.resolve(res);
    } catch (e) { job.reject(e); }
    finally { this.busy = false; void this.pump(); }
  }

  /** Best moves and scores for a position. */
  analyse(fen: string, opts: { depth?: number; ms?: number; multipv?: number } = {}): Promise<Analysis> {
    const go = opts.ms ? `go movetime ${opts.ms}` : `go depth ${opts.depth ?? 12}`;
    return this.run(["setoption name Skill Level value 20", `position fen ${fen}`, go], opts.multipv ?? 1);
  }

  /** A move at the given strength (1-8). */
  async play(fen: string, level: number): Promise<string> {
    const L = LEVELS[Math.max(0, Math.min(LEVELS.length - 1, level - 1))]!;
    const a = await this.run([`setoption name Skill Level value ${L.skill}`, `position fen ${fen}`, `go depth ${L.depth} movetime ${L.ms}`]);
    return a.best;
  }

  /** Drop queued searches (e.g. when leaving a screen). The running one finishes on its own. */
  clear(): void { this.queue.splice(0).forEach((j) => j.reject(new Error("cancelled"))); }
}

export const engine = new Engine();

/** Score in pawns for the side to move, with mates as ±(20 - distance/10). */
export function pawns(l: Line | undefined): number {
  if (!l) return 0;
  if (l.mate !== null) return l.mate > 0 ? 20 - l.mate / 10 : -20 - l.mate / 10;
  return (l.cp ?? 0) / 100;
}
