// npm start: the site from the files on this computer, at http://localhost:5317. Nothing goes to GitHub until main is pushed to Dev from its pill.
// Sign-in, progress and notes are the real ones, shared with Dev and Live. The app itself doesn't know about Local:
// it gets tools/local/boot.js in place of boot.js, which also adds Local's pill.
import { execFile } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { extname } from "node:path";
import { context } from "esbuild";
import { newBranch, toBranch, toMain } from "./branch.mjs";
import { options } from "./build.mjs";
import { branches, changes } from "./git.mjs";
import { lock } from "./lock.mjs";
import { FILES, releaseId } from "./release.mjs";
import { toDev } from "./to-dev.mjs";

process.chdir(new URL("..", import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1").replaceAll("%20", " "));
const PORT = +process.env.PORT || 5317, HOME = `http://localhost:${PORT}`, DEV = "https://eavom.github.io/the-data-path/dev/";
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8", ".svg": "image/svg+xml", ".json": "application/json" };
const openPage = () => { if (process.argv.includes("--open")) execFile(...{ win32: ["cmd", ["/c", "start", "", HOME]], darwin: ["open", [HOME]] }[process.platform] || ["xdg-open", [HOME]], () => {}); };

// build/ follows src/ and keeps the last version that worked: esbuild itself would remove it when something breaks.
let broken = "", made = 0;
const watcher = await context({ ...options, write: false, logLevel: "silent", plugins: [{ name: "tell", setup(b) { b.onEnd(r => {
  const e = r.errors[0]; broken = e ? `${e.location ? `${e.location.file}, line ${e.location.line}: ` : ""}${e.text}` : ""; made++;
  if (!e) { mkdirSync("build", { recursive: true }); for (const f of r.outputFiles) writeFileSync(f.path, f.contents); }
  console.log(new Date().toLocaleTimeString(), broken ? "Didn't build. " + broken : "Built.");
}); } }] });

// The readable paths, if they're on this computer, are locked again when they change. content/.sent.json remembers which text paths/*.enc holds.
const SENT = "content/.sent.json", seen = {};
async function lockPaths() {
  let sent; try { sent = JSON.parse(readFileSync(SENT, "utf8")); } catch { sent = null; }
  const now = {};
  for (const id of ["beginner", "roadmap"]) {
    const f = `content/${id}.html`; if (!existsSync(f)) return;
    const at = statSync(f).mtimeMs; if (seen[id]?.at !== at) seen[id] = { at, sum: createHash("sha256").update(readFileSync(f)).digest("hex") };
    now[id] = seen[id].sum;
  }
  const changed = sent ? Object.keys(now).filter(id => now[id] !== sent[id]) : [];
  if (changed.length) {
    const config = readFileSync("config.js", "utf8"), value = k => config.match(new RegExp(k + ': "([^"]+)"'))[1];
    const r = await fetch(`https://firestore.googleapis.com/v1/projects/${value("projectId")}/databases/(default)/documents/public/key?key=${value("apiKey")}`);
    if (!r.ok) throw new Error("Couldn't get the key that locks the paths.");
    const jwk = JSON.parse((await r.json()).fields.jwk.stringValue);
    for (const id of changed) { writeFileSync(`paths/${id}.enc`, await lock(id, readFileSync(`content/${id}.html`), jwk)); console.log(`Locked ${id}.`); }
  }
  if (!sent || changed.length) writeFileSync(SENT, JSON.stringify(now));
}

let id = "", mark = "", pushing = null, step = "";
function current() {
  const now = made + Object.values(FILES).map(f => statSync(f).mtimeMs).join();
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
  push: { builds: true, step: "Starting…", run: () => toDev("", t => { step = t; }) },
  main: { builds: true, step: "Putting it into main…", run: () => toMain() },
  branch: { step: "Opening the branch…", run: name => toBranch(name) },
  new: { step: "Making the branch…", run: name => newBranch(name) },
};

const server = createServer(async (q, r) => {
  const send = (code, type, body) => { r.writeHead(code, { "content-type": type, "cache-control": "no-store" }); r.end(body); };
  const json = (code, v) => send(code, TYPES[".json"], JSON.stringify(v));
  try {
    // Only this computer's own pages may use it: another site can't, even under a name that points here.
    if (q.headers.host !== `localhost:${PORT}`) { if (q.headers.host === `127.0.0.1:${PORT}` && q.method === "GET") { r.writeHead(302, { location: HOME + "/" }); return r.end(); } return send(403, "text/plain", "Open " + HOME); }
    const f = new URL(q.url, HOME).pathname.slice(1) || "index.html";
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
    if (f === "local/state") return json(200, await state());
    if (/^dev(\/|$)/.test(f)) { r.writeHead(302, { location: DEV + new URL(q.url, HOME).search }); return r.end(); }
    if (f === "local/bar.css") return send(200, TYPES[".css"], ["src/pill.css", "tools/local/bar.css"].map(p => readFileSync(p, "utf8")).join("\n"));
    const built = f.match(/^releases\/[0-9a-f]{10}\/(.+)$/);
    const file = f === "boot.js" ? "tools/local/boot.js" : f === "local/pill.js" ? "src/pill.js" : built ? FILES[built[1]] : /^(index\.html|config\.js|assets\/[\w.-]+)$/.test(f) ? f : null;
    if (!file || !existsSync(file)) return send(404, "text/plain", "Not found");
    send(200, TYPES[extname(file)] || "application/octet-stream", readFileSync(file));
  } catch (e) { console.error(e); if (!r.headersSent) json(500, { message: "Local ran into a problem.", detail: String(e.message) }); }
});
server.on("error", e => {
  if (e.code !== "EADDRINUSE") throw e;
  console.log(`Something already runs at ${HOME}, most likely Local itself.`); openPage(); setTimeout(() => process.exit(), 1500);
});
server.listen(PORT, "127.0.0.1", async () => { await watcher.watch(); console.log(`\n  The Data Path, Local: ${HOME}\n  Keep this window open while you use it. Close it to stop.\n`); openPage(); });
