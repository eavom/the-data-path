import { bytesOf } from "./bytes.js";

// How far a reader is on a path and what comes next, from their saved progress and the path's own index.
const PASS = .7; // of a day's test, as in the day-by-day roadmaps

// One entry per day: its steps, practice, project and test, in the order the path shows them.
export function dayUnits(items, s, id) {
  const units = [];
  for (const r of items) {
    const m = r.h.match(/^#(step|practice|project|mock)-(\w+)$/); if (!m) continue;
    if (m[1] === "mock" && r.k !== "practice") continue; // a mock interview that is only linked, not planned for a day
    const saved = { mock: () => s.score?.[m[2]] != null, step: () => !!s.done?.[m[2]], practice: () => parts(s.drill), project: () => parts(s.proj) }, parts = o => Array.from({ length: r.c || 1 }, (_, k) => o?.[m[2] + ":" + k]).every(Boolean);
    (units[r.n - 1] ??= { n: r.n, topic: r.g, parts: [] }).parts.push({ kind: m[1] === "mock" ? "practice" : m[1], title: r.t, href: `?p=${id}${r.h}`, minutes: r.m, ok: saved[m[1]]() });
  }
  for (const u of units) { const t = s.test?.[u.n]; u.parts.push({ kind: "test", title: "Test for day " + u.n, href: `?p=${id}#test-${u.n}`, minutes: 10, ok: !!t && t.s / t.of >= PASS }); }
  return units;
}
// One entry per week, with its sessions.
export function roadmapUnits(items, s) {
  const units = [];
  for (const r of items) if (/^w\d+[deo]/.test(r.i || "")) (units[r.n - 1] ??= { n: r.n, topic: r.g, parts: [] }).parts.push({ kind: "session", title: r.t, href: "?p=roadmap" + r.h, text: r.x, ok: !!s.done?.[r.i] });
  for (const r of items) if (r.p === "Week overview" && units[r.n - 1]) units[r.n - 1].title = r.t.replace(/^Week \d+: /, "");
  return units;
}
// How each roadmap's saved progress becomes units. A new roadmap adds its own line here.
const READ = { beginner: dayUnits, roadmap: roadmapUnits, databricks: dayUnits, terraform: dayUnits };
export const unitsOf = (path, index, saved) => READ[path.id](index.items, saved, path.id);
export function summary(path, units, topics) {
  const all = units.flatMap(u => u.parts), name = Object.fromEntries(topics || []);
  const at = units.find(u => u.parts.some(p => !p.ok)), next = at?.parts.find(p => !p.ok);
  const kinds = {}; for (const p of all) { const k = kinds[p.kind] ??= [0, 0]; k[1]++; if (p.ok) k[0]++; }
  return { kinds, id: path.id, name: path.name, color: path.color, unit: path.unit, len: path.len, bytes: bytesOf(units), started: all.some(p => p.ok), done: all.filter(p => p.ok).length, total: all.length,
    next: next ? { ...next, n: at.n, topic: name[at.topic], parts: at.parts } : null,
    units: units.map(u => ({ n: u.n, title: u.title || u.parts.find(p => p.kind === "step")?.title || u.parts[0].title, topic: name[u.topic], done: u.parts.filter(p => p.ok).length, total: u.parts.length, href: `?p=${path.id}#${path.unit.toLowerCase()}-${u.n}` })) };
}

// For a page inside a path: the same summary, every unit's parts, and the part (u, k) the address points at. k is -1 for a whole day or week.
export function trailOf(path, index, saved, hash) {
  const units = unitsOf(path, index, saved);
  const whole = hash.match(/^#(?:day|week)-(\d+)$/);
  let at = whole && units[whole[1] - 1] ? { u: whole[1] - 1, k: -1 } : null;
  if (!at && path.unit === "Day") units.forEach((x, u) => x.parts.forEach((p, k) => { if (p.href.endsWith(hash) && hash.length > 1) at = { u, k }; }));
  return { ...summary(path, units, index.topics), all: units, at };
}

// A path's days or weeks, grouped by stage: [{ name, units }]
export const stagesOf = s => s.units.reduce((all, u) => { const last = all[all.length - 1]; last && last.name === u.topic ? last.units.push(u) : all.push({ name: u.topic || s.name, units: [u] }); return all; }, []);
