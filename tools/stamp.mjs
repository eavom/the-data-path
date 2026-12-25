// Writes version.json and the ?v= marks in the pages, from what the files hold. The build and publish-paths run it.
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";

const PAGES = ["index.html", "publish.html"], MARK = /\?v=[0-9a-f]+/g;
const hash = (...parts) => { const h = createHash("sha256"); parts.forEach(p => h.update(p)); return h.digest("hex").slice(0, 10); };
export function stamps() {
  const pages = PAGES.map(f => readFileSync(f, "utf8").replace(MARK, "?v=0"));
  const site = hash(...["assets/app.js", "assets/publish.js", "assets/site.css", "config.js"].map(f => readFileSync(f)), ...pages);
  const version = { site, ...Object.fromEntries(["beginner", "roadmap"].map(id => [id, hash(readFileSync(`paths/${id}.enc`))])) };
  return { "version.json": JSON.stringify(version) + "\n", ...Object.fromEntries(PAGES.map((f, i) => [f, pages[i].replaceAll("?v=0", "?v=" + site)])) };
}
if (process.argv[1]?.endsWith("stamp.mjs")) for (const [f, text] of Object.entries(stamps())) writeFileSync(f, text);
