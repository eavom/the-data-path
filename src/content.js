// The paths sit in this public repository encrypted (paths/*.enc). The key that opens them is in Firestore,
// where firestore.rules gives it only to people signed in with GitHub.
// File layout: 384 bytes of RSA-wrapped AES key, 12 bytes of IV, then the gzipped page under AES-GCM.
import { doc, getDocFromServer } from "firebase/firestore";

let opener;
async function privateKey(db) {
  const d = await getDocFromServer(doc(db, "content", "key"));
  return d.exists() ? crypto.subtle.importKey("jwk", JSON.parse(d.data().jwk), { name: "RSA-OAEP", hash: "SHA-256" }, false, ["decrypt"]) : null;
}

// The path's HTML, or null when it hasn't been published yet.
export async function loadPath(db, id) {
  const [key, file] = await Promise.all([opener ??= privateKey(db), fetch(`paths/${id}.enc`, { cache: "no-cache" })]);
  if (!key || file.status === 404) return null;
  if (!file.ok) throw new Error("paths/" + id + " " + file.status);
  const b = await file.arrayBuffer();
  const aes = await crypto.subtle.importKey("raw", await crypto.subtle.decrypt("RSA-OAEP", key, b.slice(0, 384)), "AES-GCM", false, ["decrypt"]);
  const zipped = await crypto.subtle.decrypt({ name: "AES-GCM", iv: b.slice(384, 396), additionalData: new TextEncoder().encode(id) }, aes, b.slice(396));
  return new Response(new Blob([zipped]).stream().pipeThrough(new DecompressionStream("gzip"))).text();
}
