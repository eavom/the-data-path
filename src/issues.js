// The owner's backlog. Issues live in Firestore (issues/{number}, for the owner only) and, in Local, also as files on this computer
// (content/issues/<number>.md, never in git), which is where Claude reads one by its number. The two copies are joined here.
import { collection, doc, getDocs, setDoc } from "firebase/firestore";
import { BOOT } from "./env.js";

export const STATUS = [["open", "Open"], ["doing", "In progress"], ["review", "Ready for review"], ["closed", "Closed"]];
export const KIND = [["feature", "Feature"], ["bug", "Bug"], ["change", "Change"]];

const files = async () => (await (await fetch(BOOT.root + "local/issues", { cache: "no-store" })).json()).issues;
const toFile = async i => { const r = await fetch(BOOT.root + "local/issue", { method: "POST", headers: { "x-tdp-local": "1", "content-type": "application/json" }, body: JSON.stringify(i) }); if (!r.ok) throw new Error("file " + r.status); };
const toCloud = (db, i) => setDoc(doc(db, "issues", String(i.n)), i);

// All issues, newest copy of each: { issues, cloud, disk }. cloud or disk is false when that copy can't be had here.
export async function syncIssues(db) {
  const [a, b] = await Promise.all([getDocs(collection(db, "issues")).then(s => s.docs.map(d => d.data()), e => { if (e.code !== "permission-denied") throw e; return null; }), BOOT.local ? files().catch(() => null) : null]);
  if (!a && !b) throw Object.assign(new Error("none"), { code: "not-ready" });
  const all = new Map((a || []).map(i => [i.n, i])), send = [], save = [];
  for (const i of (b || []).sort((x, y) => x.n - y.n)) {
    const c = all.get(i.n);
    // Two different issues got the same number while this computer was on its own: the one on file moves to the next free number.
    if (c && c.created !== i.created) { const n = Math.max(...all.keys(), ...b.map(x => x.n)) + 1, moved = { ...i, n }; all.set(n, moved); send.push(moved); save.push(moved, c); continue; }
    if (!c || i.updated > c.updated) { all.set(i.n, i); if (a) send.push(i); }
  }
  if (b) for (const i of a || []) { const f = b.find(x => x.n === i.n); if (!f || f.updated < i.updated) save.push(i); }
  await Promise.all([...send.map(i => toCloud(db, i)), ...save.map(toFile)]);
  return { issues: [...all.values()].sort((x, y) => y.n - x.n), cloud: !!a, disk: !!b };
}
export async function saveIssue(db, i, { cloud, disk }) { await Promise.all([cloud && toCloud(db, i), disk && toFile(i)]); return i; }
