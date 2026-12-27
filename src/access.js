// Who can see each roadmap. The rule is in Firestore (roadmaps/{id}, checked by firestore.rules, which also guards each roadmap's own key);
// this file only asks what the reader may see, and holds what the owner's admin panel does.
import { collection, deleteDoc, doc, getDocFromServer, getDocs, serverTimestamp, setDoc, writeBatch } from "firebase/firestore";
import { opensAlone } from "./content.js";
import { BOOT } from "./env.js";
import { PATHS } from "./paths.js";

export const SEEN_KEY = "tdp-seen:"; // the last answer, so that a page needn't wait for it
const kept = uid => { try { return JSON.parse(localStorage.getItem(SEEN_KEY + uid)); } catch { return null; } };
export const shownAtOnce = uid => { const ids = kept(uid); return ids ? PATHS.filter(p => ids.includes(p.id)) : null; };

// Which roadmaps this reader may see: { paths, who, ready }. who[id] is "all", "me" or "some", known to the owner only.
// ready is false while the newest firestore.rules aren't published: then everything is open, as before.
export async function mayRead(db, uid, owner) {
  const got = await Promise.all(PATHS.map(p => getDocFromServer(doc(db, "roadmaps", p.id)).then(d => ({ ok: true, d: d.data() }), e => { if (e.code === "permission-denied") return { ok: false }; throw e; })));
  // Refused all of them: either none is theirs, or the rules are older than roadmaps/. The newest rules let anyone look for one that doesn't exist.
  const old = !owner && !got.some(g => g.ok) && await getDocFromServer(doc(db, "roadmaps", "none")).then(() => false, e => { if (e.code === "permission-denied") return true; throw e; });
  const ready = !old && (!owner || got.every(g => g.ok)), paths = ready ? PATHS.filter((p, i) => got[i].ok) : PATHS;
  try { localStorage.setItem(SEEN_KEY + uid, JSON.stringify(paths.map(p => p.id))); } catch { /* storage may be blocked */ }
  return { paths, ready, who: Object.fromEntries(PATHS.map((p, i) => [p.id, { who: got[i].d?.who || "all", ids: got[i].d?.ids || [] }])) };
}

// For a reader without access: leaves a request that only the owner sees.
export const askAccess = (db, user, path) => setDoc(doc(db, "requests", `${user.uid}~${path}`), { path, id: user.providerData.find(p => p.providerId === "github.com")?.uid || "", name: (user.displayName || "").slice(0, 100), email: user.email || "", at: serverTimestamp() });

// The owner's side.
export const setWho = (db, path, who, ids) => setDoc(doc(db, "roadmaps", path), { who, ids });
export const readPeople = async db => {
  const [people, asked, own] = await Promise.all([getDocs(collection(db, "people")), getDocs(collection(db, "requests")), Promise.all(PATHS.map(p => getDocFromServer(doc(db, "public", "key-" + p.id)).then(d => d.exists())))]);
  return { people: Object.fromEntries(people.docs.map(d => [d.id, d.data()])), asked: asked.docs.map(d => ({ ref: d.id, ...d.data() })), ownKey: Object.fromEntries(PATHS.map((p, i) => [p.id, own[i]])) };
};
export const savePerson = (db, id, name, email = "") => setDoc(doc(db, "people", id), { name, email });
export const dropRequest = (db, ref) => deleteDoc(doc(db, "requests", ref));
// A GitHub username can change hands, so access is given to the account's number, which can't.
export async function findOnGitHub(name) {
  const r = await fetch("https://api.github.com/users/" + encodeURIComponent(name.replace(/^@/, "")), { headers: { Accept: "application/vnd.github+json" } });
  if (r.status === 404) return null;
  if (!r.ok) throw new Error("GitHub " + r.status);
  const u = await r.json(); return { id: String(u.id), name: u.login };
}
// Every roadmap gets a key of its own the first time the owner saves who may see one. The files that Dev and Live publish after that are
// locked with it (Local does that by itself), and from then on the rules alone decide who opens a roadmap, so a later change works at once.
export const ownKeys = async (db, has) => { for (const p of PATHS) if (!has[p.id]) { await makeKey(db, p.id); has[p.id] = true; } };
async function makeKey(db, path) {
  const pair = await crypto.subtle.generateKey({ name: "RSA-OAEP", modulusLength: 3072, publicExponent: new Uint8Array([1, 0, 1]), hash: "SHA-256" }, true, ["encrypt", "decrypt"]);
  const out = async k => JSON.stringify(await crypto.subtle.exportKey("jwk", k)), b = writeBatch(db);
  b.set(doc(db, "content", "key-" + path), { jwk: await out(pair.privateKey) }); b.set(doc(db, "public", "key-" + path), { jwk: await out(pair.publicKey) });
  await b.commit();
}
export const PUBLIC = BOOT.local ? "https://eavom.github.io/the-data-path/" : BOOT.root;
// How far that has come for each roadmap: "live", "dev" (Live still publishes a file that the shared key opens) or "".
export async function closedWhere(db) {
  const json = f => fetch(PUBLIC + f, { cache: "no-cache" }).then(r => r.json()), [dev, file, pressed] = await Promise.all([json("dev.json"), json("live.json"), getDocFromServer(doc(db, "site", "live")).then(d => d.data())]);
  const live = pressed && pressed.at.toMillis() > file.at ? pressed.id : file.id, on = (id, release) => opensAlone(db, id, `${PUBLIC}releases/${release}/`).catch(() => false);
  return Object.fromEntries(await Promise.all(PATHS.map(async p => [p.id, await on(p.id, live) ? "live" : await on(p.id, dev.id) ? "dev" : ""])));
}
