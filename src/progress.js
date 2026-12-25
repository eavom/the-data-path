// How far the reader is on each path. The last answer is kept in the browser, so that the home page isn't empty while it loads.
import { collection, getDocs } from "firebase/firestore";
import { loadIndexes } from "./content.js";
import { PATHS } from "./paths.js";
import { beginnerUnits, roadmapUnits, summary } from "./units.js";

export const PROGRESS_KEY = "tdp-next:";
// The paths' summaries, or null for one that can't be read. onKept gets the last ones at once, while the new ones load.
export async function loadProgress(db, uid, onKept) {
  if (onKept) try { const old = JSON.parse(localStorage.getItem(PROGRESS_KEY + uid)); if (old) onKept(old); } catch { /* storage may be blocked */ }
  const saved = (path, id) => getDocs(collection(db, "users", uid, path)).then(s => s.docs.find(d => d.id === id)?.data() || {});
  const [[a, b], begin, road] = await Promise.all([loadIndexes(db), saved("beginner", "path2"), saved("roadmap", "progress")]);
  const now = [a && summary(PATHS[0], beginnerUnits(a.items, begin), a.topics), b && summary(PATHS[1], roadmapUnits(b.items, road), b.topics)];
  try { localStorage.setItem(PROGRESS_KEY + uid, JSON.stringify(now)); } catch { /* storage may be blocked */ }
  return now;
}
