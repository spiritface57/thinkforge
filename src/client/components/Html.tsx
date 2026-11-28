import type { CSSProperties } from "react";
import { md } from "../format";

/** Renders md() output. md() escapes its input before adding its own tags. */
export function Prompt({ src }: { src: unknown }) {
  return <div className="prompt" dangerouslySetInnerHTML={{ __html: md(src) }} />;
}

/** Inline style with the --c colour variable used by blocks, meters and level bars. */
export const cvar = (c: string, extra: CSSProperties = {}): CSSProperties => ({ ["--c" as string]: c, ...extra });

export function LevelBar({ level, c }: { level: number; c: string }) {
  const n = Math.round(level);
  return (
    <span className="levelbar" style={cvar(c)} aria-label={`Level ${level.toFixed(1)} of 5`}>
      {[1, 2, 3, 4, 5].map((i) => <i key={i} className={i <= n ? "on" : ""} />)}
    </span>
  );
}

export function Loading({ children }: { children: React.ReactNode }) {
  return <div className="card loading"><div className="pulse"><i></i><i></i><i></i></div>{children}</div>;
}
