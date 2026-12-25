// npm run go-live: makes Live the same as Dev's main once live.json is pushed. Only when the site's owner asks for it, and from main.
// npm run go-live -- <branch> uses another branch's release; an id in its place puts an older release back.
import { existsSync, writeFileSync } from "node:fs";
import { pressed, read } from "./live.mjs";

const name = process.argv[2] || "main", dev = read("dev.json"), id = dev.branches?.[name]?.id || (name === "main" ? dev.id : name);
if (!/^[0-9a-f]{10}$/.test(id) || !existsSync(`releases/${id}/app.js`)) { console.error("No branch or release " + name); process.exit(1); }
const at = Math.max(Date.now(), ((await pressed())?.at || 0) + 1);
writeFileSync("live.json", JSON.stringify({ id, at }) + "\n");
console.log(`Live: ${name} (${id}). Commit and push live.json.`);
