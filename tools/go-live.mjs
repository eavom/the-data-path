// npm run go-live: makes Live the same as Dev once live.json is pushed. Only when the site's owner asks for it.
// npm run go-live -- <id> puts an older release back.
import { existsSync, writeFileSync } from "node:fs";
import { pressed, read } from "./live.mjs";

const id = process.argv[2] || read("dev.json").id;
if (!existsSync(`releases/${id}/app.js`)) { console.error("No release " + id); process.exit(1); }
const at = Math.max(Date.now(), ((await pressed())?.at || 0) + 1);
writeFileSync("live.json", JSON.stringify({ id, at }) + "\n");
console.log("Live:", id, "(commit and push live.json)");
