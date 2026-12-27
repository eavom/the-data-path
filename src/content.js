// The paths sit in this public repository encrypted (releases/<id>/paths/*.enc). The key that opens them is in Firestore,
// where firestore.rules gives it only to people signed in with GitHub.
// File layout: 384 bytes of RSA-wrapped AES key, 12 bytes of IV, then the gzipped page under AES-GCM.
import { doc, getDocFromServer } from "firebase/firestore";
import { BOOT } from "./env.js";
import { auth } from "./firebase.js";
import { PATHS } from "./paths.js";
import { learnPlaces } from "./places.js";

const open = async (db, name) => {
  const d = await getDocFromServer(doc(db, "content", name));
  return d.exists() ? crypto.subtle.importKey("jwk", JSON.parse(d.data().jwk), { name: "RSA-OAEP", hash: "SHA-256" }, false, ["decrypt"]) : null;
};
const keys = {};
// The keys to try: the roadmap's own, if it has one, then the one all roadmaps share.
const keysFor = (db, id) => keys[id] ??= Promise.all([open(db, "key-" + id).catch(e => { if (e.code !== "permission-denied") throw e; return null; }), keys[""] ??= open(db, "key")]).then(k => k.filter(Boolean));

// For the owner: is the file in this release locked with the roadmap's own key?
export async function opensAlone(db, id, base) {
  const [key, file] = await Promise.all([open(db, "key-" + id), fetch(`${base}paths/${id}.enc`)]); if (!key || !file.ok) return false;
  return crypto.subtle.decrypt("RSA-OAEP", key, (await file.arrayBuffer()).slice(0, 384)).then(() => true, () => false);
}
// The path's HTML, or null when it hasn't been published yet.
export async function loadPath(db, id) {
  const [able, file] = await Promise.all([keysFor(db, id), fetch(`${BOOT.base}paths/${id}.enc`)]);
  if (!able.length || file.status === 404) return null;
  if (!file.ok) throw new Error("paths/" + id + " " + file.status);
  const b = await file.arrayBuffer();
  let raw;
  for (const key of able) raw ??= await crypto.subtle.decrypt("RSA-OAEP", key, b.slice(0, 384)).catch(() => null);
  if (!raw) throw Object.assign(new Error("private"), { code: "private" }); // locked with a key this reader isn't given
  const aes = await crypto.subtle.importKey("raw", raw, "AES-GCM", false, ["decrypt"]);
  const zipped = await crypto.subtle.decrypt({ name: "AES-GCM", iv: b.slice(384, 396), additionalData: new TextEncoder().encode(id) }, aes, b.slice(396));
  return new Response(new Blob([zipped]).stream().pipeThrough(new DecompressionStream("gzip"))).text();
}

// The search index each path file carries (built with the path), or null in a file without one.
export function readIndex(id, html) {
  const raw = html && new DOMParser().parseFromString(html, "text/html").querySelector("#tdp-index");
  const index = raw ? JSON.parse(raw.textContent) : null;
  learnPlaces(id, index);
  return index;
}
// Only the index, for pages that don't show the roadmap itself. This tab remembers it for as long as the same release is shown, so it can't be old.
export async function loadIndex(db, id) {
  const at = `tdp-index:${BOOT.id}:${auth.currentUser?.uid}:${id}`;
  try { const kept = JSON.parse(sessionStorage.getItem(at)); if (kept) { learnPlaces(id, kept); return kept; } } catch { /* storage may be blocked */ }
  const index = readIndex(id, await loadPath(db, id).catch(e => { if (e.code === "private") return null; throw e; }));
  if (index) try { for (const k of Object.keys(sessionStorage)) if (k.startsWith("tdp-index:") && !k.startsWith(`tdp-index:${BOOT.id}:`)) sessionStorage.removeItem(k); sessionStorage.setItem(at, JSON.stringify(index)); } catch { /* full or blocked */ }
  return index;
}
export const forgetIndexes = () => { try { for (const k of Object.keys(sessionStorage)) if (k.startsWith("tdp-index:")) sessionStorage.removeItem(k); } catch { /* storage may be blocked */ } };
export const loadIndexes = (db, paths = PATHS) => Promise.all(paths.map(p => loadIndex(db, p.id)));
