// npm run publish-paths: encrypts content/*.html into paths/*.enc. Commit and push those to update the live site.
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { lock } from "./lock.mjs";

const config = readFileSync("config.js", "utf8"), value = k => config.match(new RegExp(k + ': "([^"]+)"'))[1];
const r = await fetch(`https://firestore.googleapis.com/v1/projects/${value("projectId")}/databases/(default)/documents/public/key?key=${value("apiKey")}`);
if (!r.ok) { console.error(`No public key yet (${r.status}). The site owner sets it up once on publish.html, after publishing firestore.rules.`); process.exit(1); }
const jwk = JSON.parse((await r.json()).fields.jwk.stringValue);
mkdirSync("paths", { recursive: true });
for (const id of ["beginner", "roadmap"]) {
  const out = await lock(id, readFileSync(`content/${id}.html`), jwk);
  writeFileSync(`paths/${id}.enc`, out); console.log(`paths/${id}.enc`, Math.round(out.length / 1024) + " KB");
}
