// npm run release: puts the built site and the encrypted paths in releases/<id>/ and shows it on Dev. Live doesn't change.
// Only main is released. Another branch goes into main first.
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { copyFileSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { themes } from "./build.mjs";
import { pressed, read } from "./live.mjs";

const KEEP = 10, MAIN = "main";
export const files = () => ({ "app.js": "build/app.js", "publish.js": "build/publish.js", "site.css": "build/site.css", ...Object.fromEntries(themes().map(t => [`themes/${t}.css`, `build/themes/${t}.css`])), "paths/beginner.enc": "paths/beginner.enc", "paths/roadmap.enc": "paths/roadmap.enc" });
export function releaseId() {
  const h = createHash("sha256");
  for (const [name, from] of Object.entries(files())) h.update(name + "\0").update(readFileSync(from));
  return h.digest("hex").slice(0, 10);
}
const git = (...args) => execFileSync("git", args, { encoding: "utf8" }).trim();
// Dev's list with main's new release in it, and without branches that are gone. Branches released before only main could be keep theirs.
export function withRelease(dev, id, at, exists) {
  const old = dev?.branches || (dev ? { [MAIN]: { id: dev.id, at: dev.at } } : {});
  const branches = Object.fromEntries(Object.entries({ ...old, [MAIN]: { id, at } }).filter(([b]) => b === MAIN || exists.includes(b)));
  return { ...branches[MAIN], branches, recent: [id, ...(dev?.recent || []).filter(r => r !== id)].slice(0, KEEP) };
}
if (process.argv[1]?.endsWith("release.mjs")) {
  const branch = git("rev-parse", "--abbrev-ref", "HEAD"), id = releaseId();
  if (branch !== MAIN) { console.error(`Only main goes to Dev. Merge ${branch} into main first.`); process.exit(1); }
  const exists = git("ls-remote", "--heads", "origin").split("\n").map(l => l.split("refs/heads/")[1]);
  const dev = read("dev.json"), dir = `releases/${id}/`;
  if (dev?.id === id) { console.log(`Dev already has ${id}`); process.exit(); }
  for (const sub of ["paths", "themes"]) mkdirSync(dir + sub, { recursive: true });
  for (const [name, from] of Object.entries(files())) copyFileSync(from, dir + name);
  const next = withRelease(dev, id, Date.now(), exists);
  writeFileSync("dev.json", JSON.stringify(next) + "\n");
  // Old releases go, but never one that a branch or Live uses.
  const keep = new Set([...next.recent, ...Object.values(next.branches).map(b => b.id), read("live.json")?.id, (await pressed())?.id]);
  for (const old of readdirSync("releases")) if (!keep.has(old)) rmSync("releases/" + old, { recursive: true });
  console.log(`Dev: ${id}. Commit and push.`);
}
