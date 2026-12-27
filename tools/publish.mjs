// npm run publish-paths: encrypts content/*.html into paths/*.enc. Commit and push those to update the site.
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { keyFor, lock } from "./lock.mjs";

mkdirSync("paths", { recursive: true });
for (const id of ["beginner", "roadmap"]) {
  const out = await lock(id, readFileSync(`content/${id}.html`), await keyFor(id));
  writeFileSync(`paths/${id}.enc`, out); console.log(`paths/${id}.enc`, Math.round(out.length / 1024) + " KB");
}
