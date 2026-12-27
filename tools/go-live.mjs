// npm run go-live: makes Live the same as Dev's main once live.json is pushed. Only when the site's owner asks for it, and from main.
// Other branches can't go live: they're merged into main first. npm run go-live -- <id> puts an older release back.
import { execFileSync } from "node:child_process";
import { existsSync, writeFileSync } from "node:fs";
import { pressed, read } from "./live.mjs";

if (execFileSync("git", ["rev-parse", "--abbrev-ref", "HEAD"], { encoding: "utf8" }).trim() !== "main") { console.error("Only main goes live. Check out main first."); process.exit(1); }
const name = process.argv[2] || "main", dev = read("dev.json"), id = name === "main" ? dev.id : name;
if (Object.entries(dev.branches || {}).some(([b, r]) => b !== "main" && (b === name || r.id === id && id !== dev.id))) { console.error("Only main goes live. Merge the branch first."); process.exit(1); }
if (!/^[0-9a-f]{10}$/.test(id) || !existsSync(`releases/${id}/app.js`)) { console.error("No release " + name); process.exit(1); }
const at = Math.max(Date.now(), ((await pressed())?.at || 0) + 1);
writeFileSync("live.json", JSON.stringify({ id, at }) + "\n");
console.log(`Live: ${name} (${id}). Commit and push live.json.`);
