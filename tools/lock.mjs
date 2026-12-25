// Encrypts one path so only signed-in readers can open it. src/content.js is the other half.
import { gzipSync } from "node:zlib";
const { subtle } = globalThis.crypto;

export async function lock(id, html, publicJwk) {
  const rsa = await subtle.importKey("jwk", publicJwk, { name: "RSA-OAEP", hash: "SHA-256" }, false, ["encrypt"]);
  const raw = crypto.getRandomValues(new Uint8Array(32)), iv = crypto.getRandomValues(new Uint8Array(12));
  const aes = await subtle.importKey("raw", raw, "AES-GCM", false, ["encrypt"]);
  const data = await subtle.encrypt({ name: "AES-GCM", iv, additionalData: new TextEncoder().encode(id) }, aes, gzipSync(html));
  return Buffer.concat([Buffer.from(await subtle.encrypt("RSA-OAEP", rsa, raw)), iv, Buffer.from(data)]);
}
