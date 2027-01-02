// The commits of a practice repository as a picture: oldest on the left, one row per branch, with the names of branches and tags beside their commit.
import { esc } from "../text.js";
export function graph(g, label) {
  const { s } = g, all = Object.values(s.commits), tips = [...new Set([s.branches.main ?? s.branches[s.head.branch], ...Object.values(s.branches), ...Object.values(s.tags), g.at(), ...Object.values(s.seen)].filter(Boolean))];
  const seen = new Set(tips.flatMap(t => [...g.past(t)])), list = all.filter(c => seen.has(c.id)).sort((a, b) => a.n - b.n);
  if (!list.length) return `<p class="pr-empty">${s.made ? "No commits yet." : "No repository yet."}</p>`;
  // A branch keeps a row of its own back to where it left another one.
  const row = new Map(); let rows = 0; for (const t of tips) { if (row.has(t)) continue; const r = rows++; for (let c = t; c && !row.has(c); c = s.commits[c].parents[0]) row.set(c, r); }
  for (const c of [...list].reverse()) if (!row.has(c.id)) { const r = rows++; for (let x = c.id; x && !row.has(x); x = s.commits[x].parents[0]) row.set(x, r); }
  const DX = 92, DY = 78, col = new Map(list.map((c, i) => [c.id, i])), x = id => 34 + col.get(id) * DX, y = id => 24 + row.get(id) * DY, h = g.at();
  const names = id => [...Object.keys(s.branches).filter(b => s.branches[b] === id).map(b => [b, b === s.head.branch ? "on" : "br"]), ...(h === id && !s.head.branch ? [["HEAD", "on"]] : []), ...Object.keys(s.seen).filter(b => s.seen[b] === id).map(b => [b, "far"]), ...Object.keys(s.tags).filter(b => s.tags[b] === id).map(b => [b, "tag"])];
  const tags = [], most = {}; for (const c of list) { let left = x(c.id) - 12; for (const [n, k] of names(c.id)) { const t = (k === "on" && n !== "HEAD" ? "▸ " : "") + (n.length > 22 ? n.slice(0, 21) + "…" : n), w = t.length * 8 + 14; tags.push([c.id, left, w, t, k]); left += w + 5; } most[c.id] = left; }
  // Names of one row that would run into each other go below one another instead.
  const low = new Map(), end = {}; let extra = 0; for (const t of tags) { const r = row.get(t[0]), k = low.has(t) ? low.get(t) : [0, 1, 2, 3, 4].find(k => (end[`${r} ${k}`] ?? -1) < t[1]) ?? 4; low.set(t, k); end[`${r} ${k}`] = t[1] + t[2] + 4; extra = Math.max(extra, k); }
  const gap = extra * 24, Y = id => y(id) + row.get(id) * gap, W = Math.max(x(list.at(-1).id) + 60, ...tags.map(t => t[1] + t[2] + 10)), H = 24 + (rows - 1) * (DY + gap) + 52 + gap;
  const said = `${label}. ${Object.keys(s.branches).map(b => `${b}: ${g.line(b).join(", ")}`).join(". ")}. ${s.head.branch ? `You're on ${s.head.branch}.` : "You aren't on a branch."}`;
  return `<div class="pr-graph" tabindex="0"><svg role="img" aria-label="${esc(said)}" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">${list.flatMap(c => c.parents.map((p, i) => { const a = x(p), b = Y(p), e = x(c.id), f = Y(c.id); return `<path class="r${row.get(i ? p : c.id) % 5}" d="M${a} ${b}${b === f ? `L${e} ${f}` : `C${a + DX * .6} ${b} ${e - DX * .6} ${f} ${e} ${f}`}"/>`; })).join("")}
${list.map(c => `<g><title>${esc(`${g.short(c.id)} ${g.title(c.id)}`)}</title><circle class="r${row.get(c.id) % 5}${c.id === h ? " here" : ""}" cx="${x(c.id)}" cy="${Y(c.id)}" r="12"/></g>`).join("")}
${tags.map(t => `<g class="${t[4]}"><rect x="${t[1]}" y="${Y(t[0]) + 19 + low.get(t) * 24}" width="${t[2]}" height="21" rx="5"/><text x="${t[1] + 7}" y="${Y(t[0]) + 34 + low.get(t) * 24}">${esc(t[3])}</text></g>`).join("")}</svg></div>`;
}
