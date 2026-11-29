import type { Visual, VisualAnswer } from "../../types";
import { Bars, Grid, NumberLine, Shade } from "./MathTools";
import { Circuit, Lab } from "./ScienceTools";

/** Renders the interactive tool for a question. `reveal` overlays the correct answer (after the last try). */
export function VisualTool({ v, value, onChange, locked, reveal }: { v: Visual; value: VisualAnswer | undefined; onChange: (a: VisualAnswer) => void; locked: boolean; reveal: boolean }) {
  switch (v.kind) {
    case "numberline": return <NumberLine v={v} value={value} onChange={onChange} locked={locked} reveal={reveal} />;
    case "grid": return <Grid v={v} value={value} onChange={onChange} locked={locked} reveal={reveal} />;
    case "shade": return <Shade v={v} value={value} onChange={onChange} locked={locked} reveal={reveal} />;
    case "bars": return <Bars v={v} value={value} onChange={onChange} locked={locked} reveal={reveal} />;
    case "circuit": return <Circuit v={v} value={value} onChange={onChange} locked={locked} reveal={reveal} />;
    case "lab": return <Lab sim={v.sim} />;
  }
}
