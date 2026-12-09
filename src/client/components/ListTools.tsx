// One toolbar for every list: a search box, compact filter selects, a sort select, the "12 of 40" count and a Reset link.
// useListState remembers each list's choices in localStorage ("tf-list:<key>"), so a list looks the same on the next visit.
import { useState } from "react";
import { differsFrom, restoreListState, type Dir } from "../listutil";

/** [value, label] pairs for a select. */
export type Options = readonly (readonly [string, string])[];
type Base = { q: string; sort: string } & Record<string, string>;
type Patch<D> = { [K in keyof D]?: D[K] };

export interface ListState<D extends Base> {
  /** Current values (stored values that are no longer allowed fall back to the defaults). */
  s: D;
  set: (patch: Patch<D>) => void;
  reset: () => void;
  /** Something differs from the defaults. */
  dirty: boolean;
  /** How many items to show (pagination); goes back to one page whenever a value changes. */
  limit: number;
  more: () => void;
  filters: FilterDef<D>[];
  sort: Options;
}

export interface ListOptions<D> {
  /**
   * Filter selects; a stored value that is not one of a filter's options falls back to the default.
   * Pass a function when one filter's options depend on another value (e.g. topics of the chosen subject).
   */
  filters?: FilterDef<D>[] | ((s: D) => FilterDef<D>[]);
  /** Sort choices (same fallback). */
  sort?: Options;
  /** Page size for "Show more" (no paging when left out). */
  page?: number;
  /** Items added by "Show more" (defaults to the page size). */
  step?: number;
  /** Toolbar hidden (tiny list): always use the defaults. */
  off?: boolean;
}

const storeKey = (key: string) => "tf-list:" + key;
function load(key: string): unknown {
  try { const raw = localStorage.getItem(storeKey(key)); return raw ? (JSON.parse(raw) as unknown) : null; } catch { return null; }
}
function save(key: string, v: Record<string, string> | null): void {
  try { if (v) localStorage.setItem(storeKey(key), JSON.stringify(v)); else localStorage.removeItem(storeKey(key)); } catch { /* storage blocked */ }
}

/** Search, filter and sort state for one list, remembered per `key`. `defaults` must reproduce the list's usual order. */
export function useListState<F extends Record<string, string>>(key: string, defaults: Base & F, opts: ListOptions<Base & F> = {}): ListState<Base & F> {
  type D = Base & F;
  const page = opts.page ?? Number.POSITIVE_INFINITY;
  const [raw, setRaw] = useState<{ key: string; v: D }>(() => ({ key, v: restoreListState(defaults, load(key)) }));
  const [limit, setLimit] = useState(page);
  // A different key (e.g. another subject) loads that list's own saved state.
  const cur = raw.key === key ? raw.v : restoreListState(defaults, load(key));
  if (raw.key !== key) { setRaw({ key, v: cur }); setLimit(page); }
  const filters = typeof opts.filters === "function" ? opts.filters(restoreListState(defaults, cur)) : opts.filters || [], sort = opts.sort || [];
  const allowed: { [K in keyof D]?: readonly string[] } = {};
  for (const f of filters) allowed[f.id] = f.options.map(([v]) => v);
  if (sort.length) allowed.sort = sort.map(([v]) => v);
  const s = opts.off ? defaults : restoreListState(defaults, cur, allowed);
  const write = (v: D) => { setRaw({ key, v }); setLimit(page); save(key, differsFrom(v, defaults) ? v : null); };
  return {
    s,
    set: (patch) => write({ ...s, ...patch }),
    reset: () => write({ ...defaults }),
    dirty: !opts.off && differsFrom(s, defaults),
    limit,
    more: () => setLimit(limit + (opts.step ?? page)),
    filters, sort,
  };
}

export interface FilterDef<D> { id: Exclude<keyof D & string, "q" | "sort">; label: string; options: Options }

/** Shown count: "All 12" or "5 of 12". */
const countText = (shown: number, total: number) => (shown === total ? (total === 1 ? "1 item" : `All ${total}`) : `${shown} of ${total}`);

export function ListTools<D extends Base>({ state, label, search, shown, total }: {
  /** From useListState (holds the filters and sort choices too). */
  state: ListState<D>;
  /** What the list is, for screen readers ("My problems"). */
  label: string;
  /** Search placeholder; leave out for tiny lists (no search box). */
  search?: string;
  /** Items that match (before paging) and items in the whole list. */
  shown: number;
  total: number;
}) {
  const { s, set, reset, dirty, filters, sort } = state;
  return (
    <div className="list-tools" role="group" aria-label={`${label}: search, filter and sort`}>
      {search !== undefined ? (
        <input type="search" aria-label={`Search ${label}`} placeholder={search} value={s.q} maxLength={80}
          onChange={(e) => set({ q: e.target.value } as Patch<D>)} onKeyDown={(e) => { if (e.key === "Escape" && s.q) { e.preventDefault(); set({ q: "" } as Patch<D>); } }} />
      ) : null}
      {filters.filter((f) => f.options.length > 1).map((f) => (
        <select key={f.id} aria-label={f.label} title={f.label} value={s[f.id]} className={s[f.id] !== f.options[0]![0] ? "on" : undefined}
          onChange={(e) => set({ [f.id]: e.target.value } as Patch<D>)}>
          {f.options.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
        </select>
      ))}
      {sort.length > 1 ? (
        <label className="lt-sort"><span className="small muted" aria-hidden="true">Sort</span>
          <select aria-label="Sort" value={s.sort} onChange={(e) => set({ sort: e.target.value } as Patch<D>)}>
            {sort.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
          </select></label>
      ) : null}
      <span className="lt-meta">
        <span className="small muted mono" aria-live="polite" aria-atomic="true">{countText(shown, total)}</span>
        {dirty ? <button type="button" className="linkbtn small" onClick={reset}>Reset</button> : null}
      </span>
    </div>
  );
}

/** Empty state when the filters hide everything. */
export function NoMatch({ state, card = true }: { state: Pick<ListState<Base>, "reset">; card?: boolean }) {
  return (
    <div className={`${card ? "card " : ""}row lt-empty`}>
      <span>Nothing matches.</span>
      <button type="button" className="btn small" onClick={state.reset}>Reset filters</button>
    </div>
  );
}

/** "Show more" for a paged list (nothing when everything is shown). */
export function ShowMore({ state, shown }: { state: Pick<ListState<Base>, "limit" | "more">; shown: number }) {
  if (shown <= state.limit) return null;
  return <div className="row"><button type="button" className="btn" onClick={state.more}>Show more</button><span className="small muted">{Math.min(state.limit, shown)} of {shown} shown</span></div>;
}

/** All option first, then the rest: `withAll("All subjects", [["math", "Math"]])`. */
export const withAll = (allLabel: string, rest: Options): Options => [["all", allLabel], ...rest];

/* ---------------- sortable tables ---------------- */
export interface SortCol { id: string; label: string; /** Short visible text (the full label is read out). */ short?: string; /** Direction on the first click. */ first?: Dir; className?: string }
export interface TableSort { col: string; dir: Dir; toggle: (c: SortCol) => void; isDefault: boolean; reset: () => void }

/** Column sort for a small table; `col`/`dir` start at the table's usual ranking. Not remembered between visits. */
export function useTableSort(col: string, dir: Dir = "asc"): TableSort {
  const [v, setV] = useState({ col, dir });
  return {
    ...v,
    toggle: (c) => setV(v.col === c.id ? { col: c.id, dir: v.dir === "asc" ? "desc" : "asc" } : { col: c.id, dir: c.first || "asc" }),
    isDefault: v.col === col && v.dir === dir,
    reset: () => setV({ col, dir }),
  };
}

/** A header row of sort buttons; each cell is a columnheader with aria-sort. Put it inside an element with role="table". */
export function SortHeader({ cols, sort, className = "sort-head" }: { cols: SortCol[]; sort: TableSort; className?: string }) {
  return (
    <div role="row" className={className}>
      {cols.map((c) => {
        const on = sort.col === c.id;
        return (
          <span key={c.id} role="columnheader" className={c.className} aria-sort={on ? (sort.dir === "asc" ? "ascending" : "descending") : "none"}>
            <button type="button" className="sort-btn" onClick={() => sort.toggle(c)} title={`Sort by ${c.label}`}>
              {c.short ? <><span aria-hidden="true">{c.short}</span><span className="sr-only">{c.label}</span></> : c.label}
              <span className="arrow" aria-hidden="true">{on ? (sort.dir === "asc" ? "▲" : "▼") : "↕"}</span>
            </button>
          </span>
        );
      })}
    </div>
  );
}
