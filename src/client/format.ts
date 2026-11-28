// Markdown-ish rendering for problem text, solutions and coach notes. Input is always escaped
// first, so the output only contains the tags produced here; it is safe for dangerouslySetInnerHTML.

export const esc = (s: unknown): string =>
  String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

export function inline(s: unknown): string {
  return esc(s)
    .replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>")
    .replace(/(^|[^*\w])\*(?!\s)(.+?)\*(?!\w)/g, "$1<em>$2</em>")
    .replace(/`([^`]+)`/g, "<code>$1</code>");
}

export function md(src: unknown): string {
  const L = String(src || "").replace(/\r/g, "").split("\n");
  let out = "", i = 0;
  const isRow = (l: string) => /^\s*\|.*\|\s*$/.test(l);
  while (i < L.length) {
    const l = L[i]!;
    if (!l.trim()) { i++; continue; }
    if (isRow(l)) {
      const rows: string[] = [];
      while (i < L.length && isRow(L[i]!)) rows.push(L[i++]!);
      const cells = (r: string) => r.trim().replace(/^\||\|$/g, "").split("|").map((c) => c.trim());
      const body = rows.filter((r) => !/^\s*\|?[\s:|-]+\|?\s*$/.test(r));
      out += '<div class="tbl"><table>' + body.map((r, k) => "<tr>" + cells(r).map((c) => (k === 0 ? "<th>" + inline(c) + "</th>" : "<td>" + inline(c) + "</td>")).join("") + "</tr>").join("") + "</table></div>";
      continue;
    }
    if (/^\s*>\s?/.test(l)) {
      const q: string[] = [];
      while (i < L.length && /^\s*>\s?/.test(L[i]!)) q.push(L[i++]!.replace(/^\s*>\s?/, ""));
      out += '<div class="passage">' + md(q.join("\n")) + "</div>";
      continue;
    }
    if (/^\s*[-*•]\s+/.test(l)) {
      const it: string[] = [];
      while (i < L.length && /^\s*[-*•]\s+/.test(L[i]!)) it.push(L[i++]!.replace(/^\s*[-*•]\s+/, ""));
      out += "<ul>" + it.map((x) => "<li>" + inline(x) + "</li>").join("") + "</ul>";
      continue;
    }
    if (/^\s*\d+[.)]\s+/.test(l)) {
      const it: string[] = [];
      while (i < L.length && /^\s*\d+[.)]\s+/.test(L[i]!)) it.push(L[i++]!.replace(/^\s*\d+[.)]\s+/, ""));
      out += "<ol>" + it.map((x) => "<li>" + inline(x) + "</li>").join("") + "</ol>";
      continue;
    }
    if (/^\s*#{1,4}\s+/.test(l)) { out += "<h4>" + inline(l.replace(/^\s*#{1,4}\s+/, "")) + "</h4>"; i++; continue; }
    const p: string[] = [];
    while (i < L.length && L[i]!.trim() && !isRow(L[i]!) && !/^\s*([-*•]|\d+[.)]|#{1,4}|>)\s?/.test(L[i]!)) p.push(L[i++]!);
    if (!p.length) p.push(L[i++]!);
    out += "<p>" + p.map(inline).join("<br>") + "</p>";
  }
  return out;
}
