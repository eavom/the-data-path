// A place is somewhere in a path that notes can belong to: a step, a day, a session, a week, a project, a tab.
// A note's place is the front of its document id, as in "roadmap~w1d2~Xy12": it's fixed when the note is written.
import { PATHS } from "./paths.js";

const TABS = { path: "My path", topics: "All topics", projects: "Projects", interview: "Interview", story: "My story", words: "Words", later: "Later", help: "Help", schedule: "Calendar", full: "Full plan", books: "Books", tests: "Self-tests", python: "Python mastery", certs: "Certifications", setup: "Setup", library: "Library", plan: "Plan & timeline" };

export const placeOf = id => { const [path, place, rest] = id.split("~"); return rest && PATHS.some(p => p.id === path) ? { path, place } : null; };

// The place the reader is looking at, from the page's address.
export function placeHere(path) {
  const h = location.hash.slice(1), test = h.match(/^test-(\d+)$/);
  if (test) return "day-" + test[1];
  if (/^(day|step|practice|project|mock|week)-\w+$/.test(h) || TABS[h]) return h;
  return path === "roadmap" ? "week-" + (window.TDP.week?.() || 1) : "path";
}

const titles = {};
export function learnPlaces(path, index) {
  const t = titles[path] = {};
  for (const r of index?.items || []) { const k = r.i || (r.h[0] === "#" ? r.h.slice(1) : ""); if (k && !t[k]) t[k] = r; }
}

// Where a roadmap session or card opens, by the shape of its id.
const TAB_OF = [[/^w(\d+)[deo]/, m => "week-" + m[1]], [/^c_/, () => "certs"], [/^p_/, () => "projects"], [/^s_/, () => "setup"], [/^py\d/, () => "python"], [/^t\d/, () => "tests"]];

export function placeInfo(path, place) {
  const r = titles[path]?.[place], num = place.match(/^(day|week)-(\d+)$/);
  let title = r ? r.t : num ? (num[1] === "day" ? "Day " : "Week ") + num[2] : TABS[place] || "";
  if (r && r.p !== "Week overview" && !title.startsWith(r.p)) title = r.p + " · " + title;
  let href = `?p=${path}&notes=1#${place}`;
  if (path === "roadmap") for (const [re, tab] of TAB_OF) { const m = place.match(re); if (m) { href = `?p=${path}&open=${encodeURIComponent(place)}#${tab(m)}`; break; } }
  return { title: title || "This path", href, n: r?.n ?? (num ? +num[2] : undefined), topic: r?.g };
}
