// How far the reader is on each roadmap. The last answer is kept in the browser, so that a page isn't empty while it loads.
import { collection, getDocs } from "firebase/firestore";
import { loadIndex } from "./content.js";
import { summary, unitsOf } from "./units.js";

export const PROGRESS_KEY = "tdp-far:";
// The summaries of these roadmaps, in their order, or null for one that can't be read. onKept gets the last ones at once, while the new ones load.
export async function loadProgress(db, uid, paths, onKept) {
  if (onKept) try { const old = JSON.parse(localStorage.getItem(PROGRESS_KEY + uid)); if (old && paths.every(p => old[p.id])) onKept(paths.map(p => old[p.id])); } catch { /* storage may be blocked */ }
  const now = await Promise.all(paths.map(async p => {
    const [index, saved] = await Promise.all([loadIndex(db, p.id), getDocs(collection(db, "users", uid, p.id)).then(s => s.docs.find(d => d.id === p.doc)?.data() || {})]);
    if (!index) return null;
    // Some roadmaps save the day each part was finished on, which counts for the streak too.
    const days = [...new Set(Object.values(saved.done || {}).filter(v => /^\d{4}-\d\d-\d\d$/.test(v)))];
    return { ...summary(p, unitsOf(p, index, saved), index.topics), days };
  }));
  try { localStorage.setItem(PROGRESS_KEY + uid, JSON.stringify({ ...kept(uid), ...Object.fromEntries(paths.map((p, i) => [p.id, now[i]])) })); } catch { /* storage may be blocked */ }
  return now;
}
// The kept summaries by roadmap, and one of them brought up to date while the reader works in it.
export const kept = uid => { try { return JSON.parse(localStorage.getItem(PROGRESS_KEY + uid)) || {}; } catch { return {}; } };
export function keepOne(uid, { all, at, ...s }) { const old = kept(uid); try { localStorage.setItem(PROGRESS_KEY + uid, JSON.stringify({ ...old, [s.id]: { ...s, days: old[s.id]?.days || [] } })); } catch { /* storage may be blocked */ } }
// The study days in the kept summaries, for a page that doesn't load them again.
export const keptDays = uid => Object.values(kept(uid)).flatMap(s => s?.days || []);
