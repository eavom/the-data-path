// npm run release: puts the built site and the encrypted paths in releases/<id>/ and points Dev at it. Live doesn't change.
import { createHash } from "node:crypto";
import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { pressed, read } from "./live.mjs";

const KEEP = 10;
export const FILES = { "app.js": "build/app.js", "publish.js": "build/publish.js", "site.css": "build/site.css", "paths/beginner.enc": "paths/beginner.enc", "paths/roadmap.enc": "paths/roadmap.enc" };
export function releaseId() {
  const h = createHash("sha256");
  for (const [name, from] of Object.entries(FILES)) h.update(name + "\0").update(readFileSync(from));
  return h.digest("hex").slice(0, 10);
}
if (process.argv[1]?.endsWith("release.mjs")) {
  const id = releaseId(), dev = read("dev.json"), dir = `releases/${id}/`;
  if (dev?.id === id) { console.log("Dev already has", id); process.exit(); }
  mkdirSync(dir + "paths", { recursive: true });
  for (const [name, from] of Object.entries(FILES)) copyFileSync(from, dir + name);
  const recent = [id, ...(dev?.recent || []).filter(r => r !== id)].slice(0, KEEP);
  writeFileSync("dev.json", JSON.stringify({ id, at: Date.now(), recent }) + "\n");
  // Old releases go, but never one that Live uses.
  const keep = new Set([...recent, read("live.json")?.id, (await pressed())?.id]);
  if (existsSync("releases")) for (const old of readdirSync("releases")) if (!keep.has(old)) rmSync("releases/" + old, { recursive: true });
  console.log("Dev:", id);
}
