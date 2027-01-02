// Practice in a browser, against the Firebase emulators: SQL and Python really run, in the sealed frame. ENGINES names a node_modules folder that holds pyodide and sql.js, for a computer that can't reach the public copy.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { existsSync, readFileSync } from "node:fs";
import { extname } from "node:path";
import { chromium } from "playwright";
import { initializeTestEnvironment } from "@firebase/rules-unit-testing";
import { collectionGroup, getDocs } from "firebase/firestore";
import { QUESTIONS } from "../src/practice/list.js";

const TYPES = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".svg": "image/svg+xml", ".webp": "image/webp" }, SHOTS = process.env.SHOTS;
let env, server, base, browser, p;
const shot = (name, o) => SHOTS && p.screenshot({ path: `${SHOTS}/${name}.png`, ...o });
before(async () => {
  env = await initializeTestEnvironment({ projectId: "demo-tdp", firestore: { rules: readFileSync("firestore.rules", "utf8"), host: "127.0.0.1", port: 8080 } });
  server = createServer((q, r) => {
    let f = new URL(q.url, "http://x").pathname.slice(1) || "index.html";
    if (f === "config.js") { r.setHeader("content-type", TYPES[".js"]); return r.end('window.TDP_CONFIG={apiKey:"fake",authDomain:"localhost",projectId:"demo-tdp",appId:"x",emulators:{auth:"http://127.0.0.1:9099",firestorePort:8080}}'); }
    f = f.replace(/^releases\/\w+\//, "build/"); // what was built last
    if (f.includes("..") || !existsSync(f)) { r.statusCode = 404; return r.end(); } r.setHeader("content-type", TYPES[extname(f)] || "application/json"); r.end(readFileSync(f));
  }).listen(0);
  base = `http://localhost:${server.address().port}/`; browser = await chromium.launch(); const c = await browser.newContext({ viewport: { width: 1400, height: 900 } });
  await c.route(u => !["localhost", "127.0.0.1"].includes(u.hostname), r => { const m = /^https:\/\/cdn\.jsdelivr\.net\/npm\/([\w.-]+)@[\d.]+\/(.+)$/.exec(r.request().url()); return !m ? r.abort() : process.env.ENGINES ? r.fulfill({ body: readFileSync(`${process.env.ENGINES}/${m[1]}/${m[2]}`), headers: { "access-control-allow-origin": "*", "content-type": "application/octet-stream" } }) : r.continue(); });
  p = await c.newPage(); p.errs = []; p.on("pageerror", e => p.errs.push(e.message)); p.setDefaultTimeout(30000);
  await p.goto(base); await p.waitForSelector("#tdp-signin"); await p.evaluate(() => { window.TDP_TEST_USER = { sub: "9077", email: "pat@example.com", name: "Pat" }; }); await p.click("#tdp-signin");
  await p.waitForSelector(".pf-main form"); await p.fill("#pf-first", "Pat"); await p.check("[name=gender][value=none]", { force: true }); await p.click(".pf-main [type=submit]"); await p.waitForSelector(".tdp-bar");
});
after(async () => { await browser?.close(); server?.close(); await env?.cleanup(); });
const open = async id => { await p.goto(`${base}?p=practice${id ? "&q=" + id : ""}`); await p.waitForSelector(id?.startsWith("git") || id === "free-git" ? "#pr-cmd" : id ? ".pr-code textarea" : ".pr-set"); };
const press = async (code, how) => { await p.fill(".pr-code textarea", code); await p.click(`[data-do=${how}]`); await p.waitForFunction(() => document.querySelector("#pr-out").children.length && !document.querySelector(".pr-busy"), null, { timeout: 90000 }); return p.textContent("#pr-out"); };

test("every SQL, Python and Terraform question is solved by its answer", async () => {
  for (const q of QUESTIONS.filter(q => q.lang !== "git")) { await open(q.id); assert.match(await press(q.answer, "submit"), /Solved\. All test cases passed/, q.id); }
  await open(); assert.match(await p.textContent(".pr-langs"), /SQL 8\/8.*Python 8\/8.*Terraform 6\/6/); assert.deepEqual(p.errs, []);
});
test("a wrong answer shows what came out and what was expected", async () => {
  await open("sql-spend"); assert.match(await press("SELECT customer, 1, 2 FROM orders", "run"), /0 of 1 test cases passed.*Your result.*Expected/s); await shot("sql-wrong", { fullPage: true });
  await open("py-two-sum"); assert.match(await press("def two_sum(n, t):\n    return [0, 1]\n", "submit"), /2 of 4 test cases passed/); await shot("python-wrong", { fullPage: true });
});
test("SQL can't be injected, and changes nothing that lasts", async () => {
  await open("sql-paid-orders");
  for (const [c, why] of [["SELECT 1; DROP TABLE orders", /Only one statement/], ["DROP TABLE orders", /isn't allowed/], ["ATTACH 'x' AS y", /ATTACH isn't allowed/], ["SELECT ';' AS a /* ; */", /test cases passed/], ["WITH RECURSIVE a(n) AS (SELECT 1 UNION ALL SELECT n+1 FROM a) SELECT n FROM a", /5000 or more rows/]]) assert.match(await press(c, "run"), why, c);
  await open("free-sql"); await press("DROP TABLE orders; CREATE TABLE t (a); INSERT INTO t VALUES (7); SELECT a FROM t", "run"); assert.match(await press("SELECT count(*) AS n FROM orders", "run"), /3/);
});
test("Python can't reach the site, the network or eval, and an endless loop is stopped", async () => {
  await open("free-python");
  for (const [c, why] of [["print(eval('1'))", /eval isn't allowed/], ["import os", /import os isn't allowed/], ["import js", /isn't allowed/], ["from pyodide.code import run_js", /isn't allowed/], ["open('/etc/passwd')", /open isn't allowed/], ["().__class__.__bases__", /isn't allowed/], ["while True: print('x' * 100)", /prints too much/], ["1/0", /Line 1: ZeroDivisionError/], ["x = ", /Line 1/]]) assert.match(await press(c, "run"), why, c);
  // Past the word list, through a module that has sys in it: the frame around Python must still hold.
  const deep = await press("import re, json, collections\nm = collections._sys.modules\nout = []\ntry:\n    js = m['importlib'].import_module('js'); out.append(sorted(dir(js))[:3]); js.fetch\n    out.append('FETCH')\nexcept Exception as e: out.append(type(e).__name__)\ntry:\n    m['importlib'].import_module('pyodide.code').run_js('1+1'); out.append('EVAL')\nexcept Exception as e: out.append('no js')\nprint(out)", "run");
  assert.doesNotMatch(deep, /FETCH|EVAL|localStorage/); console.log("deep:", deep);
  assert.match(await press("while True: pass", "run"), /Stopped after 10 seconds/); assert.match(await press("print('back', 1 + 1)", "run"), /back 2/); assert.deepEqual(p.errs, []);
});
test("the frame has its own origin, no storage, no way out and no eval", async () => {
  await open("free-sql"); await press("SELECT 1", "run"); const f = p.frames().find(f => f !== p.mainFrame());
  // In a timer, because the test tool itself may use eval where the page may not.
  const got = await f.evaluate(async () => { await new Promise(ok => setTimeout(ok, 50)); const t = async fn => { try { return "OPEN " + (await fn()); } catch (e) { return "closed"; } }; return { origin: self.origin, storage: await t(() => localStorage.length), cookie: await t(() => document.cookie), parent: await t(() => parent.document.title), net: await t(() => fetch("https://example.com/")), here: await t(() => fetch(document.referrer || "http://localhost/")), eval: await new Promise(ok => setTimeout(async () => ok(await t(() => (0, eval)("1"))))), fn: await new Promise(ok => setTimeout(async () => ok(await t(() => new Function("return 1")())))) }; });
  assert.deepEqual(got, { origin: "null", storage: "closed", cookie: "closed", parent: "closed", net: "closed", here: "closed", eval: "closed", fn: "closed" });
});
test("markup in what code gives back stays text", async () => {
  await open("free-sql"); await press("SELECT '<img src=x onerror=\"window.hacked=1\">' AS \"<script>window.hacked=1</script>\"", "run"); await open("free-python"); await press("print('<img src=x onerror=\"window.hacked=1\">')", "run");
  await open("free-git"); await p.fill("#pr-cmd", "echo '<img src=x onerror=\"window.hacked=1\">'"); await p.press("#pr-cmd", "Enter"); await p.fill("#pr-cmd", "git switch -c \"<b>x</b>\""); await p.press("#pr-cmd", "Enter");
  assert.equal(await p.locator("#site :is(#pr-out,#pr-lines,#pr-pic) :is(img,script,b)").count(), 0); assert.equal(await p.evaluate(() => window.hacked), undefined);
});
test("a Git question is solved in the terminal, conflict and all, and comes back after a reload", async () => {
  await open("git-conflict"); const run = async c => { await p.fill("#pr-cmd", c); await p.press("#pr-cmd", "Enter"); };
  await run("git merge retry"); assert.match(await p.textContent("#pr-lines"), /CONFLICT/); await shot("git-conflict", { fullPage: true }); await p.click('[data-file="config.txt"]'); assert.match(await p.inputValue("#pr-ft"), /<<<<<<< HEAD/);
  await p.fill("#pr-ft", "timeout=60\nretries=3"); await p.click(".pr-file [type=submit]"); await run("git add config.txt"); await run("git commit"); await p.waitForSelector("#pr-done .good"); await shot("git-solved", { fullPage: true });
  await p.reload(); await p.waitForSelector("#pr-done .good"); assert.match(await p.textContent("#pr-ok"), /Solved/); assert.deepEqual(p.errs, []);
});
test("answers are saved to the account, and an unfinished one is there again", async () => {
  await open("py-clean"); await p.fill(".pr-code textarea", "# half"); await p.waitForTimeout(3500); let d;
  await env.withSecurityRulesDisabled(async c => { d = (await getDocs(collectionGroup(c.firestore(), "me"))).docs.find(x => x.id === "practice")?.data(); });
  assert.equal(d["py-clean"].code, "# half"); assert.match(d["py-clean"].ok, /^\d{4}-\d\d-\d\d$/); await p.evaluate(() => { for (const k of Object.keys(localStorage)) if (k.startsWith("tdp-my:")) localStorage.removeItem(k); }); await open("py-clean"); await p.waitForTimeout(1500); await p.reload(); await p.waitForSelector(".pr-code textarea"); assert.equal(await p.inputValue(".pr-code textarea"), "# half");
});
test("it fits a phone", async () => {
  await p.setViewportSize({ width: 375, height: 800 });
  for (const id of ["", "sql-latest", "git-rebase"]) { await open(id); assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), id); await shot("phone-" + (id || "list")); }
  await p.setViewportSize({ width: 1400, height: 900 }); await open(); await shot("list"); await open("git-rebase"); await shot("git-start"); await open("tf-for-each"); await press(QUESTIONS.find(q => q.id === "tf-for-each").answer, "submit"); await shot("terraform", { fullPage: true });
});
