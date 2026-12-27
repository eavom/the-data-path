// Encrypts one path so only signed-in readers can open it. src/content.js is the other half.
import { readFileSync } from "node:fs";
import { gzipSync } from "node:zlib";
const { subtle } = globalThis.crypto;

export async function lock(id, html, publicJwk) {
  const rsa = await subtle.importKey("jwk", publicJwk, { name: "RSA-OAEP", hash: "SHA-256" }, false, ["encrypt"]);
  const raw = crypto.getRandomValues(new Uint8Array(32)), iv = crypto.getRandomValues(new Uint8Array(12));
  const aes = await subtle.importKey("raw", raw, "AES-GCM", false, ["encrypt"]);
  const data = await subtle.encrypt({ name: "AES-GCM", iv, additionalData: new TextEncoder().encode(id) }, aes, gzipSync(html));
  return Buffer.concat([Buffer.from(await subtle.encrypt("RSA-OAEP", rsa, raw)), iv, Buffer.from(data)]);
}

// The public halves of the keys: a roadmap's own ("key-<id>"), or the one shared by all ("key"). null when there isn't one.
export async function publicKey(name) {
  const config = readFileSync("config.js", "utf8"), value = k => config.match(new RegExp(k + ': "([^"]+)"'))[1];
  const r = await fetch(`https://firestore.googleapis.com/v1/projects/${value("projectId")}/databases/(default)/documents/public/${name}?key=${value("apiKey")}`);
  if (r.status === 404) return null;
  if (!r.ok) throw new Error("Couldn't get the key that locks the roadmaps.");
  return JSON.parse((await r.json()).fields.jwk.stringValue);
}
export async function keyFor(id) {
  const key = await publicKey("key-" + id) || await publicKey("key"); if (!key) throw new Error("No public key yet. The site owner sets it up once on publish.html.");
  return key;
}
