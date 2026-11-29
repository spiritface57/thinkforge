// Light / dark / system theme. The choice is a per-device convenience, so it lives in localStorage.
export type ThemeChoice = "system" | "light" | "dark";
const KEY = "tf-theme";

export function getTheme(): ThemeChoice {
  try { const v = localStorage.getItem(KEY); if (v === "light" || v === "dark") return v; } catch { /* storage blocked */ }
  return "system";
}

const isDark = (t: ThemeChoice) => t === "dark" || (t === "system" && window.matchMedia("(prefers-color-scheme: dark)").matches);

export function applyTheme(t: ThemeChoice = getTheme()): void {
  const root = document.documentElement;
  if (t === "system") root.removeAttribute("data-theme"); else root.setAttribute("data-theme", t);
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute("content", isDark(t) ? "#0C1530" : "#FFFFFF");
}

export function setTheme(t: ThemeChoice): void {
  try { if (t === "system") localStorage.removeItem(KEY); else localStorage.setItem(KEY, t); } catch { /* storage blocked */ }
  applyTheme(t);
}

/** Follow the OS setting live while on "system". */
export function watchSystemTheme(onChange: () => void): void {
  window.matchMedia("(prefers-color-scheme: dark)").addEventListener("change", () => { if (getTheme() === "system") { applyTheme("system"); onChange(); } });
}
