// Adventure map (top of Topics): an illustrated world where every topic is a spot on a trail.
// Rules live in mapmodel.ts; this file draws the world and the "what's next" panel.
import { memo, useEffect, useRef, useState, type KeyboardEvent } from "react";
import { unseen } from "../bank";
import { LEVEL_NAME } from "../content";
import { IcFwd } from "../icons";
import { LEARN } from "../learn";
import { practiseSkill, regionBoss, startRegionBoss } from "../logic";
import {
  BOSS_SPOT, CHESS_TRACKS, CHESS_Y, MAP_H, MAP_W, REGION, REGIONS, SPOTS, TIER_NAME,
  storyKey, unseenStories, type MapNode, type NodeState, type RegionId, type Tier,
} from "../mapmodel";
import { FRESH_NODES, progressOf } from "../progress";
import { S, prof, render, saveProfileSoon } from "../store";
import type { Subject } from "../types";

const STATE_TEXT: Record<NodeState, string> = { locked: "Locked", open: "Open", bronze: "Bronze medal", silver: "Silver medal", gold: "Gold medal" };
const nodeStateText = (n: MapNode): string =>
  n.kind === "boss" ? (n.state === "locked" ? "Sleeping" : n.state === "gold" ? "Defeated" : "Awake") : n.kind === "chess" && n.state !== "locked" && n.state !== "open" ? "Reached" : STATE_TEXT[n.state];

const star = (r: number) => {
  const pts: string[] = [];
  for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + (i * Math.PI) / 5, rr = i % 2 ? r * 0.45 : r; pts.push(`${(rr * Math.cos(a)).toFixed(1)},${(rr * Math.sin(a)).toFixed(1)}`); }
  return pts.join(" ");
};

/* ---------- scenery (static art, drawn once) ---------- */
const TREES: [number, number, number][] = [[815, 430, 1], [930, 520, 0.9], [1010, 525, 1.1], [1080, 495, 1], [1090, 285, 0.9], [1060, 205, 1], [1055, 120, 0.85], [845, 140, 0.9], [818, 300, 1], [935, 300, 0.8], [1085, 420, 0.8]];
const WAVES: [number, number][] = [[600, 95], [655, 335], [545, 250], [760, 500], [440, 420], [630, 520], [770, 255]];

const Scenery = memo(function Scenery() {
  const islands = Object.entries(SPOTS).filter(([id]) => id.startsWith("s-"));
  return (
    <g aria-hidden="true">
      <rect x="0" y="0" width={MAP_W} height={MAP_H} className="wm-sky" />
      {/* Science Archipelago: the sea */}
      <path d="M425 0 C405 80 440 160 420 240 S440 400 415 560 L805 560 C820 480 790 400 810 320 S795 120 812 0 Z" className="wm-sea" />
      {WAVES.map(([x, y]) => <path key={`${x}-${y}`} d={`M${x} ${y} q7 -6 14 0 t14 0`} className="wm-wave" />)}
      {/* Number Mountains */}
      <path d="M-10 300 L90 200 L170 260 L250 160 L330 230 L420 170 L440 480 L-10 480 Z" className="wm-mtn-far" />
      <path d="M-10 480 L-10 200 L60 130 L100 170 L150 90 L190 130 L285 50 L335 140 L372 118 L440 480 Z" className="wm-mtn" />
      <path d="M285 50 L259 72 L268 68 L276 76 L284 68 L292 74 L297 72 Z M150 90 L136 112 L144 107 L152 115 L160 107 L172 112 Z M60 130 L41 149 L49 144 L57 152 L65 144 L79 149 Z" className="wm-snow" />
      <path d="M-10 470 C80 455 200 482 300 466 S410 470 432 476 L432 570 L-10 570 Z" className="wm-land" />
      <path d="M402 486 L446 490" className="wm-bridge" />
      {/* islands */}
      {islands.map(([id, s]) => {
        const big = !s.anchor;
        return <g key={id}><ellipse cx={s.x} cy={s.y + 8} rx={big ? 46 : 36} ry={big ? 21 : 17} className="wm-sandy" /><ellipse cx={s.x} cy={s.y + 3} rx={big ? 37 : 28} ry={big ? 14 : 11} className="wm-grass" /></g>;
      })}
      <g><ellipse cx={BOSS_SPOT.science.x} cy={BOSS_SPOT.science.y + 10} rx="44" ry="20" className="wm-sandy" /><ellipse cx={BOSS_SPOT.science.x} cy={BOSS_SPOT.science.y + 5} rx="34" ry="13" className="wm-grass" /></g>
      {/* Word Forest */}
      <path d="M800 570 L800 120 C860 92 960 72 1120 108 L1120 570 Z" className="wm-floor" />
      {TREES.map(([x, y, s]) => (
        <g key={`${x}-${y}`} transform={`translate(${x} ${y}) scale(${s})`}>
          <rect x="-3.5" y="4" width="7" height="16" rx="2" className="wm-trunk" />
          <circle cx="0" cy="-6" r="17" className="wm-tree" /><circle cx="-8" cy="2" r="10" className="wm-tree2" /><circle cx="9" cy="0" r="9" className="wm-tree2" />
        </g>
      ))}
      {/* Chess Castle */}
      <path d="M1108 570 L1108 232 C1180 205 1330 205 1410 232 L1410 570 Z" className="wm-hill" />
      <g className="wm-castle">
        <rect x="1195" y="120" width="120" height="92" />
        <rect x="1178" y="92" width="34" height="120" /><rect x="1298" y="92" width="34" height="120" /><rect x="1236" y="78" width="38" height="50" />
        {[1178, 1190, 1202].map((x) => <rect key={x} x={x} y="82" width="8" height="12" />)}
        {[1298, 1310, 1322].map((x) => <rect key={x} x={x} y="82" width="8" height="12" />)}
        {[1236, 1251, 1266].map((x) => <rect key={x} x={x} y="68" width="8" height="12" />)}
        {[1209, 1222, 1280, 1293].map((x) => <rect key={x} x={x} y="110" width="8" height="12" />)}
      </g>
      <path d="M1240 212 L1240 190 A15 15 0 0 1 1270 190 L1270 212 Z M1189 120 h12 v18 h-12 Z M1309 120 h12 v18 h-12 Z M1249 92 h12 v16 h-12 Z" className="wm-gate" />
      <path d="M1195 92 V60 M1315 92 V60 M1255 68 V40" className="wm-pole" />
      <path d="M1195 60 L1215 66 L1195 72 Z M1315 60 L1335 66 L1315 72 Z M1255 40 L1277 47 L1255 54 Z" className="wm-flag" />
      {CHESS_TRACKS.map((t) => <path key={t.id} d={`M${t.x} ${CHESS_Y[3]! - 22} L${t.x === 1255 ? 1255 : t.x < 1255 ? 1242 : 1268} 214`} className="wm-trail" />)}
      {CHESS_TRACKS.map((t) => <text key={t.id} x={t.x} y="530" className="wm-track">{t.name}</text>)}
      {/* region names */}
      {REGIONS.map((r) => <text key={r.id} x={(r.x0 + r.x1) / 2} y="32" className="wm-title" style={{ fill: r.color }}>{r.name}</text>)}
    </g>
  );
});

/* ---------- nodes ---------- */
const Lock = () => <g className="wm-ico"><rect x="-7" y="-2" width="14" height="11" rx="2.5" /><path d="M-4.5 -2 V-5.5 a4.5 4.5 0 0 1 9 0 V-2" className="wm-shackle" /></g>;

function NodeIcon({ n }: { n: MapNode }) {
  if (n.kind === "chess") return <text className="wm-num" y="5.5" style={{ fontSize: n.short.length > 3 ? 12 : 15 }}>{n.short}</text>;
  if (n.kind === "boss") {
    if (n.state === "locked") return <Lock />;
    if (n.state === "gold") return <path d="M-11 5 L-12 -7 L-5 -1 L0 -10 L5 -1 L12 -7 L11 5 Z" className="wm-crown" />;
    return <g><circle cx="-6" cy="-2" r="3.6" className="wm-eye" /><circle cx="6" cy="-2" r="3.6" className="wm-eye" /><circle cx="-5.4" cy="-1.4" r="1.6" className="wm-pupil" /><circle cx="6.6" cy="-1.4" r="1.6" className="wm-pupil" /><path d="M-7 7 L-4 4 L-1 7 L2 4 L5 7" className="wm-teeth" /></g>;
  }
  if (n.state === "locked") return <Lock />;
  if (n.state === "open") return <circle r={n.kind === "stretch" ? 4.5 : 6} className="wm-dot" />;
  return <polygon points={star(n.kind === "stretch" ? 8 : 10)} className="wm-star" />;
}

function Node({ n, sel, fresh, onPick }: { n: MapNode; sel: boolean; fresh: boolean; onPick: (id: string) => void }) {
  const r = n.kind === "boss" ? 25 : n.kind === "stretch" ? 16 : 20;
  const key = (e: KeyboardEvent) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); onPick(n.id); } };
  return (
    <g className={`wm-node st-${n.state} k-${n.kind}${sel ? " sel" : ""}${fresh ? " fresh" : ""}`} transform={`translate(${n.x} ${n.y})`} style={{ ["--rc" as string]: REGION[n.region].color }}
      role="button" tabIndex={0} aria-pressed={sel} aria-label={`${n.name}${n.kind === "stretch" ? " (stretch)" : ""}: ${nodeStateText(n)}`} onClick={() => onPick(n.id)} onKeyDown={key}>
      <circle r={r + 11} className="wm-hit" />
      {n.kind === "boss" ? <path d={`M-19 -14 L-23 -${r + 9} L-9 -21 Z M19 -14 L23 -${r + 9} L9 -21 Z`} className="wm-horn" /> : null}
      {fresh ? <circle r={r + 2} className="wm-burst" /> : null}
      <circle r={r} className="wm-disc" />
      <NodeIcon n={n} />
      {n.kind !== "chess" ? <text y={r + 20} className="wm-lbl">{n.short}</text> : null}
    </g>
  );
}

/* ---------- side panel ---------- */
const openLearn = (learn: typeof S.learn) => { S.view = "learn"; S.learn = learn; render(); window.scrollTo(0, 0); };

function Medal({ n }: { n: MapNode }) {
  const t = n.state;
  if (t === "locked" || t === "open") return <span className={`chip ${t === "locked" ? "" : "ok"}`}>{nodeStateText(n)}</span>;
  return <span className={`chip medal-${t}`}>{n.kind === "boss" ? "Defeated" : n.kind === "chess" ? `Reached · ${TIER_NAME[t as Tier]}` : TIER_NAME[t as Tier] + " medal"}</span>;
}

function Panel({ n, regionNeed, closed }: { n: MapNode; regionNeed: string; closed: boolean }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => { ref.current?.scrollIntoView({ block: "nearest" }); }, [n.id]);
  const reg = REGION[n.region];
  const lessons = n.skillId ? LEARN.bySkill[n.skillId] || [] : [];
  const core = lessons.find((l) => l.level === "core") || lessons[0];
  const waiting = n.skillId ? unseen((x) => x.skillId === n.skillId && !x.boss).length : 0;
  const subj = n.region as Subject;
  const boss = n.kind === "boss" ? regionBoss(subj) : null;
  if (closed) return (
    <div ref={ref} className="wm-panel stack" style={{ ["--c" as string]: reg.color }} aria-live="polite">
      <div className="row" style={{ gap: 8 }}><span className="label">Still in the clouds</span><span className="spacer" /><span className="chip">Locked</span></div>
      <h3>{reg.name}</h3>
      <p className="small">{regionNeed}</p>
    </div>
  );
  return (
    <div ref={ref} className="wm-panel stack" style={{ ["--c" as string]: reg.color }} aria-live="polite">
      <div className="row" style={{ gap: 8 }}>
        <span className="label">{reg.name}</span><span className="spacer" /><Medal n={n} />
      </div>
      <h3>{n.name}{n.kind === "stretch" ? <span className="chip" style={{ marginLeft: 8 }}>stretch</span> : null}</h3>
      {n.level !== undefined && n.state !== "locked" ? (
        <div className="row" style={{ gap: 10 }}>
          <span className="small">{LEVEL_NAME[Math.round(n.level)]} level · <span className="mono">{n.level.toFixed(1)}/5</span></span>
          <span className="meter" style={{ flex: 1, minWidth: 80, maxWidth: 220 }}><i style={{ width: ((n.level - 1) / 4) * 100 + "%" }}></i></span>
        </div>
      ) : null}
      <p className="small">{n.progress || regionNeed}</p>
      <div className="row">
        {n.skillId ? (
          <>
            <button className="btn small primary" disabled={n.state === "locked" || !waiting} onClick={() => practiseSkill(n.skillId!)}>{n.state === "locked" ? "Locked for now" : waiting ? "Practise" : "All done this week"}</button>
            {core ? <button className="btn small" onClick={() => openLearn({ tab: subj, lesson: core.id })}>Lesson <IcFwd /></button> : null}
          </>
        ) : null}
        {boss ? (
          <>
            <button className="btn small mark" disabled={n.state === "locked" || !boss.ok} onClick={() => startRegionBoss(subj)}>Fight the boss · 3× XP</button>
            {n.state !== "locked" && !boss.ok ? <span className="small muted">{boss.why}</span> : null}
          </>
        ) : null}
        {n.kind === "chess" ? (
          <button className="btn small primary" onClick={() => openLearn({ tab: "chess", ctab: n.id.startsWith("c-crs") ? "course" : "puzzles" })}>
            {n.id.startsWith("c-crs") ? "Open the course" : n.id.startsWith("c-rat") ? "Rated puzzles" : "Chess puzzles"} <IcFwd />
          </button>
        ) : null}
      </div>
    </div>
  );
}

/* ---------- the map ---------- */
let lastMode: "map" | "list" = "map";

export function WorldMap() {
  const p = prof();
  const { map } = progressOf(p);
  const [sel, setSel] = useState<string | null>(null);
  const [mode, setMode] = useState<"map" | "list">(lastMode);
  // Medals won since the map was last shown play their animation once.
  const [fresh] = useState(() => new Set(FRESH_NODES));
  useEffect(() => { FRESH_NODES.clear(); }, []);
  lastMode = mode;

  const kid = S.role === "kid";
  const story = kid && p.map ? unseenStories(map, p.map.seen)[0] : undefined;
  const readStory = (id: RegionId) => { p.map!.seen.push(storyKey(id)); saveProfileSoon(); render(); };
  const pick = (id: string) => setSel(sel === id ? null : id);
  const byId: Record<string, MapNode> = Object.fromEntries(map.nodes.map((n) => [n.id, n]));
  // Spots in regions that are still closed stay hidden under the clouds on the map (the list shows them).
  const shown = map.nodes.filter((n) => map.regions[n.region].open);
  const cur = sel ? byId[sel] : undefined;
  const panel = cur ? <Panel n={cur} regionNeed={map.regions[cur.region].need} closed={!map.regions[cur.region].open} /> : null;
  const medals = REGIONS.reduce((a, r) => a + map.regions[r.id].medals, 0), total = REGIONS.reduce((a, r) => a + map.regions[r.id].total, 0);

  return (
    <section className="card stack wm-card" aria-labelledby="wm-h">
      <div className="row">
        <div style={{ minWidth: 0 }}><span className="label">Adventure map</span><h2 id="wm-h">Your world · <span className="mono">{medals}</span> of {total} medals</h2></div>
        <span className="spacer" />
        <div className="subtabs" role="group" aria-label="Show the map as">
          <button aria-pressed={mode === "map"} onClick={() => setMode("map")}>Map</button>
          <button aria-pressed={mode === "list"} onClick={() => setMode("list")}>List</button>
        </div>
      </div>

      {story ? (
        <div className="wm-story" style={{ ["--c" as string]: story.color }}>
          <div className="stack" style={{ gap: 4, flex: 1, minWidth: 0 }}><span className="label">New on the map · {story.name}</span><p>{story.story}</p></div>
          <button className="btn small primary" onClick={() => readStory(story.id)}>Let's go!</button>
        </div>
      ) : null}

      {mode === "map" ? (
        <>
          <div className="wm-scroll" tabIndex={-1}>
            <svg className="wm" viewBox={`0 0 ${MAP_W} ${MAP_H}`} role="group" aria-label="Adventure map. Each spot is a topic; choose one to see its medal and what's next.">
              <Scenery />
              <g aria-hidden="true">
                {shown.filter((n) => n.from && byId[n.from]).map((n) => {
                  const a = byId[n.from!]!;
                  return <path key={"t" + n.id} d={`M${a.x} ${a.y} L${n.x} ${n.y}`} className={`wm-trail${n.kind === "stretch" ? " side" : ""}${n.region === "science" && n.kind !== "chess" ? " plank" : ""}${n.state === "locked" ? " dim" : ""}`} />;
                })}
              </g>
              {shown.map((n) => <Node key={n.id} n={n} sel={sel === n.id} fresh={fresh.has(n.id)} onPick={pick} />)}
              {REGIONS.filter((r) => !map.regions[r.id].open).map((r) => {
                // A region still in the clouds is one button: it shows what opens it.
                const first = map.nodes.find((n) => n.region === r.id)!, cx = (r.x0 + r.x1) / 2;
                const key = (e: KeyboardEvent) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); pick(first.id); } };
                return (
                  <g key={r.id} className={`wm-fog${cur?.region === r.id ? " sel" : ""}`} role="button" tabIndex={0} aria-pressed={cur?.region === r.id}
                    aria-label={`${r.name}: still in the clouds. ${map.regions[r.id].need}`} onClick={() => pick(first.id)} onKeyDown={key}>
                    <rect x={r.x0} y="46" width={r.x1 - r.x0} height={MAP_H - 46} className="wm-fogbg" />
                    {[[cx - 60, 200, 1], [cx + 50, 380, 0.8], [cx - 30, 470, 0.7]].map(([x, y, s]) => (
                      <path key={`${x}-${y}`} d="M-40 10 a18 18 0 0 1 6 -30 a24 24 0 0 1 44 -6 a16 16 0 0 1 28 10 a14 14 0 0 1 2 26 Z" className="wm-cloud" transform={`translate(${x} ${y}) scale(${s})`} />
                    ))}
                    <g transform={`translate(${cx} 270) scale(1.8)`}><Lock /></g>
                    <text x={cx} y="318" className="wm-fogtxt">Still in the clouds</text>
                    <text x={cx} y="344" className="wm-fogsub">Tap to see how to open it</text>
                  </g>
                );
              })}
            </svg>
          </div>
          {panel}
        </>
      ) : (
        <div className="stack" style={{ gap: 16 }}>
          {REGIONS.map((r) => {
            const rs = map.regions[r.id], nodes = map.nodes.filter((n) => n.region === r.id);
            return (
              <div key={r.id} className="stack" style={{ gap: 8, ["--c" as string]: r.color }}>
                <div className="row" style={{ gap: 8 }}><h3 style={{ color: r.color }}>{r.name}</h3><span className="chip mono">{rs.medals}/{rs.total} medals</span>{rs.open ? null : <span className="chip">Locked</span>}</div>
                {rs.open ? null : <p className="small muted">{rs.need}</p>}
                <div className="wm-list">
                  {nodes.map((n) => (
                    <button key={n.id} className={`wm-item st-${n.state}`} aria-pressed={sel === n.id} onClick={() => pick(n.id)}>
                      <span className={`wm-pip st-${n.state}`} aria-hidden="true" />
                      <span className="wm-item-t">{n.kind === "chess" ? n.name : n.kind === "boss" ? "Region boss" : n.name}</span>
                      <span className="small muted">{nodeStateText(n)}</span>
                    </button>
                  ))}
                </div>
                {cur && cur.region === r.id ? panel : null}
              </div>
            );
          })}
        </div>
      )}
      <p className="small muted">Medals: bronze at level 2.5, silver at 3.5, gold at 4.5. Get bronze on every main topic in a region to wake its boss.</p>
    </section>
  );
}

/** Today page: a nudge when a region opened and its story hasn't been read. */
export function MapNews({ onOpen }: { onOpen: () => void }) {
  const p = prof();
  if (S.role !== "kid" || !p.map) return null;
  const s = unseenStories(progressOf(p).map, p.map.seen)[0];
  if (!s) return null;
  return <div className="notice row"><span><strong>New on your Adventure map:</strong> {s.name} is open!</span><span className="spacer"></span><button className="btn primary" onClick={onOpen}>See the map</button></div>;
}
