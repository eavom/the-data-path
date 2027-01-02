// The site from the files on this computer, at http://localhost:5317. Nothing goes to GitHub until main is pushed to Dev from its pill.
// tools/local.mjs runs this and starts it again when the code under tools/ changes.
// Sign-in, progress and notes are the real ones, shared with Dev and Live. The app itself doesn't know about Local:
// it gets tools/local/boot.js in place of boot.js, which also adds Local's pill.
import { execFile } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { dirname, extname } from "node:path";
import { context } from "esbuild";
import { PATHS } from "../../src/paths.js";
import { newBranch, toBranch, toMain } from "../branch.mjs";
import { options } from "../build.mjs";
import { branches, changes } from "../git.mjs";
import { keyFor, lock, publicKey } from "../lock.mjs";
import { files, releaseId } from "../release.mjs";
import { backup, issues, lastBackup, saveIssue } from "./keep.mjs";
import { toDev } from "../to-dev.mjs";

process.chdir(new URL("../..", import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1").replaceAll("%20", " "));
const PORT = +process.env.PORT || 5317, HOME = `http://localhost:${PORT}`, DEV = "https://eavom.github.io/the-data-path/dev/";
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8", ".svg": "image/svg+xml", ".json": "application/json", ".webp": "image/webp" };
const openPage = () => { if (process.argv.includes("--open")) execFile(...{ win32: ["cmd", ["/c", "start", "", HOME]], darwin: ["open", [HOME]] }[process.platform] || ["xdg-open", [HOME]], () => {}); };

// build/ follows src/ and keeps the last version that worked: esbuild itself would remove it when something breaks.
let broken = "", made = 0;
const watcher = await context({ ...options, write: false, logLevel: "silent", plugins: [{ name: "tell", setup(b) { b.onEnd(r => {
  const e = r.errors[0]; broken = e ? `${e.location ? `${e.location.file}, line ${e.location.line}: ` : ""}${e.text}` : ""; made++;
  if (!e) for (const f of r.outputFiles) { mkdirSync(dirname(f.path), { recursive: true }); writeFileSync(f.path, f.contents); }
  console.log(new Date().toLocaleTimeString(), broken ? "Didn't build. " + broken : "Built.");
}); } }] });

// The readable roadmaps, if they're on this computer, are locked again when they or their key change. content/.sent.json remembers which text paths/*.enc holds.
const SENT = "content/.sent.json", seen = {};
let own = { at: 0, has: {} }; // which roadmaps have a key of their own, asked again every five minutes
async function lockPaths(sure) {
  let sent; try { sent = JSON.parse(readFileSync(SENT, "utf8")); } catch { sent = null; }
  const now = {};
  for (const { id } of PATHS) {
    const f = `content/${id}.html`; if (!existsSync(f)) continue;
    const at = statSync(f).mtimeMs; if (seen[id]?.at !== at) seen[id] = { at, sum: createHash("sha256").update(readFileSync(f)).digest("hex") };
    now[id] = seen[id].sum;
  }
  if (!Object.keys(now).length) return;
  // Before a push it has to be known, or a file that should be closed could go out with the shared lock.
  if (sure || Date.now() - own.at > 300000) { own.at = Date.now(); for (const id of Object.keys(now)) own.has[id] = !!(await publicKey("key-" + id).catch(e => { if (sure) throw e; return own.has[id] ?? sent?.[id]?.endsWith(" own"); })); }
  for (const id of Object.keys(now)) if (own.has[id]) now[id] += " own";
  const changed = sent ? Object.keys(now).filter(id => now[id] !== sent[id]) : [];
  for (const id of changed) { writeFileSync(`paths/${id}.enc`, await lock(id, readFileSync(`content/${id}.html`), await keyFor(id))); console.log(`Locked ${id}.`); }
  if (!sent || changed.length) writeFileSync(SENT, JSON.stringify({ ...sent, ...now }));
}

let id = "", mark = "", pushing = null, step = "";
function current() {
  const now = made + Object.values(files()).map(f => statSync(f).mtimeMs).join();
  if (now !== mark) { id = releaseId(); mark = now; }
  return id;
}
async function state() {
  if (pushing) return { id, pushing: step };
  let error = broken;
  try { await lockPaths(); } catch (e) { error ||= e.message; }
  return { id: current(), error, branches: await branches(), ...await changes() };
}

// What the pill can do. main goes to Dev; any other branch goes to main, here on this computer.
const MOVES = {
  push: { builds: true, step: "Starting…", run: async () => { await lockPaths(true); return toDev("", t => { step = t; }); } },
  main: { builds: true, step: "Putting it into main…", run: () => toMain() },
  branch: { step: "Opening the branch…", run: name => toBranch(name) },
  new: { step: "Making the branch…", run: name => newBranch(name) },
};

// What the site keeps as files on this computer.
const SAVES = { "local/issue": saveIssue, "local/backup": backup };
const body = async q => { let size = 0; const all = []; for await (const c of q) { if ((size += c.length) > 50e6) throw new Error("too much"); all.push(c); } return Buffer.concat(all).toString("utf8"); };

const server = createServer(async (q, r) => {
  const send = (code, type, body) => { r.writeHead(code, { "content-type": type, "cache-control": "no-store" }); r.end(body); };
  const json = (code, v) => send(code, TYPES[".json"], JSON.stringify(v));
  try {
    // Only this computer's own pages may use it: another site can't, even under a name that points here.
    if (q.headers.host !== `localhost:${PORT}`) { if (q.headers.host === `127.0.0.1:${PORT}` && q.method === "GET") { r.writeHead(302, { location: HOME + "/" }); return r.end(); } return send(403, "text/plain", "Open " + HOME); }
    const f = new URL(q.url, HOME).pathname.slice(1) || "index.html";
    if (q.method === "POST" && SAVES[f]) {
      if (q.headers.origin !== HOME || q.headers["x-tdp-local"] !== "1") return send(403, "text/plain", "No");
      SAVES[f](JSON.parse(await body(q))); return json(200, {});
    }
    if (q.method === "POST") {
      const move = MOVES[f.replace(/^local\//, "")];
      if (!f.startsWith("local/") || !move || q.headers.origin !== HOME || q.headers["x-tdp-local"] !== "1") return send(403, "text/plain", "No");
      if (pushing) return json(409, { message: "Something else is still being done." });
      if (broken && move.builds) return json(409, { message: "The site doesn't build yet, so nothing was sent." });
      step = move.step; pushing = move.run(new URL(q.url, HOME).searchParams.get("name") || "");
      try { const done = await pushing; if (!move.builds) await watcher.rebuild().catch(() => {}); return json(200, done); }
      catch (e) { console.error(e.message, e.detail || ""); return json(500, { message: e.message, detail: e.detail }); }
      finally { pushing = null; }
    }
    if (q.method !== "GET") return send(405, "text/plain", "No");
    if (f === "local/state") return json(200, { ...await state(), v: 2, run: process.pid });
    if (f === "local/issues") return json(200, { issues: issues() });
    if (f === "local/backups") return json(200, { last: lastBackup() });
    if (/^dev(\/|$)/.test(f)) { r.writeHead(302, { location: DEV + new URL(q.url, HOME).search }); return r.end(); }
    if (f === "local/bar.css") return send(200, TYPES[".css"], ["src/pill.css", "tools/local/bar.css"].map(p => readFileSync(p, "utf8")).join("\n"));
    const built = f.match(/^releases\/[0-9a-f]{10}\/(.+)$/);
    const file = f === "boot.js" ? "tools/local/boot.js" : f === "local/pill.js" ? "src/pill.js" : built ? files()[built[1]] : /^(index\.html|config\.js|assets\/(themes\/)?[\w.-]+)$/.test(f) ? f : null;
    if (!file || !existsSync(file)) return send(404, "text/plain", "Not found");
    send(200, TYPES[extname(file)] || "application/octet-stream", readFileSync(file));
  } catch (e) { console.error(e); if (!r.headersSent) json(500, { message: "Local ran into a problem.", detail: String(e.message) }); }
});
await watcher.rebuild().catch(() => {}); // the first page needs the files
server.on("error", e => {
  if (e.code !== "EADDRINUSE") throw e;
  console.log(`Something already runs at ${HOME}, most likely Local itself.`); openPage(); setTimeout(() => process.exit(3), 1500);
});
server.listen(PORT, "127.0.0.1", async () => { await watcher.watch(); console.log(`\n  DataStreak, Local: ${HOME}\n  Keep this window open while you use it. Close it to stop.\n`); openPage(); });
// tools/local.mjs asks for a fresh start when the code under tools/ changed.
process.on("message", async m => { if (m !== "restart") return; while (pushing) await new Promise(ok => setTimeout(ok, 300)); console.log("Local has new code. Starting again."); process.exit(0); });
process.on("disconnect", () => process.exit());
