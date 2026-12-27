// npm start: runs Local (tools/local/server.mjs) and starts it again whenever the code under tools/ changes,
// so that nobody has to close this window for a new version. This file itself is kept small, because only it can't be replaced while it runs.
import { spawn } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

process.chdir(fileURLToPath(new URL("..", import.meta.url)));
// What the code says, not when it was saved: going to another branch and back writes the same files again.
const mark = () => { try { const h = createHash("sha256"); for (const f of readdirSync("tools", { recursive: true }).filter(f => f.endsWith(".mjs")).sort()) h.update(f).update(readFileSync("tools/" + f)); return h.digest("hex"); } catch { return was; } };
let was = "", seen = "", server = null, first = true;
was = seen = mark();

function start() {
  server = spawn(process.execPath, ["tools/local/server.mjs", ...first ? process.argv.slice(2) : []], { stdio: ["inherit", "inherit", "inherit", "ipc"] });
  first = false;
  server.on("exit", code => {
    server = null;
    if (code === 3) process.exit(); // Local already runs in another window
    if (code !== 0) console.log("Local stopped because of an error in its own code. It starts again when that code changes.");
    else start();
  });
}
start();
setInterval(() => {
  const now = mark(), still = now === seen; seen = now;
  if (now === was || !still) return; // wait until nothing is being written
  was = now;
  if (!existsSync("tools/local/server.mjs")) return; // a branch from before this file: the server that runs can show it
  if (server) server.send("restart"); else start(); // it stops once whatever it's doing is done
}, 1000);
