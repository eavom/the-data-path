// Backups of one reader's own data: a file to keep, and putting one back. In Local the owner's data is also kept once a day as a file on this computer.
import { collection, doc, getDocsFromServer, writeBatch } from "firebase/firestore";
import { BOOT } from "./env.js";
import { PATHS } from "./paths.js";
import { dayOf } from "./streak.js";

export const PLACES = [...PATHS.map(p => p.id), "notes", "keywords", "me"];
// Rules from before "me" may refuse it. Nothing is stored there then.
export const docsOf = (db, uid, c) => getDocsFromServer(collection(db, "users", uid, c)).then(s => s.docs, e => { if (c === "me" && e.code === "permission-denied") return []; throw e; });
export async function readAll(db, uid) {
  const all = await Promise.all(PLACES.map(async c => [c, Object.fromEntries((await docsOf(db, uid, c)).map(d => [d.id, d.data()]))]));
  return { site: "DataStreak", version: 1, saved: new Date().toISOString(), data: Object.fromEntries(all) };
}
export function check(file) {
  const d = file?.data; if (file?.site !== "DataStreak" || !d || typeof d !== "object") throw new Error("This isn't a backup from this site.");
  for (const [c, docs] of Object.entries(d)) if (!PLACES.includes(c) || !docs || typeof docs !== "object" || Object.entries(docs).some(([id, v]) => !id || id.includes("/") || !v || typeof v !== "object" || Array.isArray(v))) throw new Error("This backup is damaged.");
  return { notes: Object.keys(d.notes || {}).length, tags: Object.keys(d.keywords || {}).length, saved: file.saved };
}
// Puts back what's in the file. What was made after the backup and isn't in it stays.
export async function putBack(db, uid, file) {
  check(file);
  const docs = Object.entries(file.data).flatMap(([c, all]) => Object.entries(all).map(([id, v]) => [c, id, v])).filter(([c]) => c !== "me");
  for (let i = 0; i < docs.length; i += 200) { const b = writeBatch(db); for (const [c, id, v] of docs.slice(i, i + 200)) b.set(doc(db, "users", uid, c, id), v); await b.commit(); }
  if (file.data.me) { const b = writeBatch(db); for (const [id, v] of Object.entries(file.data.me)) b.set(doc(db, "users", uid, "me", id), v); await b.commit().catch(e => { if (e.code !== "permission-denied") throw e; }); }
  // The browser's own copies would win over what was put back.
  try { for (const k of PATHS.flatMap(p => p.keys)) localStorage.removeItem(`${k}:${uid}`); } catch { /* storage may be blocked */ }
}
export async function keepBackup(db, uid) {
  const day = dayOf(), { last } = await (await fetch(BOOT.root + "local/backups", { cache: "no-store" })).json(); if (last >= day) return;
  await fetch(BOOT.root + "local/backup", { method: "POST", headers: { "x-tdp-local": "1", "content-type": "application/json" }, body: JSON.stringify({ day, file: await readAll(db, uid) }) });
}
