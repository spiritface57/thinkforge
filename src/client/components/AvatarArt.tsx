// The composed avatar: a round friendly face built from a few simple shapes per item. Original art, drawn in code.
// Memoized on the outfit, so rendering many of them (header, menu, previews) stays cheap.
import { memo, useId, useMemo } from "react";
import type { AvatarConfig } from "../types";

const INK = "#1F2A44", HAIR = "#3A2A22", SHIRT = "#2F5BEA", W = 2.2;
const SKIN: Record<string, string> = { s1: "#FBE0CF", s2: "#F3C7A5", s3: "#E0A97E", s4: "#C68863", s5: "#9A6446", s6: "#6B4430" };
const BG: Record<string, string> = { sky: "#BFD7FF", mint: "#BDEBD6", sunset: "#FFD1B3", stripes: "#FFE6A8", dots: "#E4DCFF", peaks: "#D3E2FF", leaves: "#FFE2C7" };
const FRAME: Record<string, string> = { ring: "#FFFFFF", bronze: "#CD7F32", silver: "#B8C2CC", gold: "#F2B92B", champion: "#7A3FD1" };

const star = (cx: number, cy: number, r: number) => {
  const pts: string[] = [];
  for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + (i * Math.PI) / 5, rr = i % 2 ? r * 0.45 : r; pts.push(`${(cx + rr * Math.cos(a)).toFixed(1)},${(cy + rr * Math.sin(a)).toFixed(1)}`); }
  return pts.join(" ");
};

function Background({ id }: { id: string }) {
  const base = <rect x="0" y="0" width="100" height="100" fill={BG[id] || BG.sky} />;
  switch (id) {
    case "sunset": return <>{base}<circle cx="78" cy="24" r="12" fill="#FFB36B" /><rect y="60" width="100" height="40" fill="#FFB8C6" /></>;
    case "stripes": return <>{base}{[-60, -30, 0, 30, 60, 90].map((x) => <path key={x} d={`M${x} 100 L${x + 60} 0`} stroke="#FFCF66" strokeWidth="9" />)}</>;
    case "dots": return <>{base}{[[16, 20, "#FF8FA3"], [80, 18, "#7AA2FF"], [12, 62, "#3DCB9C"], [86, 58, "#FFD23F"], [30, 8, "#FFD23F"], [66, 6, "#3DCB9C"], [8, 40, "#7AA2FF"], [92, 38, "#FF8FA3"]].map(([x, y, c], i) => <circle key={i} cx={x} cy={y} r="4" fill={c as string} />)}</>;
    case "peaks": return <>{base}<path d="M-5 70 L22 34 L44 70 Z M40 72 L72 26 L105 72 Z" fill="#8FB0F5" /><path d="M22 34 L16 42 L22 40 L28 42 Z M72 26 L65 36 L72 33 L79 36 Z" fill="#FFFFFF" /></>;
    case "leaves": return <>{base}{[[14, 22, 30], [84, 20, -30], [12, 66, -20], [88, 64, 25], [34, 8, 60], [68, 8, -60]].map(([x, y, r], i) => <path key={i} d="M0 -7 C6 -3 6 3 0 7 C-6 3 -6 -3 0 -7 Z M0 -7 L0 7" fill="#F2A36B" stroke="#D97A3A" strokeWidth="1.2" transform={`translate(${x} ${y}) rotate(${r})`} />)}</>;
    default: return base;
  }
}

/** Hair parts behind the head (long styles). */
function HairBack({ id }: { id: string }) {
  if (id === "long") return <path d="M27 48 C26 30 37 23 50 23 C63 23 74 30 73 48 L75 76 C69 80 63 78 61 73 L61 52 L39 52 L39 73 C37 78 31 80 25 76 Z" fill={HAIR} />;
  if (id === "braids") return <>{[30, 70].map((x) => <g key={x} fill={HAIR}>{[54, 62, 70, 78].map((y) => <ellipse key={y} cx={x} cy={y} rx="4.6" ry="5" />)}<circle cx={x} cy={85} r="2.6" fill="#FF8FA3" /></g>)}</>;
  return null;
}

function HairFront({ id }: { id: string }) {
  const fringe = "M29 46 C28 30 38 24 50 24 C62 24 72 30 71 46 C66 38 58 34 50 35 C42 34 34 38 29 46 Z";
  switch (id) {
    case "short": case "braids": return <path d={fringe} fill={HAIR} />;
    case "long": return <path d="M29 46 C29 30 39 24 50 24 C61 24 71 30 71 46 C65 37 57 33 50 37 C43 33 35 37 29 46 Z" fill={HAIR} />;
    case "bun": return <><circle cx="50" cy="20" r="8" fill={HAIR} /><path d={fringe} fill={HAIR} /><rect x="45" y="25" width="10" height="3" rx="1.5" fill="#FF8FA3" /></>;
    case "curly": return <g fill={HAIR}>{[[31, 44, 6], [33, 35, 7], [40, 28, 7], [50, 25, 7.5], [60, 28, 7], [67, 35, 7], [69, 44, 6]].map(([x, y, r], i) => <circle key={i} cx={x} cy={y} r={r} />)}</g>;
    case "spiky": return <path d="M29 46 L29 31 L36 34 L37 22 L44 29 L50 17 L56 29 L63 22 L64 34 L71 31 L71 46 C65 38 57 35 50 36 C43 35 35 38 29 46 Z" fill={HAIR} />;
    default: return null;
  }
}

function Eyes({ id }: { id: string }) {
  const line = { stroke: INK, strokeWidth: W, strokeLinecap: "round" as const, fill: "none" };
  const dot = (x: number) => <g key={x}><circle cx={x} cy="48" r="2.7" fill={INK} /><circle cx={x + 0.9} cy="47" r="0.9" fill="#fff" /></g>;
  switch (id) {
    case "happy": return <><path d="M39 49 Q42 45 45 49" {...line} /><path d="M55 49 Q58 45 61 49" {...line} /></>;
    case "wide": return <>{[42, 58].map((x) => <g key={x}><circle cx={x} cy="48" r="4.3" fill="#fff" stroke={INK} strokeWidth="1.4" /><circle cx={x + 0.6} cy="48.6" r="2.2" fill={INK} /></g>)}</>;
    case "wink": return <>{dot(42)}<path d="M55 48 Q58 51 61 48" {...line} /></>;
    case "star": return <>{[42, 58].map((x) => <polygon key={x} points={star(x, 48, 4.4)} fill="#FFD23F" stroke={INK} strokeWidth="1.2" strokeLinejoin="round" />)}</>;
    default: return <>{dot(42)}{dot(58)}</>;
  }
}

function Hat({ id }: { id: string }) {
  switch (id) {
    case "cap": return <><path d="M28 40 C28 26 38 20 50 20 C62 20 72 26 72 40 Z" fill="#C8460F" /><path d="M60 40 L86 40 C86 44 82 46 76 46 L60 44 Z" fill="#A8390C" /><circle cx="50" cy="20.5" r="2.2" fill="#A8390C" /></>;
    case "toque": return <><path d="M27 41 C27 24 38 17 50 17 C62 17 73 24 73 41 Z" fill="#B3263E" /><path d="M36 22 L36 39 M50 17 L50 39 M64 22 L64 39" stroke="#D94A62" strokeWidth={W} /><rect x="25" y="36" width="50" height="9" rx="4.5" fill="#F5F8FD" /><circle cx="50" cy="15" r="6" fill="#F5F8FD" /></>;
    case "headphones": return <><path d="M26 50 C26 20 74 20 74 50" stroke="#14213D" strokeWidth="4" fill="none" strokeLinecap="round" /><rect x="20" y="42" width="10" height="17" rx="5" fill="#7A3FD1" /><rect x="70" y="42" width="10" height="17" rx="5" fill="#7A3FD1" /></>;
    case "glasses": return <g stroke={INK} strokeWidth={W} fill="none"><circle cx="42" cy="48" r="6.5" fill="rgba(255,255,255,.28)" /><circle cx="58" cy="48" r="6.5" fill="rgba(255,255,255,.28)" /><path d="M48.5 47 Q50 45.6 51.5 47 M35.5 47 L30 45 M64.5 47 L70 45" strokeLinecap="round" /></g>;
    case "wizard": return <><path d="M31 34 L52 1 L69 34 Z" fill="#7A3FD1" /><ellipse cx="50" cy="35" rx="25" ry="5" fill="#5E2DAE" /><polygon points={star(48, 22, 4)} fill="#FFD23F" /><circle cx="58" cy="13" r="1.6" fill="#FFD23F" /><circle cx="42" cy="30" r="1.3" fill="#FFD23F" /></>;
    case "crown": return <><path d="M32 33 L31 17 L40.5 25 L50 13 L59.5 25 L69 17 L68 33 Z" fill="#FFD23F" stroke="#C99A00" strokeWidth="1.4" strokeLinejoin="round" /><circle cx="50" cy="27" r="2.4" fill="#B3263E" /><circle cx="39.5" cy="29" r="1.8" fill="#2F5BEA" /><circle cx="60.5" cy="29" r="1.8" fill="#2F5BEA" /></>;
    case "chesscrown": return <><path d="M33 35 L35 20 L42 27 L50 19 L58 27 L65 20 L67 35 Z" fill="#14213D" stroke="#FFD23F" strokeWidth="1.8" strokeLinejoin="round" /><path d="M50 4 L50 17 M45.5 9 L54.5 9" stroke="#FFD23F" strokeWidth="3" strokeLinecap="round" /><rect x="33" y="31" width="34" height="4" fill="#FFD23F" /></>;
    case "astronaut": return <><circle cx="50" cy="48" r="29" fill="rgba(190,220,255,.22)" stroke="#E3E9F4" strokeWidth="6" /><path d="M32 36 Q38 26 48 24" stroke="#fff" strokeWidth="3" strokeLinecap="round" fill="none" opacity=".85" /><rect x="30" y="74" width="40" height="8" rx="4" fill="#E3E9F4" /><circle cx="50" cy="78" r="2" fill="#C8460F" /></>;
    default: return null;
  }
}

function Frame({ id }: { id: string }) {
  if (id === "none" || !FRAME[id]) return null;
  if (id === "ring") return <><circle cx="50" cy="50" r="48" fill="none" stroke="#FFFFFF" strokeWidth="4" /><circle cx="50" cy="50" r="49.2" fill="none" stroke="#9DAACB" strokeWidth="1.4" /></>;
  return (
    <>
      <circle cx="50" cy="50" r="47.5" fill="none" stroke={FRAME[id]} strokeWidth="5" />
      {id === "gold" ? <circle cx="50" cy="50" r="44.5" fill="none" stroke="#FFE28A" strokeWidth="1.4" /> : null}
      {id === "champion" ? [[50, 3], [97, 50], [50, 97], [3, 50]].map(([x, y]) => <polygon key={`${x}-${y}`} points={star(x!, y!, 5)} fill="#FFD23F" stroke="#7A3FD1" strokeWidth="1" />) : null}
    </>
  );
}

export const avatarKey = (a: AvatarConfig): string => `${a.skin}.${a.hair}.${a.eyes}.${a.hat}.${a.bg}.${a.frame}`;

function Art({ a, clip }: { a: AvatarConfig; clip: string }) {
  const skin = SKIN[a.skin] || SKIN.s3!;
  const helmet = a.hat === "astronaut";
  return (
    <>
      <defs><clipPath id={clip}><circle cx="50" cy="50" r="50" /></clipPath></defs>
      <g clipPath={`url(#${clip})`}>
        <Background id={a.bg} />
        {helmet ? null : <HairBack id={a.hair} />}
        <path d="M18 104 C18 82 33 74 50 74 C67 74 82 82 82 104 Z" fill={SHIRT} />
        <path d="M43 74 Q50 80 57 74" fill="none" stroke="#1E43BF" strokeWidth={W} strokeLinecap="round" />
        <rect x="44" y="62" width="12" height="13" rx="4" fill={skin} />
        <circle cx="29" cy="50" r="5" fill={skin} /><circle cx="71" cy="50" r="5" fill={skin} />
        <circle cx="50" cy="48" r="21" fill={skin} />
        <circle cx="38.5" cy="55.5" r="3.6" fill="#FF8FA3" opacity=".45" /><circle cx="61.5" cy="55.5" r="3.6" fill="#FF8FA3" opacity=".45" />
        <Eyes id={a.eyes} />
        <path d="M44 57.5 Q50 62.5 56 57.5" fill="none" stroke={INK} strokeWidth={W} strokeLinecap="round" />
        <HairFront id={a.hair} />
        <Hat id={a.hat} />
      </g>
      <Frame id={a.frame} />
    </>
  );
}

/** A composed avatar at `size` pixels. Give `label` when it is the only thing naming the person. */
export const Avatar = memo(function Avatar({ a, size, label }: { a: AvatarConfig; size: number; label?: string }) {
  const clip = "av" + useId().replace(/:/g, "");
  const key = avatarKey(a);
  const art = useMemo(() => <Art a={a} clip={clip} />, [key, clip]);
  return (
    <svg className="av" viewBox="0 0 100 100" width={size} height={size} role={label ? "img" : undefined} aria-label={label} aria-hidden={label ? undefined : true}>
      {art}
    </svg>
  );
}, (x, y) => x.size === y.size && x.label === y.label && avatarKey(x.a) === avatarKey(y.a));

/** Initial in a coloured circle, for people whose avatar we don't have. */
export function Initial({ name, size }: { name: string; size: number }) {
  return <span className="avatar" aria-hidden="true" style={{ width: size, height: size, fontSize: Math.round(size * 0.45) }}>{(name || "?").slice(0, 1).toUpperCase()}</span>;
}
