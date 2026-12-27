// What other readers can see of someone: one line in the ranking, with their Bytes, username and avatar, or only Bytes when they're anonymous.
// A line is ranking/{key}. The key is the username in small letters, or for an anonymous reader a random one that is new each time they hide,
// so that nobody can tell from the data who it was. names/{key} says whose a key is, and only its owner can read that.
// Each browser writes its own reader's Bytes, so the numbers are as honest as the readers. firestore.rules checks the rest.
import { collection, doc, getCountFromServer, getDoc, getDocFromServer, getDocs, limit, orderBy, query, where, writeBatch } from "firebase/firestore";

export const RANK_KEY = "tdp-rank:"; // what was sent last
export const NAME = /^[A-Za-z0-9]{3,20}$/, TOP = 100;
const refused = e => e.code === "permission-denied", pick = a => a[Math.floor(Math.random() * a.length)];
const letters = (n, from = "abcdefghijklmnopqrstuvwxyz0123456789") => [...crypto.getRandomValues(new Uint8Array(n))].map(b => from[b % from.length]).join("");
const WORDS = ["Quiet Brave Sunny Clever Swift Lucky Mellow Bright Nimble Cosmic Gentle Rapid Witty Bold Calm Happy Kind Merry Noble Eager Jolly Wise Neat Keen Golden Silver".split(" "),
  "River Forest Ocean Maple Cedar Cloud Star Moon Snow Rain Sky Lake Hill Reef Dawn Breeze Meadow Stone Coral Comet Amber Willow Desert Island Valley Canyon".split(" "),
  "Panda Falcon Otter Tiger Koala Raven Lemur Heron Gecko Bison Lynx Moose Yak Fox Owl Wolf Bear Hawk Deer Robin Finch Whale Seal Crane Swan Puffin".split(" ")];
// Three real words, 12 to 15 letters together, such as "BraveRiverFox".
export function randomName() { for (;;) { const name = WORDS.map(pick).join(""); if (name.length >= 12 && name.length <= 15) return name; } }

// The database's rules may be older than usernames. This key can't be anyone's, so only old rules refuse it.
const known = db => getDocFromServer(doc(db, "names", "-")).then(() => true, e => { if (refused(e)) return false; throw e; });
// "free", "taken" or "later", without taking it. A name of the reader's own counts as free.
export async function isFree(db, name) {
  if (!(await known(db))) return "later";
  return getDocFromServer(doc(db, "names", name.toLowerCase())).then(() => "free", e => { if (refused(e)) return "taken"; throw e; });
}
// One at a time: two of these at once would each find the other's half-done work in the way.
let last = Promise.resolve();
export const inTurn = fn => (last = last.then(fn, fn));
// Gives the reader the key that goes with p ({ name, anon }) and lets go of the ones in p.keys. Answers "ok" with the keys now held,
// "taken", or "later" while the rules aren't published. A hidden reader keeps their username's key too, so that nobody else takes it.
export async function claim(db, uid, p) {
  if (!(await known(db))) return { is: "later" };
  const name = p.name.toLowerCase(), held = p.keys || [], hidden = p.anon ? "~" + letters(20) : "", want = [name, hidden].filter(Boolean), b = writeBatch(db);
  const mine = await getDocFromServer(doc(db, "names", name)).then(d => d.exists(), e => { if (refused(e)) return null; throw e; });
  if (mine === null) return { is: "taken" };
  for (const k of want) if (k !== name || !mine) b.set(doc(db, "names", k), { uid });
  for (const k of held) { b.delete(doc(db, "ranking", k)); if (!want.includes(k)) b.delete(doc(db, "names", k)); }
  try { await b.commit(); } catch (e) { if (refused(e)) return { is: "taken" }; throw e; } // someone was faster
  return { is: "ok", keys: want };
}
// Sends the reader's line. p.keys: the username's key, and the hidden one when they're anonymous. False when the keys aren't theirs, as after an old backup.
export async function send(db, uid, p, bytes) {
  const line = p.anon ? { bytes } : { bytes, name: p.name, avatar: p.avatar }, key = p.keys?.[p.anon ? 1 : 0], now = JSON.stringify([key, line]); if (!key) return;
  try { if (localStorage.getItem(RANK_KEY + uid) === now) return; } catch { /* storage may be blocked */ }
  try { const b = writeBatch(db); b.set(doc(db, "ranking", key), line); await b.commit(); localStorage.setItem(RANK_KEY + uid, now); } catch (e) { return !refused(e); /* offline: the next page tries again */ }
}
export async function leaveRanking(db, keys = []) {
  const b = writeBatch(db); for (const k of keys) { b.delete(doc(db, "ranking", k)); b.delete(doc(db, "names", k)); }
  await b.commit().catch(e => { if (!refused(e)) throw e; });
}

// { list: [{ key, name, avatar, bytes, place }], place, count }, or null while the rules don't know the ranking yet. The same Bytes share a place.
export async function readRanking(db, bytes, top = TOP) {
  const all = collection(db, "ranking");
  try {
    const [first, count, above] = await Promise.all([getDocs(query(all, orderBy("bytes", "desc"), limit(top))), getCountFromServer(all), getCountFromServer(query(all, where("bytes", ">", bytes)))]);
    return { list: places(first.docs.map(d => ({ key: d.id, ...d.data() }))), place: above.data().count + 1, count: count.data().count };
  } catch (e) { if (refused(e)) return null; throw e; }
}
export const places = list => list.map(r => ({ ...r, place: list.findIndex(x => x.bytes === r.bytes) + 1 }));
// One reader by username, with their place, or null when nobody shows that name.
export async function readReader(db, name) {
  if (!NAME.test(name)) return null;
  const r = await getDoc(doc(db, "ranking", name.toLowerCase())).then(d => d.data(), e => { if (refused(e)) return null; throw e; });
  return r ? { ...r, place: (await getCountFromServer(query(collection(db, "ranking"), where("bytes", ">", r.bytes)))).data().count + 1 } : null;
}
