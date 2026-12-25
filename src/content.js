// The paths sit in this public repository encrypted (releases/<id>/paths/*.enc). The key that opens them is in Firestore,
// where firestore.rules gives it only to people signed in with GitHub.
// File layout: 384 bytes of RSA-wrapped AES key, 12 bytes of IV, then the gzipped page under AES-GCM.
import { doc, getDocFromServer } from "firebase/firestore";
import { BOOT } from "./env.js";
import { PATHS } from "./paths.js";
import { learnPlaces } from "./places.js";

let opener;
async function privateKey(db) {
  const d = await getDocFromServer(doc(db, "content", "key"));
  return d.exists() ? crypto.subtle.importKey("jwk", JSON.parse(d.data().jwk), { name: "RSA-OAEP", hash: "SHA-256" }, false, ["decrypt"]) : null;
}

// The path's HTML, or null when it hasn't been published yet.
export async function loadPath(db, id) {
  const [key, file] = await Promise.all([opener ??= privateKey(db), fetch(`${BOOT.base}paths/${id}.enc`)]);
  if (!key || file.status === 404) return null;
  if (!file.ok) throw new Error("paths/" + id + " " + file.status);
  const b = await file.arrayBuffer();
  const aes = await crypto.subtle.importKey("raw", await crypto.subtle.decrypt("RSA-OAEP", key, b.slice(0, 384)), "AES-GCM", false, ["decrypt"]);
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
export const loadIndexes = db => Promise.all(PATHS.map(async p => readIndex(p.id, await loadPath(db, p.id))));
