// npm run release: puts the built site and the encrypted paths in releases/<id>/ and shows it on Dev, under the branch that's checked out.
// Live doesn't change. GitHub Pages serves main only, so another branch's release is written to a checkout of main in .main/:
// commit and push both.
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { pressed, read } from "./live.mjs";

const KEEP = 10, MAIN = "main";
export const FILES = { "app.js": "build/app.js", "publish.js": "build/publish.js", "site.css": "build/site.css", "paths/beginner.enc": "paths/beginner.enc", "paths/roadmap.enc": "paths/roadmap.enc" };
export function releaseId() {
  const h = createHash("sha256");
  for (const [name, from] of Object.entries(FILES)) h.update(name + "\0").update(readFileSync(from));
  return h.digest("hex").slice(0, 10);
}
const git = (...args) => execFileSync("git", args, { encoding: "utf8" }).trim();
// Dev's list with this branch's new release in it, and without branches that are gone.
export function withRelease(dev, branch, id, at, exists) {
  const old = dev?.branches || (dev ? { [MAIN]: { id: dev.id, at: dev.at } } : {});
  const branches = Object.fromEntries(Object.entries({ ...old, [branch]: { id, at } }).filter(([b]) => b === branch || b === MAIN || exists.includes(b)));
  return { ...branches[MAIN], branches, recent: [id, ...(dev?.recent || []).filter(r => r !== id)].slice(0, KEEP) };
}
if (process.argv[1]?.endsWith("release.mjs")) {
  const branch = git("rev-parse", "--abbrev-ref", "HEAD"), id = releaseId();
  if (branch === "HEAD") throw new Error("Check out a branch first");
  const exists = git("ls-remote", "--heads", "origin").split("\n").map(l => l.split("refs/heads/")[1]);
  let to = "";
  if (branch !== MAIN) {
    to = ".main/";
    git("fetch", "-q", "origin", MAIN);
    if (!existsSync(".main")) git("worktree", "add", "-q", "--detach", ".main", "origin/" + MAIN);
    else { if (git("-C", ".main", "status", "--porcelain")) throw new Error(".main/ has uncommitted work"); git("-C", ".main", "checkout", "-q", "--detach", "origin/" + MAIN); }
  }
  const dev = read(to + "dev.json"), dir = `${to}releases/${id}/`;
  if (dev?.branches?.[branch]?.id === id) { console.log(`Dev already has ${id} for ${branch}`); process.exit(); }
  mkdirSync(dir + "paths", { recursive: true });
  for (const [name, from] of Object.entries(FILES)) copyFileSync(from, dir + name);
  const next = withRelease(dev, branch, id, Date.now(), exists);
  writeFileSync(to + "dev.json", JSON.stringify(next) + "\n");
  // Old releases go, but never one that a branch or Live uses.
  const keep = new Set([...next.recent, ...Object.values(next.branches).map(b => b.id), read(to + "live.json")?.id, (await pressed())?.id]);
  for (const old of readdirSync(to + "releases")) if (!keep.has(old)) rmSync(to + "releases/" + old, { recursive: true });
  console.log(`Dev: ${id} on ${branch}.` + (to ? " Push the branch, then commit in .main/ and push it with: git -C .main push origin HEAD:main" : " Commit and push."));
}
