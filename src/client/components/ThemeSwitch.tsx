import { useState } from "react";
import { IcMoon, IcSun, IcSystem } from "../icons";
import { getTheme, setTheme, type ThemeChoice } from "../theme";

const OPTS: { id: ThemeChoice; label: string; Icon: () => JSX.Element }[] = [
  { id: "light", label: "Light", Icon: IcSun }, { id: "dark", label: "Dark", Icon: IcMoon }, { id: "system", label: "Auto", Icon: IcSystem },
];

/** Segmented Light / Dark / Auto control. */
export function ThemeSwitch({ compact }: { compact?: boolean }) {
  const [t, setT] = useState<ThemeChoice>(getTheme());
  return (
    <div className={`seg ${compact ? "compact" : ""}`} role="radiogroup" aria-label="Colour theme">
      {OPTS.map(({ id, label, Icon }) => (
        <button key={id} type="button" role="radio" aria-checked={t === id} title={label}
          onClick={() => { setTheme(id); setT(id); }}>
          <Icon />{compact ? <span className="sr-only">{label}</span> : <span>{label}</span>}
        </button>
      ))}
    </div>
  );
}
