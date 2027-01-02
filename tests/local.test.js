// Local: the server on this computer, its pill, its branches, and Push to Dev, against a stand-in for GitHub. Nothing here can reach the real repository.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { execFileSync, spawn } from "node:child_process";
import { appendFileSync, cpSync, mkdirSync, mkdtempSync, readFileSync, renameSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { chromium } from "playwright";

const PORT = 5399, home = `http://localhost:${PORT}/`, dir = mkdtempSync(join(tmpdir(), "tdp-local-")), hub = join(dir, "hub.git"), pc = join(dir, "pc");
const git = (at, ...args) => execFileSync("git", ["-C", at, ...args], { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }).trim();
const onHub = f => git(hub, "show", "main:" + f), edit = (f, t) => appendFileSync(join(pc, f), t);
let server, browser, page;

before(async () => {
  const from = process.cwd();
  execFileSync("git", ["clone", "-q", "--bare", "--single-branch", from, hub]); git(hub, "branch", "-f", "main", "HEAD"); git(hub, "symbolic-ref", "HEAD", "refs/heads/main");
  execFileSync("git", ["clone", "-q", hub, pc]); git(pc, "config", "user.name", "T"); git(pc, "config", "user.email", "t@example.com");
  symlinkSync(join(from, "node_modules"), join(pc, "node_modules")); writeFileSync(join(pc, ".git/info/exclude"), "node_modules\n");
  // What's being tested may not be committed yet.
  for (const f of ["tools", "src", "paths", "package.json", ".gitattributes", "start-local.cmd"]) cpSync(join(from, f), join(pc, f), { recursive: true });
  git(pc, "add", "-A"); try { git(pc, "commit", "-qm", "Under test"); } catch { /* nothing new */ } git(pc, "push", "-q", "origin", "main");
  server = spawn(process.execPath, ["tools/local.mjs"], { cwd: pc, env: { ...process.env, PORT }, stdio: "ignore" });
  for (let i = 0; i < 100 && !(await fetch(home + "local/state").then(r => r.ok, () => false)); i++) await new Promise(r => setTimeout(r, 100));
  browser = await chromium.launch(); page = await browser.newPage(); page.setDefaultTimeout(20000);
  await page.route(u => u.hostname !== "localhost", r => r.abort());
  await page.goto(home); await page.waitForSelector("#tdp-signin");
});
after(async () => { await browser?.close(); server?.kill(); rmSync(dir, { recursive: true, force: true }); });
const says = t => page.waitForFunction(t => document.querySelector(".tdp-local p")?.textContent.includes(t), t);
const pick = async b => { if (await page.isHidden(".tdp-local .tp-panel")) await page.click(".tdp-local .tp-tag"); await page.selectOption("#tdp-branch", b); };
const press = async t => { if (await page.isHidden(".tdp-local .tp-panel")) await page.click(".tdp-local .tp-tag"); await page.click(`.tdp-local button:text-is("${t}")`); };

test("a change shows at once and stays on this computer", async () => {
  await says("No changes"); const was = git(hub, "rev-parse", "main"), made = git(pc, "rev-parse", "HEAD");
  edit("src/site.css", "\nbody{outline:3px solid rgb(1,2,3)}");
  await page.waitForFunction(() => getComputedStyle(document.body).outlineColor === "rgb(1, 2, 3)"); await says("1 change in Local");
  assert.match(await page.title(), /^Local · /);
  assert.equal(git(hub, "rev-parse", "main"), was); assert.equal(git(pc, "rev-parse", "HEAD"), made);
});

test("a roadmap without its locked copy yet doesn't stop Local", async () => {
  const f = join(pc, "paths/databricks.enc"); renameSync(f, join(dir, "away.enc"));
  try { const r = await fetch(home + "local/state"); assert.equal(r.status, 200); assert.ok((await r.json()).id); } finally { renameSync(join(dir, "away.enc"), f); }
});

test("the pill opens on a press, and closes on Escape or a press elsewhere", async () => {
  const panel = page.locator(".tdp-local .tp-panel"), tag = page.locator(".tdp-local .tp-tag");
  assert.match(await tag.textContent(), /^Localmain · 1$/); assert.equal(await panel.isVisible(), false);
  await tag.click(); await panel.waitFor(); await page.keyboard.press("Escape"); await panel.waitFor({ state: "hidden" });
  await tag.click(); await panel.waitFor(); await page.click("h1"); await panel.waitFor({ state: "hidden" });
});

test("code that doesn't build is named, and can't be sent", async () => {
  const f = join(pc, "src/env.js"), good = readFileSync(f); edit("src/env.js", "\nconst = 1;");
  await says("doesn't work yet"); assert.match(await page.textContent(".tdp-local ul"), /src\/env\.js, line \d+/);
  assert.equal((await fetch(home + "local/push", { method: "POST", headers: { origin: home.slice(0, -1), "x-tdp-local": "1" } })).status, 409);
  writeFileSync(f, good); await says("1 change in Local");
});

test("nobody else can use it", async () => {
  const push = headers => fetch(home + "local/push", { method: "POST", headers }).then(r => r.status);
  assert.equal(await push({ origin: "https://example.com", "x-tdp-local": "1" }), 403); assert.equal(await push({ origin: home.slice(0, -1) }), 403);
  for (const f of ["package.json", ".git/config", "content/beginner.html", "%2e%2e/hub.git/config"]) assert.equal((await fetch(home + f)).status, 404, f);
});

test("when GitHub can't be reached, the changes are still here", async () => {
  const was = git(pc, "rev-parse", "HEAD"); renameSync(hub, hub + "x");
  await press("Push to Dev →"); await press("Yes, push to Dev"); await says("Not on Dev.");
  renameSync(hub + "x", hub);
  // Reached, but refused at the end.
  writeFileSync(join(hub, "hooks/pre-receive"), "#!/bin/sh\nexit 1\n", { mode: 0o755 });
  await press("Try again"); await says("GitHub didn't accept it"); rmSync(join(hub, "hooks/pre-receive"));
  assert.equal(git(pc, "rev-parse", "HEAD"), was); assert.equal(git(pc, "status", "--porcelain"), "M src/site.css");
  await press("Close"); await says("1 change in Local");
});

test("Push to Dev needs a yes, takes in what's new on GitHub, and leaves Live alone", async () => {
  const other = join(dir, "other"); execFileSync("git", ["clone", "-q", hub, other]); git(other, "config", "user.name", "O"); git(other, "config", "user.email", "o@example.com");
  appendFileSync(join(other, "README.md"), "\nFrom elsewhere\n"); git(other, "commit", "-qam", "Elsewhere"); git(other, "push", "-q", "origin", "main");
  const live = onHub("live.json"), dev = JSON.parse(onHub("dev.json")).id, was = git(hub, "rev-parse", "main");
  await press("Push to Dev →"); assert.match(await page.textContent(".tdp-local ul"), /src\/site\.css/); await press("Cancel"); assert.equal(git(hub, "rev-parse", "main"), was);
  await press("Push to Dev →"); await press("Yes, push to Dev"); await says("It's on GitHub");
  const now = JSON.parse(onHub("dev.json")).id; assert.notEqual(now, dev); assert.match(onHub(`releases/${now}/site.css`), /outline:3px/);
  assert.match(onHub("src/site.css"), /outline/); assert.match(onHub("README.md"), /From elsewhere/); assert.equal(onHub("live.json"), live);
  assert.equal(git(pc, "status", "--porcelain"), ""); await press("Close"); await says("No changes");
});

test("a file Live uses directly is pointed out", async () => {
  edit("index.html", "\n"); await says("1 change in Local"); await press("Push to Dev →"); await says("Live uses index.html directly"); await press("Cancel"); git(pc, "checkout", "index.html");
});

test("the same lines changed on GitHub: nothing is sent or lost", async () => {
  const other = join(dir, "other"); git(other, "pull", "-q"); writeFileSync(join(other, "README.md"), "theirs\n"); git(other, "commit", "-qam", "Theirs"); git(other, "push", "-q", "origin", "main");
  writeFileSync(join(pc, "README.md"), "ours\n"); await says("1 change in Local"); await press("Push to Dev →"); await press("Yes, push to Dev"); await says("changed the same lines");
  assert.equal(readFileSync(join(pc, "README.md"), "utf8"), "ours\n"); assert.equal(onHub("README.md"), "theirs"); assert.equal(git(pc, "status", "--porcelain"), "M README.md"); await press("Close");
  git(pc, "checkout", "README.md"); git(pc, "pull", "-q"); await says("No changes");
});

test("files that already include GitHub's newest version are sent, and nobody's change is undone", async () => {
  const other = join(dir, "other"); writeFileSync(join(other, "README.md"), "theirs, again\n"); writeFileSync(join(other, "assets/new.txt"), "new\n"); appendFileSync(join(other, "src/frame.css"), "\n/* theirs */");
  git(other, "add", "-A"); git(other, "commit", "-qm", "Theirs, again"); git(other, "push", "-q", "origin", "main");
  mkdirSync(join(pc, "content"), { recursive: true }); writeFileSync(join(pc, "content/.base"), git(hub, "rev-parse", "main") + "\n"); writeFileSync(join(pc, "README.md"), "theirs, again, and ours\n");
  await says("1 change in Local"); await press("Push to Dev →"); await press("Yes, push to Dev"); await says("It's on GitHub"); await press("Close"); await says("No changes");
  assert.equal(onHub("README.md"), "theirs, again, and ours"); assert.equal(onHub("assets/new.txt"), "new"); assert.match(onHub("src/frame.css"), /theirs/); assert.equal(git(pc, "status", "--porcelain"), "");
});

const css = () => readFileSync(join(pc, "src/site.css"), "utf8"), opened = b => page.waitForFunction(b => document.querySelector("#tdp-signin") && document.querySelector("#tdp-branch")?.value === b, b);
const post = what => fetch(home + "local/" + what, { method: "POST", headers: { origin: home.slice(0, -1), "x-tdp-local": "1" } });

test("a new branch takes the changes with it, and only main can go to Dev", async () => {
  const was = git(hub, "for-each-ref"), main = git(pc, "rev-parse", "main");
  edit("src/site.css", "\nbody{outline-width:5px}"); await says("1 change in Local"); await pick("New branch…"); await page.fill(".tdp-local input", "main"); await press("Make it"); await says("already a branch");
  await page.fill(".tdp-local input", "try this"); await press("Make it"); await opened("try-this"); await says("1 change on try-this");
  assert.equal(await page.locator('.tdp-local button:has-text("Dev")').count(), 0);
  const r = await post("push"); assert.equal(r.status, 500); assert.match((await r.json()).message, /Only main goes to Dev/);
  for (const t of ["to-dev", "release", "go-live"]) assert.throws(() => execFileSync(process.execPath, [`tools/${t}.mjs`], { cwd: pc, stdio: "pipe" }), /Only main goes/, t);
  // Back on main the change isn't there; on its branch it still is.
  await pick("main"); await opened("main"); await says("No changes"); assert.doesNotMatch(css(), /outline-width:5px/);
  await pick("try-this"); await opened("try-this"); await says("1 change on try-this"); assert.match(css(), /outline-width:5px/);
  assert.equal(git(hub, "for-each-ref"), was); assert.equal(git(pc, "rev-parse", "main"), main);
});

test("a branch goes into main on this computer, then main goes to Dev, and the same branch can go on", async () => {
  const was = git(hub, "rev-parse", "main"), live = onHub("live.json");
  await press("Push to main →"); assert.match(await page.textContent(".tdp-local ul"), /src\/site\.css/); await press("Yes, push to main"); await says("Local's main now has"); assert.equal(git(hub, "rev-parse", "main"), was);
  await press("Open main"); await opened("main"); await says("1 change in Local"); await press("Push to Dev →"); await press("Yes, push to Dev"); await says("It's on GitHub"); await press("Close"); await says("No changes");
  assert.match(onHub("src/site.css"), /outline-width:5px/); assert.match(onHub(`releases/${JSON.parse(onHub("dev.json")).id}/site.css`), /outline-width:5px/); assert.equal(onHub("live.json"), live); assert.equal(git(hub, "branch", "--list", "try-this"), "");
  // The same line again, from the branch, while GitHub's main moved too.
  await pick("try-this"); await opened("try-this"); writeFileSync(join(pc, "src/site.css"), css().replace("outline-width:5px", "outline-width:6px")); await says("1 change on try-this");
  const other = join(dir, "other"); git(other, "pull", "-q"); appendFileSync(join(other, "README.md"), "\nMore\n"); git(other, "commit", "-qam", "More"); git(other, "push", "-q", "origin", "main");
  await press("Push to main →"); await press("Yes, push to main"); await press("Open main"); await opened("main"); await press("Push to Dev →"); await press("Yes, push to Dev"); await says("It's on GitHub"); await press("Close"); await says("No changes");
  assert.match(onHub("src/site.css"), /outline-width:6px/); assert.match(onHub("README.md"), /More/); assert.equal(git(pc, "status", "--porcelain"), "");
});

test("work on main and a branch from GitHub that's older than Local: nothing is lost", async () => {
  // As the design branches are: made before Local, and changed since.
  const other = join(dir, "other"), made = (name, file, text) => { git(other, "switch", "-qc", name, "eb6022b"); writeFileSync(join(other, file), text); git(other, "add", "-A"); git(other, "commit", "-qm", name); git(other, "push", "-q", "origin", name); };
  made("old-look", "assets/old.txt", "old\n"); made("design-old", "src/design.css", "h1{letter-spacing:9px}\n"); git(pc, "fetch", "-q");
  edit("src/site.css", "\nh2{color:red}"); await says("1 change in Local"); await page.waitForSelector('#tdp-branch option[value="old-look"]', { state: "attached" }); await pick("old-look"); await opened("old-look"); assert.equal(readFileSync(join(pc, "assets/old.txt"), "utf8"), "old\n");
  await says("1 change on old-look"); await pick("main"); await opened("main"); await says("1 change in Local"); assert.match(css(), /h2\{color:red\}/);
  await pick("design-old"); await says("is a theme now"); await press("Close"); await opened("main"); await says("1 change in Local");
});

test("a branch and main changed the same lines: main stays as it was, and so does the branch", async () => {
  await pick("try-this"); await opened("try-this"); writeFileSync(join(pc, "README.md"), "branch\n"); await says("on try-this"); await pick("main"); await opened("main"); writeFileSync(join(pc, "README.md"), "main\n"); await says("2 changes in Local");
  await pick("try-this"); await says("changed the same lines"); await press("Close"); await opened("try-this"); assert.equal(readFileSync(join(pc, "README.md"), "utf8"), "branch\n");
  const main = git(pc, "rev-parse", "main"); await press("Push to main →"); await press("Yes, push to main"); await says("Not in main."); assert.equal(git(pc, "rev-parse", "main"), main);
  assert.equal(readFileSync(join(pc, "README.md"), "utf8"), "branch\n"); await press("Close");
});

test("Local starts itself again when its own files change", async () => {
  await pick("main"); await opened("main"); const id = async () => (await (await fetch(home + "local/state")).json()).run, was = await id();
  appendFileSync(join(pc, "tools/local/server.mjs"), "\n// changed\n");
  for (let n = 0; n < 40 && (await id().catch(() => was)) === was; n++) await new Promise(r => setTimeout(r, 250));
  assert.notEqual(await id(), was);
});

test("issues and backups are files on this computer that git never sees", async () => {
  const send = (what, body) => fetch(home + "local/" + what, { method: "POST", headers: { origin: home.slice(0, -1), "x-tdp-local": "1" }, body: JSON.stringify(body) });
  const issue = { n: 4, title: "A: title", kind: "idea", status: "open", sum: "Short", body: "Long\n\n---\n- one", created: 1, updated: 2 };
  assert.equal((await send("issue", issue)).status, 200);
  const all = (await (await fetch(home + "local/issues")).json()); assert.deepEqual((all.issues || all).find(i => i.n === 4).title, "A: title");
  assert.match(readFileSync(join(pc, "content/issues/4.md"), "utf8"), /Long\n\n---\n- one/);
  assert.equal((await send("issue", { ...issue, n: "../x" })).ok, false);
  assert.equal((await fetch(home + "local/issue", { method: "POST", body: "{}" })).ok, false);
  assert.doesNotMatch(git(pc, "status", "--porcelain"), /issues|backups/);
});
