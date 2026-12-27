// Drives the built site in a browser against the Firebase emulators, with two small stand-in paths,
// or with the real ones when content/ exists.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { existsSync, readFileSync } from "node:fs";
import { extname } from "node:path";
import { chromium } from "playwright";
import { lock } from "../tools/lock.mjs";
import { releaseId, withRelease } from "../tools/release.mjs";
import { initializeTestEnvironment } from "@firebase/rules-unit-testing";
import { doc, setDoc, getDoc, deleteDoc } from "firebase/firestore";

const PROJECT = "demo-tdp", TYPES = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".svg": "image/svg+xml" };
const real = existsSync("content/roadmap.html");
let env, server, base, browser, locked, files = {}; // files: what a newer deploy would hold, as { file: text }
const CUR = JSON.parse(readFileSync("dev.json", "utf8")).id;
const publish = async jwk => { locked = {}; for (const p of ["roadmap", "beginner"]) locked[`${p}.enc`] = await lock(p, real ? readFileSync(`content/${p}.html`) : `<h1>${p}</h1>`, JSON.parse(jwk)); };

before(async () => {
  env = await initializeTestEnvironment({ projectId: PROJECT, firestore: { rules: readFileSync("firestore.rules", "utf8"), host: "127.0.0.1", port: 8080 } });
  const pair = await crypto.subtle.generateKey({ name: "RSA-OAEP", modulusLength: 3072, publicExponent: new Uint8Array([1, 0, 1]), hash: "SHA-256" }, true, ["encrypt", "decrypt"]);
  const out = async k => JSON.stringify(await crypto.subtle.exportKey("jwk", k));
  await env.withSecurityRulesDisabled(async c => { await setDoc(doc(c.firestore(), "content/key"), { jwk: await out(pair.privateKey) }); });
  await publish(await out(pair.publicKey));
  server = createServer((q, r) => {
    let f = new URL(q.url, "http://x").pathname.slice(1) || "index.html";
    if (f === "config.js") { r.setHeader("content-type", TYPES[".js"]); return r.end(`window.TDP_CONFIG={apiKey:"fake",authDomain:"localhost",projectId:"${PROJECT}",appId:"x",emulators:{auth:"http://127.0.0.1:9099",firestorePort:8080}}`); }
    // As on GitHub Pages: a browser may keep what it got for ten minutes.
    r.setHeader("cache-control", "max-age=600");
    if (f.endsWith("/")) f += "index.html";
    if (f === "live.json" && !files[f]) files[f] = JSON.stringify({ id: CUR, at: 1000 });
    if (files[f]) { r.setHeader("content-type", "application/json"); return r.end(files[f]); }
    // Any release made of letters only stands for a copy of the one under test.
    f = f.replace(/^releases\/[a-f]{10}\//, `releases/${CUR}/`);
    const enc = f.match(/^releases\/\w+\/paths\/(.+)$/); if (enc) return r.end(locked[enc[1]]);
    if (f.includes("..") || !existsSync(f)) { r.statusCode = 404; return r.end(); }
    r.setHeader("content-type", TYPES[extname(f)] || "text/plain"); r.end(readFileSync(f));
  }).listen(0);
  base = `http://localhost:${server.address().port}/`;
  browser = await chromium.launch();
});
after(async () => { await browser.close(); server.close(); await env.cleanup(); });

async function open(width = 1200) {
  const c = await browser.newContext({ viewport: { width, height: 850 } });
  // Only the local servers are needed; fonts and the like are left out.
  await c.route(u => !["localhost", "127.0.0.1"].includes(u.hostname), r => r.abort());
  const p = await c.newPage(); p.errs = []; p.on("pageerror", e => p.errs.push(e.message)); p.setDefaultTimeout(15000);
  return p;
}
const person = (p, name, id = name) => p.evaluate(u => { window.TDP_TEST_USER = u; }, { sub: id, email: name + "@example.com", name });
async function signIn(p, name, id) {
  await p.waitForSelector("#tdp-signin"); await person(p, name, id);
  await p.click("#tdp-signin"); await p.waitForSelector(".tdp-bar");
}
const ticked = () => { const k = Object.keys(localStorage).find(k => k.startsWith("tdp-roadmap")); return k ? Object.keys(JSON.parse(localStorage[k]).done).length : 0; };
const progressDocs = async () => { let out; await env.withSecurityRulesDisabled(async c => { const { collectionGroup, getDocs } = await import("firebase/firestore"); out = (await getDocs(collectionGroup(c.firestore(), "roadmap"))).docs.map(d => [d.ref.path, d.data()]); }); return out; };

test("nothing of a path is served before sign-in", async () => {
  const p = await open(); await p.goto(base + "?p=roadmap");
  await p.waitForSelector("#tdp-signin");
  assert.equal(await p.locator("#tdp-path").count(), 0);
  assert.match(await p.textContent("#tdp-msg"), /Sign in to open/);
  await p.context().close();
});

test("two readers on one browser keep separate progress, and it follows them to a new browser", { skip: !real }, async () => {
  const p = await open(); await p.goto(base); await signIn(p, "ann");
  await p.goto(base + "?p=roadmap"); await p.waitForSelector("#tdp-path:not([hidden]) [data-done]");
  await p.locator("[data-done]").first().click();
  for (let i = 0; i < 40 && !(await progressDocs()).length; i++) await p.waitForTimeout(100);
  await p.goto(base + "?p=beginner#help"); await p.waitForSelector("#bin");
  await p.goto(base + "?p=roadmap"); await p.waitForSelector("#tdp-path:not([hidden]) [data-done]");
  const docs = await progressDocs(); assert.equal(docs.length, 1); assert.equal(Object.keys(docs[0][1].done).length, 1);

  await tap(p, "#tdp-out"); await p.waitForSelector("#tdp-signin");
  assert.equal(await p.evaluate(() => Object.keys(localStorage).filter(k => /^tdp-(roadmap|beginner)/.test(k)).length), 0);
  await signIn(p, "bob"); await p.goto(base + "?p=roadmap"); await p.waitForSelector("#tdp-path:not([hidden]) [data-done]");
  assert.equal(await p.evaluate(ticked), 0);
  assert.deepEqual(p.errs, []);

  const q = await open(360); await q.goto(base); await signIn(q, "ann"); await q.goto(base + "?p=roadmap");
  await q.waitForSelector("#tdp-path:not([hidden]) [data-done]");
  assert.equal(await q.evaluate(ticked), 1);
  assert.ok(await q.evaluate(() => document.documentElement.scrollWidth <= innerWidth), "fits a phone");
  if (process.env.SHOTS) { await q.screenshot({ path: process.env.SHOTS + "/phone.png" }); await p.screenshot({ path: process.env.SHOTS + "/roadmap.png" }); await p.goto(base + "?p=beginner"); await p.waitForSelector("#tdp-path:not([hidden])"); await p.screenshot({ path: process.env.SHOTS + "/beginner.png" }); await p.goto(base); await p.waitForSelector(".tdp-acct"); await p.screenshot({ path: process.env.SHOTS + "/home.png" }); await tap(p, "#tdp-out"); await p.waitForSelector("#tdp-signin"); await p.screenshot({ path: process.env.SHOTS + "/landing.png" }); }
  await p.context().close(); await q.context().close();
});

test("a beginner step is saved to the account", { skip: !real }, async () => {
  const p = await open(); await p.goto(base); await signIn(p, "cat"); await p.goto(base + "?p=beginner#story");
  await p.waitForSelector("[data-story]"); await p.locator("[data-story]").first().fill("my story");
  await p.waitForFunction(() => /Saved to your account/.test(document.querySelector("#sync").textContent));
  await p.waitForTimeout(1200); await p.evaluate(() => localStorage.removeItem(Object.keys(localStorage).find(k => k.startsWith("tdp-beginner"))));
  await p.reload(); await p.waitForSelector("[data-story]");
  assert.equal(await p.locator("[data-story]").first().inputValue(), "my story"); assert.deepEqual(p.errs, []);
  await p.context().close();
});

test("a reader can delete everything", async () => {
  const p = await open(); await p.goto(base); await signIn(p, "dan");
  await env.withSecurityRulesDisabled(async c => {
    const uid = await p.evaluate(() => Object.keys(localStorage).filter(k => k.startsWith("firebase:authUser")).map(k => JSON.parse(localStorage[k]).uid)[0]);
    await setDoc(doc(c.firestore(), "users", uid, "roadmap", "progress"), { done: {}, mark: "dan" });
  });
  await p.goto(base); await p.click(".tdp-acct summary"); await person(p, "dan");
  await p.click("#tdp-del"); await p.click("#tdp-del"); await p.waitForSelector("#tdp-signin");
  assert.equal((await progressDocs()).filter(d => d[1].mark === "dan").length, 0);
  await p.context().close();
});

test("only the owner can set up publishing, and files locked with that key open", async () => {
  await env.withSecurityRulesDisabled(async c => { await deleteDoc(doc(c.firestore(), "content/key")); });
  const p = await open(); await p.goto(base); await signIn(p, "gil"); await p.goto(base + "publish.html");
  await p.click("#go"); await p.waitForFunction(() => /Firebase refused/.test(document.querySelector("#m").textContent));
  await p.goto(base + "?p=roadmap"); await p.waitForFunction(() => /hasn't been published/.test(document.querySelector("#tdp-wait")?.textContent));
  await p.context().close();

  const q = await open(); await q.goto(base); await signIn(q, "owner", "23267418"); await q.goto(base + "publish.html");
  const key = async () => { let d; await env.withSecurityRulesDisabled(async c => { d = (await getDoc(doc(c.firestore(), "public/key"))).data().jwk; }); return d; };
  const go = async () => { await q.click("#go"); await q.waitForFunction(() => /is set up/.test(document.querySelector("#m").textContent)); };
  await go(); const first = await key();
  assert.equal(JSON.parse(first).d, undefined, "the public half holds no private part");
  await q.reload(); await go(); assert.equal(await key(), first);
  await publish(first); await q.goto(base + "?p=roadmap"); await q.waitForSelector("#tdp-path:not([hidden]) #view", { state: "attached" });
  assert.deepEqual(q.errs, []); await q.context().close();
});

const uidOf = p => p.evaluate(() => Object.keys(localStorage).filter(k => k.startsWith("firebase:authUser")).map(k => JSON.parse(localStorage[k]).uid)[0]);
const stored = async (uid, col) => { let out; await env.withSecurityRulesDisabled(async c => { const { getDocs, collection } = await import("firebase/firestore"); out = (await getDocs(collection(c.firestore(), "users", uid, col))).docs.map(d => ({ ...d.data(), id: d.id })); }); return out; };
const shot = async (p, name, opts) => { if (process.env.SHOTS) await p.screenshot({ path: `${process.env.SHOTS}/${name}.png`, ...opts }); };
// A design may keep a button in a menu.
const tap = async (p, sel) => { await p.waitForSelector(sel, { state: "attached" }); await p.evaluate(s => { const d = document.querySelector(s).closest("details"); if (d) d.open = true; }, sel); await p.click(sel); };
const fits = async p => { await p.setViewportSize({ width: 360, height: 800 }); assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), "fits a phone"); };

test("the Notes page files notes under coloured tags", async () => {
  const p = await open(); await p.goto(base + "?p=notes"); await signIn(p, "eve");
  await p.waitForSelector("#n-body:not([hidden])");
  const addTag = async (name, color) => { await p.fill("#t-name", name); await p.check(`[name=t-color][value="${color}"]`); await p.click("#t-add"); await p.waitForSelector(`#t-list .n-chip:has(svg):text-is("${name}")`); };
  await addTag("SQL", 5); await addTag("Spark", 1);
  await p.fill("#t-name", "sql"); await p.click("#t-add"); assert.match(await p.textContent("#t-msg"), /already have the tag "SQL"/);
  await p.fill("#t-name", "");
  const f = s => p.locator("#n-new " + s), pick = n => f(`[data-nb=pick]:has-text("${n}")`).click();

  await f("[data-f=text]").fill("<b>ROW_NUMBER</b> has no ties, see https://www.notion.so/x."); await f("[data-f=title]").fill("Window functions");
  await f("[type=submit]").click(); assert.match(await f(".n-msg").textContent(), /at least one tag/); assert.equal(await p.locator("#n-list .n-note").count(), 0);
  await pick("SQL"); await pick("Spark"); await f("[type=submit]").click(); await p.waitForSelector(".n-note");
  await p.waitForFunction(() => !document.querySelector("#n-new [data-f=text]").value); // saved, and the form is empty again
  await f("[data-f=text]").fill("Shuffle moves rows"); await pick("Spark"); await f("[type=submit]").click();
  await p.waitForFunction(() => document.querySelectorAll("#n-list .n-note").length === 2);
  await shot(p, "notes", { fullPage: true }); await fits(p); await p.setViewportSize({ width: 1200, height: 850 });

  await p.reload(); await p.waitForSelector(".n-note");
  await p.click('#n-filter button:has-text("SQL")');
  assert.deepEqual(await p.locator(".n-note h3").allTextContents(), ["Window functions"]);
  assert.match(await p.textContent(".n-note .n-text"), /^<b>ROW_NUMBER<\/b> has no ties/); assert.equal(await p.getAttribute(".n-note .n-text a", "href"), "https://www.notion.so/x");
  await p.click('#n-filter button:has-text("SQL")');

  await p.click('[aria-label="Delete Spark"]'); assert.match(await p.textContent("#t-msg"), /only tag on one note/);
  const row = p.locator(".n-note", { hasText: "Shuffle moves" }); await row.locator("[data-nb=edit]").click();
  await p.click('.n-note form [data-nb=pick]:has-text("SQL")'); await p.click(".n-note form [type=submit]"); await p.waitForFunction(() => !document.querySelector(".n-note form"));
  await p.click('[aria-label="Delete Spark"]'); await p.click('[aria-label="Delete Spark"]');
  await p.waitForFunction(() => document.querySelectorAll("#t-list .n-word").length === 1);
  assert.equal(await p.locator('.n-note .n-chip:text-is("SQL")').count(), 2);
  await p.locator("[data-nb=del]").first().click(); await p.locator("[data-nb=del]").first().click();
  await p.waitForFunction(() => document.querySelectorAll(".n-note").length === 1);
  await p.reload(); await p.waitForSelector(".n-note"); assert.equal(await p.locator(".n-note").count(), 1);
  assert.deepEqual(p.errs, []); await p.context().close();
});

test("notes are taken inside steps, sessions and projects, and stay linked to them", { skip: !real }, async () => {
  const p = await open(); await p.goto(base); await signIn(p, "hal"); const uid = await uidOf(p);
  await p.goto(base + "?p=beginner#step-select"); await p.waitForSelector("#tdp-pill:not([hidden])");
  assert.equal(await p.textContent("#tdp-pill"), "Add a note"); await p.click("#tdp-pill");
  const d = s => p.locator("#tdp-drawer " + s);
  // A tag typed while writing is made and used on saving.
  await d("[data-f=text]").fill("SELECT picks columns"); await d("[data-f=name]").fill("SQL"); await d("[type=submit]").click();
  await p.waitForSelector('#tdp-drawer .n-note .n-chip:has(svg):text-is("SQL")');
  await d("[data-nb=new]").click(); await d("[data-f=text]").fill("Second note"); await d("[data-nb=pick]").click(); await d("[data-f=name]").fill("Basics"); await d("[data-nb=addtag]").click(); await d("[type=submit]").click();
  await p.waitForFunction(() => document.querySelectorAll("#tdp-drawer .n-note").length === 2);
  await shot(p, "step-notes"); await fits(p); await shot(p, "step-notes-phone"); await p.setViewportSize({ width: 1200, height: 850 });
  // Another step has its own notes, and an unfinished one is still there on coming back.
  await p.evaluate(() => { location.hash = "step-where"; }); await p.waitForFunction(() => !document.querySelector("#tdp-drawer .n-note"));
  await d("[data-f=text]").fill("half written"); await p.evaluate(() => { location.hash = "project-p1"; }); await p.waitForFunction(() => /project|Day/i.test(document.querySelector(".d-where").textContent) && !document.querySelector("#tdp-drawer textarea").value);
  await d("[data-f=text]").fill("Project idea"); await d('[data-nb=pick]:has-text("SQL")').click(); await d("[type=submit]").click(); await p.waitForSelector('#tdp-drawer .n-note:has-text("Project idea")');
  await p.evaluate(() => { location.hash = "step-where"; }); await p.waitForFunction(() => document.querySelector("#tdp-drawer textarea")?.value === "half written");
  await d("[data-nb=cancel]").click(); await d(".d-close").click();

  await p.goto(base + "?p=roadmap#week-1"); await p.waitForSelector("#tdp-path:not([hidden]) #view [data-open=w1d1]");
  await p.click('#view button[data-open="w1d1"]'); await p.fill("#nbx [data-f=text]", "Session note"); await p.click('#nbx [data-nb=pick]:has-text("Basics")'); await p.click("#nbx [type=submit]");
  await p.waitForSelector("#nbx .n-note"); await shot(p, "session-notes"); await p.click("#nclose"); assert.equal(await p.textContent('#view button[data-open="w1d1"]'), "Notes (1)");
  await p.click("#tdp-pill"); assert.match(await d(".d-where").textContent(), /Week 1/); await d(".d-close").click();
  await p.evaluate(() => { location.hash = "projects"; }); await p.locator('button[data-open^="p_"]').first().click(); await p.waitForSelector("#nbx textarea"); await p.click("#nclose");

  assert.deepEqual((await stored(uid, "notes")).map(n => n.id.split("~").slice(0, 2).join("~")).sort(), ["beginner~project-p1", "beginner~step-select", "beginner~step-select", "roadmap~w1d1"]);
  await p.goto(base + "?p=notes"); await p.waitForSelector('.n-from:has-text("Map the target")');
  await p.selectOption("#n-where", "roadmap"); assert.equal(await p.locator(".n-note").count(), 1);
  await p.click('.n-from a'); await p.waitForSelector('#dlg:not([hidden]) .n-note:has-text("Session note")');
  assert.deepEqual(p.errs, []); await p.context().close();
});

test("notes from the old untagged boxes move over once, with nothing lost", { skip: !real }, async () => {
  const p = await open(); await p.goto(base); await signIn(p, "ivy"); const uid = await uidOf(p);
  await env.withSecurityRulesDisabled(async c => {
    await setDoc(doc(c.firestore(), "users", uid, "roadmap", "n_w1d1"), { t: "x".repeat(25000), l: "https://www.notion.so/y", u: "2026-12-20T10:00:00.000Z" });
    await setDoc(doc(c.firestore(), "users", uid, "beginner", "path2"), { done: { job: 1 }, note: { 3: "joins were hard" } });
  });
  for (const at of ["?p=beginner#day-3", "?p=roadmap", "?p=beginner#day-3"]) { await p.goto(base + at); await p.waitForSelector("#tdp-path:not([hidden])"); }
  await p.click("#tdp-pill"); await p.waitForSelector('#tdp-drawer .n-note:has-text("joins were hard") .n-chip:text-is("Earlier notes")');
  const notes = await stored(uid, "notes"); assert.equal(notes.length, 3);
  assert.equal(notes.filter(n => n.id.startsWith("roadmap~w1d1~")).map(n => n.text.length).reduce((a, b) => a + b), 25000 + 1 + 23);
  assert.deepEqual((await stored(uid, "roadmap")).filter(d => d.id.startsWith("n_")), []);
  const page = (await stored(uid, "beginner"))[0]; assert.equal(page.done.job, 1); assert.ok(!Object.keys(page.note || {}).length);
  assert.deepEqual(p.errs, []); await p.context().close();
});

test("search finds paths and notes, and opens the exact place", { skip: !real }, async () => {
  const p = await open(); await p.goto(base); await signIn(p, "fay");
  const uid = await p.evaluate(() => Object.keys(localStorage).filter(k => k.startsWith("firebase:authUser")).map(k => JSON.parse(localStorage[k]).uid)[0]);
  await env.withSecurityRulesDisabled(async c => {
    const put = (path, d) => setDoc(doc(c.firestore(), "users/" + uid + "/" + path), d);
    await put("keywords/k1", { name: "Tuning", color: 1 });
    await put("notes/n1", { title: "Broadcast rule", text: "Small table goes to every executor", keywords: ["k1"], created: 1, updated: 1 });
    await put("roadmap/n_w1d1", { t: "remember zanzibar", l: "", u: "" });
  });
  await p.goto(base + "?p=search#adv=1"); await p.waitForSelector("#s-more:not([hidden])");
  await p.goto(base); await p.click('.tdp-bar a:has-text("Search")'); await p.waitForFunction(() => /Type a word/.test(document.querySelector("#s-msg")?.textContent));
  assert.ok(await p.locator("#s-more").isHidden());
  const search = async q => { await p.fill("#s-q", q); await p.click('#s-form button:text-is("Search")'); };
  const titles = () => p.locator(".s-hit h2").allTextContents();

  await search("broadcast"); assert.ok((await titles()).includes("Broadcast rule"));
  assert.ok(await p.locator('.s-hit a[href^="?p=beginner"]').count() && await p.locator('.s-hit a[href^="?p=roadmap"]').count());
  await p.click("#s-adv"); await p.click('#s-words [data-nb=tag]:has-text("Tuning")'); assert.deepEqual(await titles(), ["Broadcast rule"]);
  if (process.env.SHOTS) { await p.click("#s-clear"); await p.waitForTimeout(100); await p.screenshot({ path: process.env.SHOTS + "/search.png" }); await p.setViewportSize({ width: 360, height: 800 }); await p.screenshot({ path: process.env.SHOTS + "/search-phone.png", fullPage: false }); assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), "fits a phone"); await p.setViewportSize({ width: 1200, height: 850 }); await p.click('#s-words [data-nb=tag]:has-text("Tuning")'); }
  await p.click('.s-hit a:has-text("Broadcast rule")'); await p.waitForSelector('.n-note.tdp-found:has-text("Broadcast rule")');
  await p.goBack(); await p.waitForSelector(".s-hit"); assert.deepEqual(await titles(), ["Broadcast rule"]);

  await p.click("#s-clear"); await p.check('[name=kind][value=lesson]'); await p.check('[name=src][value=roadmap]'); await p.fill("#s-from", "3"); await p.fill("#s-to", "3"); await search("");
  assert.ok((await p.locator(".s-hit .n-mut").allTextContents()).every(t => /Lesson · .*(Week 3|Week overview)/.test(t)));
  await p.locator('.s-hit a[href*="open=w3"]').first().click(); await p.waitForSelector("#dlg:not([hidden]) #nbx textarea");
  assert.ok(!(await p.evaluate(() => location.search)).includes("open"));

  await p.goto(base + "?p=search"); await search("zanzibar"); await p.click(".s-hit a"); await p.waitForSelector("#dlg:not([hidden])"); await p.waitForSelector('#nbx .n-note:has-text("remember zanzibar")');
  await p.goto(base + "?p=search"); await search("difference between WHERE and HAVING");
  const hit = p.locator('.s-hit:has(a[href*="open=sql1"])'); assert.match(await hit.textContent(), /Open it to see the answer/); await hit.locator("a").click();
  await p.waitForFunction(() => /WHERE and HAVING/.test(document.querySelector(".drill .q")?.textContent || ""));
  await p.goto(base + "?p=search"); await search("qqqqzz"); await p.waitForFunction(() => /Nothing found/.test(document.querySelector("#s-msg")?.textContent));
  assert.deepEqual(p.errs, []); await p.context().close();
});

test("Dev's release matches the source", () => { assert.equal(CUR, releaseId(), "run npm run release"); });

const pin = async p => { if (await p.isHidden(".tdp-pin .tp-panel")) await p.click(".tdp-pin .tp-tag"); };
const act = (p, t) => p.click(`.tdp-pin .tp-acts button:text-is("${t}")`);
const branch = (name, letter) => { const d = JSON.parse(files["dev.json"]), id = letter.repeat(10); (d.branches ??= { main: { id: d.id, at: d.at } })[name] = { id, at: Date.now() }; files["dev.json"] = JSON.stringify(d); return id; };
const deploy = (env, letter) => { const id = letter.repeat(10); files[env + ".json"] = JSON.stringify({ id, at: Date.now() }); return id; };
const release = p => p.evaluate(() => window.TDP_BOOT.id);
const back = p => p.evaluate(() => { const real = Date.now, t = (window.away = (window.away || 0) + 30000); Date.now = () => real() + t; document.dispatchEvent(new Event("visibilitychange")); Date.now = real; });
const onRelease = (p, id) => p.waitForFunction(id => window.TDP_BOOT?.id === id && !document.querySelector("#tdp-up"), id);

test("Live stops everyone for an upgrade, keeps their unfinished work, and never sticks", { skip: !real }, async () => {
  const p = await open();
  try {
    await p.goto(base); await signIn(p, "joe"); await p.goto(base + "?p=beginner#step-select"); await p.waitForSelector("#tdp-pill:not([hidden])");
    assert.equal(await p.locator("#tdp-env,.tdp-pin").count(), 0);
    await p.fill("#code", "SELECT half"); await p.click("#tdp-pill"); await p.fill("#tdp-drawer [data-f=text]", "half written"); await p.fill("#tdp-drawer [data-f=name]", "Draft");
    const a = deploy("live", "a"); await back(p); await p.waitForSelector("#tdp-up"); await shot(p, "upgrading");
    assert.ok(await p.evaluate(() => [...document.body.children].every(e => e.id === "tdp-up" || e.inert)));
    await onRelease(p, a); await p.waitForSelector("#tdp-drawer:not([hidden]) textarea");
    assert.equal(await p.inputValue("#tdp-drawer [data-f=text]"), "half written"); assert.equal(await p.inputValue("#code"), "SELECT half");
    await p.click("#tdp-drawer [type=submit]"); await p.waitForSelector("#tdp-drawer .n-note"); await p.click(".d-close");

    // In the middle of a test: the same question, with the answer already given.
    await p.evaluate(() => { location.hash = "test-2"; }); await p.locator("[data-act=pick]").first().click(); await p.click("[data-act=tnext]"); const q = await p.textContent(".tq");
    const b = deploy("live", "b"); await back(p); await onRelease(p, b); await p.waitForFunction(q => document.querySelector(".tq")?.textContent === q, q);

    // A release whose files aren't there stops nobody.
    files["live.json"] = JSON.stringify({ id: "1234567890", at: Date.now() }); await back(p); await p.waitForTimeout(600);
    assert.equal(await p.locator("#tdp-up").count(), 0); assert.equal(await release(p), b);

    // A save that can't finish gives the page back after a while, still on the old version.
    await p.goto(base + "?p=roadmap"); files["live.json"] = JSON.stringify({ id: b, at: Date.now() }); await p.reload(); await p.waitForSelector("#tdp-path:not([hidden]) [data-done]");
    const d = await p.context().newPage(); await d.goto("about:blank"); await d.close();
    await p.evaluate(() => { window.TDP.edited(); }); deploy("live", "c"); await back(p); await p.waitForSelector("#tdp-up"); await p.waitForSelector("#tdp-up", { state: "detached", timeout: 16000 });
    assert.equal(await release(p), b); assert.equal(await p.evaluate(() => [...document.body.children].some(e => e.inert)), false);
    assert.deepEqual(p.errs, []);
  } finally { files = {}; await p.context().close(); }
});

test("the owner switches to Dev and takes it Live; nobody else can", { skip: !real }, async () => {
  const other = await open(), p = await open();
  try {
    await other.goto(base); await signIn(other, "kim"); assert.equal(await other.locator("#tdp-env").count(), 0);
// Everyone else, signed in or not, is told and moved to the same page on Live, and never sees any of Dev.
    const turnedAway = async at => {
      await other.addInitScript(() => { new MutationObserver(() => { if (location.pathname.endsWith("/dev/") && document.querySelector(".tdp-bar,#tdp-path,#tdp-signin")) sessionStorage.setItem("leak", "1"); }).observe(document, { childList: true, subtree: true }); });
      await other.goto(base + "dev/" + at); await other.waitForSelector("h1:has-text(\"You don't have access to this page\")"); await shot(other, "away");
      await other.waitForURL(base + at.replace(/branch=\w+&?/, "").replace(/\?$/, "")); assert.equal(await other.evaluate(() => sessionStorage.getItem("leak")), null);
    };
    await turnedAway("?branch=trial&p=beginner#help"); await other.waitForSelector("#tdp-path:not([hidden])");
    await tap(other, "#tdp-out"); await other.waitForSelector("#tdp-signin"); await turnedAway("?p=notes"); await other.waitForSelector("#tdp-signin"); await signIn(other, "kim");
    await other.goto(base); await other.waitForSelector(".tdp-acct");

    const id = deploy("dev", "d");
    await p.goto(base); await signIn(p, "owner", "23267418"); assert.equal(await p.getAttribute("#tdp-env", "aria-checked"), "false"); await shot(p, "live-owner");
    await p.goto(base + "?p=roadmap#projects"); await p.waitForSelector("#tdp-path:not([hidden])"); await p.click("#tdp-pill"); await p.fill("#tdp-drawer [data-f=text]", "across");
    await p.click(".d-close"); await tap(p, "#tdp-env"); await p.waitForURL(base + "dev/?p=roadmap#projects"); await p.waitForSelector("#tdp-pill:not([hidden])");
    assert.equal(await release(p), id); assert.match(await p.title(), /^Dev · /); assert.equal(await p.getAttribute("#tdp-env", "aria-checked"), "true");
    await p.click("#tdp-pill"); assert.equal(await p.inputValue("#tdp-drawer [data-f=text]"), "across"); await p.click("#tdp-drawer [data-nb=cancel]"); await p.click(".d-close");
    await shot(p, "dev"); await p.evaluate(() => scrollTo(0, 900)); await shot(p, "dev-scrolled"); await p.evaluate(() => scrollTo(0, 0)); assert.equal(await p.isVisible(".tdp-pin .tp-panel"), false); await p.click(".tdp-pin .tp-tag"); await shot(p, "dev-open"); await act(p, "Go Live →"); await shot(p, "dev-confirm"); await fits(p); await shot(p, "dev-phone"); await p.setViewportSize({ width: 1200, height: 850 });
    await act(p, "Yes, go live");
    // The other reader is told at once, without doing anything.
    await other.waitForSelector("#tdp-up"); await onRelease(other, id); assert.equal(await other.locator("#tdp-env").count(), 0);
    await act(p, "Open Live"); await p.waitForURL(base); await onRelease(p, id);

    // Later work reaches Dev only, and the page there offers it.
    const next = deploy("dev", "e"); await tap(p, "#tdp-env"); await onRelease(p, next); await p.waitForSelector(".tdp-acct"); await shot(p, "dev-home"); await p.keyboard.press("Tab"); const last = deploy("dev", "f"); await back(p); await p.click("#tdp-new button"); await onRelease(p, last);
    await other.reload(); await onRelease(other, id);
    // Signing out on Dev ends on Live.
    await tap(p, "#tdp-out"); await p.waitForURL(base); await p.waitForSelector("#tdp-signin");
    // Live asked for from the repository, later than the button, wins.
    const asked = deploy("live", "a"); await other.reload(); await onRelease(other, asked);
    assert.deepEqual([...p.errs, ...other.errs], []);
  } finally { files = {}; await env.withSecurityRulesDisabled(c => deleteDoc(doc(c.firestore(), "site/live"))); await other.context().close(); await p.context().close(); }
});

test("the owner views any branch on Dev and merges it into main; only main can go live", { skip: !real }, async () => {
  const p = await open();
  try {
    await p.goto(base); const main = deploy("dev", "a"), trial = branch("new-look/<b>", "b"); await signIn(p, "owner", "23267418"); await p.goto(base + "dev/?p=beginner#step-select"); await p.waitForSelector("#tdp-pill:not([hidden])");
    assert.equal(await release(p), main); assert.deepEqual(await p.locator("#tdp-branch option").allTextContents(), ["main", "new-look/<b>"]);
    await p.click("#tdp-pill"); await p.fill("#tdp-drawer [data-f=text]", "between branches"); await p.click(".d-close");
    await pin(p); await p.selectOption("#tdp-branch", "new-look/<b>"); await onRelease(p, trial); await p.waitForSelector("#tdp-pill:not([hidden])");
    assert.equal(p.url(), base + "dev/?p=beginner#step-select"); await p.click("#tdp-pill"); assert.equal(await p.inputValue("#tdp-drawer [data-f=text]"), "between branches"); await p.click("#tdp-drawer [data-nb=cancel]"); await p.click(".d-close");
    await shot(p, "branch"); await p.evaluate(() => scrollTo(0, 700)); await shot(p, "branch-scrolled"); await p.evaluate(() => scrollTo(0, 0));
    await fits(p); await shot(p, "branch-phone"); await p.setViewportSize({ width: 1200, height: 850 });
    // Another branch's news doesn't matter here; this branch's does.
    deploy("dev", "c"); branch("new-look/<b>", "b"); await back(p); await p.waitForTimeout(500); assert.equal(await p.locator("#tdp-new").count(), 0);
    // It can't go live. It can go to main, which GitHub does; Live stays as it is.
    await p.click(".tdp-pin .tp-tag"); assert.deepEqual(await p.locator(".tdp-pin .tp-acts button").allTextContents(), ["Push to main →"]);
    const asked = []; let fail = true; await p.route("https://api.github.com/**", r => {
      const q = r.request(), at = new URL(q.url()).pathname.replace("/repos/eavom/the-data-path", ""), json = (o, status = 200) => r.fulfill({ status, headers: { "access-control-allow-origin": "*" }, json: o });
      if (q.method() === "OPTIONS") return r.fulfill({ status: 204, headers: { "access-control-allow-origin": "*", "access-control-allow-headers": "authorization,content-type,accept" } });
      asked.push([q.method(), at, q.postDataJSON()]);
      if (at.startsWith("/git/ref/")) return json({ object: { sha: "5ha" } });
      if (at === "/git/refs") { if (!fail) setTimeout(() => { const d = JSON.parse(files["dev.json"]); d.id = d.branches.main.id = trial; d.at = d.branches.main.at = Date.now(); files["dev.json"] = JSON.stringify(d); }, 300); return json({}, 201); }
      return json({ workflow_runs: fail ? [{ conclusion: "failure" }] : [] });
    });
    const was = files["live.json"];
    await act(p, "Push to main →"); assert.match(await p.textContent(".tdp-pin p"), /"new-look\/<b>" into Dev's main. Live doesn't change/); await shot(p, "branch-confirm");
    await act(p, "Cancel"); await act(p, "Push to main →"); await act(p, "Yes, push to main");
    await p.waitForSelector(".tdp-pin p:has-text(\"Main didn't change. GitHub couldn't merge it\")"); fail = false; asked.length = 0; await act(p, "Try again");
    await p.waitForSelector(".tdp-pin p:has-text(\"Dev's main now has\")"); await shot(p, "branch-merged");
    assert.deepEqual(asked[1], ["POST", "/git/refs", { ref: "refs/heads/merge-into-main/new-look/<b>", sha: "5ha" }]); assert.equal(files["live.json"], was);
    await act(p, "View main"); await onRelease(p, trial); await p.waitForSelector(".tdp-pin button:has-text('Go Live')", { state: "attached" }); assert.equal(await p.inputValue("#tdp-branch"), "main");
    await pin(p); await p.selectOption("#tdp-branch", "new-look/<b>"); await p.waitForSelector(".tdp-pin p:has-text('main has this version too')", { state: "attached" }); deploy("dev", "c");
    // A link can name the branch, and a branch that's gone gives main.
    await p.goto(base + "dev/?branch=main"); await onRelease(p, "c".repeat(10)); assert.equal(p.url(), base + "dev/");
    await p.goto(base + "dev/?branch=gone"); await onRelease(p, "c".repeat(10)); assert.equal(await p.inputValue("#tdp-branch"), "main");
    await p.goto(base); await p.waitForSelector("#tdp-env", { state: "attached" }); assert.equal(await p.locator("#tdp-branch").count(), 0); assert.equal(await release(p), CUR);
    assert.deepEqual(p.errs, []);
  } finally { files = {}; await p.context().close(); }
});

test("only main is released; branches keep the release they have, and deleted ones drop off", () => {
  const dev = { id: "m", at: 1, branches: { main: { id: "m", at: 1 }, x: { id: "r1", at: 2 } }, recent: ["r1", "m"] };
  assert.deepEqual(withRelease(dev, "m2", 3, ["main", "x"]), { id: "m2", at: 3, branches: { main: { id: "m2", at: 3 }, x: { id: "r1", at: 2 } }, recent: ["m2", "r1", "m"] });
  assert.deepEqual(withRelease(dev, "m2", 3, ["main"]).branches, { main: { id: "m2", at: 3 } });
});

test("progress names the next thing on each path", { skip: !real }, async () => {
  const { beginnerUnits, roadmapUnits, summary } = await import("../src/units.js"), read = p => JSON.parse(readFileSync(`content/${p}.html`, "utf8").match(/id="tdp-index">(.*?)<\/script>/s)[1]);
  const b = read("beginner"), r = read("roadmap"), P = [{ id: "beginner" }, { id: "roadmap" }];
  const fresh = summary(P[0], beginnerUnits(b.items, {}), b.topics); assert.equal(fresh.units.length, 30); assert.equal(fresh.started, false); assert.equal(fresh.next.n, 1);
  const day1 = beginnerUnits(b.items, {})[0].parts, done = { done: {}, drill: {}, proj: {}, test: { 1: { s: 7, of: 10 } } };
  for (const x of day1) if (x.kind === "step") done.done[x.href.split("#step-")[1]] = 1; else if (x.kind === "practice") for (let k = 0; k < 40; k++) done.drill[x.href.split("#practice-")[1] + ":" + k] = 1;
  const after = summary(P[0], beginnerUnits(b.items, done), b.topics); assert.equal(after.next.n, 2); assert.equal(after.units[0].done, after.units[0].total); assert.equal(after.done, day1.length);
  const w = summary(P[1], roadmapUnits(r.items, { done: { [r.items.find(x => x.i).i]: "2027-01-01" } }), r.topics); assert.equal(w.units.length, 48); assert.equal(w.done, 1); assert.equal(w.next.n, 1); assert.ok(w.units.every(u => u.title && u.total));
});
