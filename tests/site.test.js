// Drives the built site in a browser against the Firebase emulators, with two small stand-in paths,
// or with the real ones when content/ exists.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { extname } from "node:path";
import { chromium } from "playwright";
import { PATHS } from "../src/paths.js";
import { lock } from "../tools/lock.mjs";
import { releaseId, withRelease } from "../tools/release.mjs";
import { initializeTestEnvironment } from "@firebase/rules-unit-testing";
import { doc, setDoc, getDoc, deleteDoc, collection, getDocs } from "firebase/firestore";

const PROJECT = "demo-tdp", TYPES = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".svg": "image/svg+xml", ".webp": "image/webp" };
const real = existsSync("content/roadmap.html");
let env, server, base, browser, locked, files = {}; // files: what a newer deploy would hold, as { file: text }
const CUR = JSON.parse(readFileSync("dev.json", "utf8")).id;
const publish = async jwk => { locked = {}; for (const p of ["roadmap", "beginner", "databricks", "terraform"]) locked[`${p}.enc`] = await lock(p, real ? readFileSync(`content/${p}.html`) : `<h1>${p}</h1>`, JSON.parse(jwk)); };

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
  await p.click("#tdp-signin"); await p.waitForSelector(".tdp-bar,.pf-main form");
  if (await p.locator(".pf-main").count()) { await p.fill("#pf-first", "Test"); await p.check("[name=gender][value=none]", { force: true }); await p.click(".pf-main [type=submit]"); await p.waitForSelector(".tdp-bar"); }
}
// Signed in, and past the Enroll page of both roadmaps.
async function reader(p, name, id) {
  await signIn(p, name, id); const uid = await uidOf(p);
  await env.withSecurityRulesDisabled(c => setDoc(doc(c.firestore(), "users", uid, "me", "enrolled"), { beginner: 1, roadmap: 1, databricks: 1, terraform: 1 }));
  if (process.env.OLD_RULES) await p.evaluate(uid => localStorage.setItem("tdp-my:" + uid, JSON.stringify({ ...JSON.parse(localStorage.getItem("tdp-my:" + uid)), enrolled: { beginner: 1, roadmap: 1, databricks: 1, terraform: 1 } })), uid);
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
  const p = await open(); await p.goto(base); await reader(p, "ann");
  await p.goto(base + "?p=roadmap"); await p.waitForSelector("#tdp-path:not([hidden]) [data-done]");
  await p.locator("[data-done]").first().click();
  for (let i = 0; i < 40 && !(await progressDocs()).length; i++) await p.waitForTimeout(100);
  await p.goto(base + "?p=beginner#help"); await p.waitForSelector("#bin");
  await p.goto(base + "?p=roadmap"); await p.waitForSelector("#tdp-path:not([hidden]) [data-done]");
  const docs = await progressDocs(); assert.equal(docs.length, 1); assert.equal(Object.keys(docs[0][1].done).length, 1);

  await tap(p, "#tdp-out"); await p.waitForSelector("#tdp-signin");
  assert.equal(await p.evaluate(() => Object.keys(localStorage).filter(k => /^tdp-(roadmap|beginner)/.test(k)).length), 0);
  await reader(p, "bob"); await p.goto(base + "?p=roadmap"); await p.waitForSelector("#tdp-path:not([hidden]) [data-done]");
  assert.equal(await p.evaluate(ticked), 0);
  assert.deepEqual(p.errs, []);

  const q = await open(360); await q.goto(base); await reader(q, "ann"); await q.goto(base + "?p=roadmap");
  await q.waitForSelector("#tdp-path:not([hidden]) [data-done]");
  assert.equal(await q.evaluate(ticked), 1);
  assert.ok(await q.evaluate(() => document.documentElement.scrollWidth <= innerWidth), "fits a phone");
  if (process.env.SHOTS) { await q.screenshot({ path: process.env.SHOTS + "/phone.png" }); await p.screenshot({ path: process.env.SHOTS + "/roadmap.png" }); await p.goto(base + "?p=beginner"); await p.waitForSelector("#tdp-path:not([hidden])"); await p.screenshot({ path: process.env.SHOTS + "/beginner.png" }); await p.goto(base); await p.waitForSelector(".tdp-bar"); await p.screenshot({ path: process.env.SHOTS + `/home-${id}.png` }); await tap(p, "#tdp-out"); await p.waitForSelector("#tdp-signin"); await p.screenshot({ path: process.env.SHOTS + "/landing.png" }); }
  await p.context().close(); await q.context().close();
});

test("a beginner step is saved to the account", { skip: !real }, async () => {
  const p = await open(); await p.goto(base); await reader(p, "cat"); await p.goto(base + "?p=beginner#story");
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
  await p.goto(base + "?p=settings&tab=data"); await p.click(".tdp-acct summary"); await person(p, "dan");
  await p.click("#tdp-del"); await p.click("#tdp-del"); await p.waitForSelector("#tdp-signin");
  assert.equal((await progressDocs()).filter(d => d[1].mark === "dan").length, 0);
  await p.context().close();
});

test("only the owner can set up publishing, and files locked with that key open", async () => {
  await env.withSecurityRulesDisabled(async c => { await deleteDoc(doc(c.firestore(), "content/key")); });
  const p = await open(); await p.goto(base); await reader(p, "gil"); await p.goto(base + "publish.html");
  await p.click("#go"); await p.waitForFunction(() => /didn't work/.test(document.querySelector("#m").textContent));
  await p.goto(base + "?p=roadmap"); await p.waitForFunction(() => /hasn't been published/.test(document.querySelector("#tdp-wait")?.textContent));
  await p.context().close();

  const q = await open(); await q.goto(base); await reader(q, "owner", "23267418"); await q.goto(base + "publish.html");
  const key = async () => { let d; await env.withSecurityRulesDisabled(async c => { d = (await getDoc(doc(c.firestore(), "public/key"))).data().jwk; }); return d; };
  const go = async () => { await q.click("#go"); await q.waitForFunction(() => /is set up/.test(document.querySelector("#m").textContent)); };
  await go(); const first = await key();
  assert.equal(JSON.parse(first).d, undefined, "the public half holds no private part");
  await q.reload(); await go(); assert.equal(await key(), first);
  await publish(first); await q.goto(base + "?p=roadmap"); await q.waitForSelector("#tdp-path:not([hidden]) #view", { state: "attached" });
  assert.deepEqual(q.errs, []); await q.context().close();
});

function uidOf(p) { return p.evaluate(() => Object.keys(localStorage).filter(k => k.startsWith("firebase:authUser")).map(k => JSON.parse(localStorage[k]).uid)[0]); }
const stored = async (uid, col) => { let out; await env.withSecurityRulesDisabled(async c => { const { getDocs, collection } = await import("firebase/firestore"); out = (await getDocs(collection(c.firestore(), "users", uid, col))).docs.map(d => ({ ...d.data(), id: d.id })); }); return out; };
const shot = async (p, name, opts) => { if (process.env.SHOTS) await p.screenshot({ path: `${process.env.SHOTS}/${name}.png`, ...opts }); };
// A design may keep a button in a menu.
const tap = async (p, sel) => { await p.waitForSelector(sel, { state: "attached" }); await p.evaluate(s => { const d = document.querySelector(s).closest("details"); if (d) d.open = true; }, sel); await p.click(sel); };
const fits = async p => { await p.setViewportSize({ width: 360, height: 800 }); assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), "fits a phone"); };

// Types a tag's name in a note's tag box and takes it: an existing one, or a new one.
const tag = async (box, name) => { await box.locator("[data-f=name]").fill(name); await box.page().waitForTimeout(50); await box.locator("[data-f=name]").press("Enter"); await box.locator(`.tg-on .n-chip:has-text("${name}")`).waitFor(); };

test("the Notes page files notes under coloured tags", async () => {
  const p = await open(); await p.goto(base + "?p=notes"); await signIn(p, "eve");
  await p.waitForSelector("#n-body:not([hidden])");
  const addTag = async (name, color) => { await p.fill("#t-name", name); await p.check(`[name=t-color][value="${color}"]`); await p.click("#t-add"); await p.waitForSelector(`#t-list .n-chip:has(svg):text-is("${name}")`); };
  await addTag("SQL", 5); await addTag("Spark", 1);
  await p.fill("#t-name", "sql"); await p.click("#t-add"); assert.match(await p.textContent("#t-msg"), /already have the tag "SQL"/);
  await p.fill("#t-name", "");
  const f = s => p.locator("#n-new " + s), pick = n => tag(p.locator("#n-new"), n);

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
  await tag(p.locator(".n-note form"), "SQL"); await p.click(".n-note form [type=submit]"); await p.waitForFunction(() => !document.querySelector(".n-note form"));
  await p.click('[aria-label="Delete Spark"]'); await p.click('[aria-label="Delete Spark"]');
  await p.waitForFunction(() => document.querySelectorAll("#t-list .n-word").length === 1);
  assert.equal(await p.locator('.n-note .n-chip:text-is("SQL")').count(), 2);
  await p.locator("[data-nb=del]").first().click(); await p.locator("[data-nb=del]").first().click();
  await p.waitForFunction(() => document.querySelectorAll(".n-note").length === 1);
  await p.reload(); await p.waitForSelector(".n-note"); assert.equal(await p.locator(".n-note").count(), 1);
  assert.deepEqual(p.errs, []); await p.context().close();
});

test("notes are taken inside steps, sessions and projects, and stay linked to them", { skip: !real }, async () => {
  const p = await open(); await p.goto(base); await reader(p, "hal"); const uid = await uidOf(p);
  await p.goto(base + "?p=beginner#step-select"); await p.waitForSelector("#tdp-pill:not([hidden])");
  assert.equal(await p.textContent("#tdp-pill"), "Add a note"); await p.click("#tdp-pill");
  const d = s => p.locator("#tdp-drawer " + s);
  // A tag typed while writing is made and used on saving.
  await d("[data-f=text]").fill("SELECT picks columns"); await d("[data-f=name]").fill("SQL"); await d("[type=submit]").click();
  await p.waitForSelector('#tdp-drawer .n-note .n-chip:has(svg):text-is("SQL")');
  await d("[data-nb=new]").click(); await d("[data-f=text]").fill("Second note"); await tag(p.locator("#tdp-drawer"), "SQL"); await tag(p.locator("#tdp-drawer"), "Basics"); await d("[type=submit]").click();
  await p.waitForFunction(() => document.querySelectorAll("#tdp-drawer .n-note").length === 2);
  await shot(p, "step-notes"); await fits(p); await shot(p, "step-notes-phone"); await p.setViewportSize({ width: 1200, height: 850 });
  // Another step has its own notes, and an unfinished one is still there on coming back.
  await p.evaluate(() => { location.hash = "step-where"; }); await p.waitForFunction(() => !document.querySelector("#tdp-drawer .n-note"));
  await d("[data-f=text]").fill("half written"); await p.evaluate(() => { location.hash = "project-p1"; }); await p.waitForFunction(() => /project|Day/i.test(document.querySelector(".d-where").textContent) && !document.querySelector("#tdp-drawer textarea").value);
  await d("[data-f=text]").fill("Project idea"); await tag(p.locator("#tdp-drawer"), "SQL"); await d("[type=submit]").click(); await p.waitForSelector('#tdp-drawer .n-note:has-text("Project idea")');
  await p.evaluate(() => { location.hash = "step-where"; }); await p.waitForFunction(() => document.querySelector("#tdp-drawer textarea")?.value === "half written");
  await d("[data-nb=cancel]").click(); await d(".d-close").click();

  await p.goto(base + "?p=roadmap#week-1"); await p.waitForSelector("#tdp-path:not([hidden]) #view [data-open=w1d1]");
  await p.click('#view button[data-open="w1d1"]'); await p.fill("#nbx [data-f=text]", "Session note"); await tag(p.locator("#nbx"), "Basics"); await p.click("#nbx [type=submit]");
  await p.waitForSelector("#nbx .n-note"); await shot(p, "session-notes"); await p.click("#nclose"); assert.match(await p.textContent('#view button[data-open="w1d1"]'), /Notes \(1\)/);
  await p.click("#tdp-pill"); assert.match(await d(".d-where").textContent(), /Week 1/); await d(".d-close").click();
  await p.evaluate(() => { location.hash = "projects"; }); await p.locator('button[data-open^="p_"]').first().click(); await p.waitForSelector("#nbx textarea"); await p.click("#nclose");

  assert.deepEqual((await stored(uid, "notes")).map(n => n.id.split("~").slice(0, 2).join("~")).sort(), ["beginner~project-p1", "beginner~step-select", "beginner~step-select", "roadmap~w1d1"]);
  await p.goto(base + "?p=notes"); await p.waitForSelector('.n-from:has-text("Map the target")');
  await p.selectOption("#n-where", "roadmap"); assert.equal(await p.locator(".n-note").count(), 1);
  await p.click('.n-from a'); await p.waitForSelector('#dlg:not([hidden]) .n-note:has-text("Session note")');
  assert.deepEqual(p.errs, []); await p.context().close();
});

test("notes from the old untagged boxes move over once, with nothing lost", { skip: !real }, async () => {
  const p = await open(); await p.goto(base); await reader(p, "ivy"); const uid = await uidOf(p);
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
  const p = await open(); await p.goto(base); await reader(p, "fay");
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
  const search = async q => { await p.fill("#s-q", q); await p.click('#s-form [type=submit]'); };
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

test("enrolling starts a roadmap; finishing a part earns Bytes and a streak, and the Learning Board shows both", { skip: !real }, async () => {
  const p = await open(); await p.goto(base); await signIn(p, "lea"); await p.goto(base + "?p=roadmap");
  await p.waitForSelector("#enroll"); assert.equal(await p.locator("#tdp-path").count(), 0); await fits(p); await shot(p, "enroll-phone"); await p.setViewportSize({ width: 1200, height: 850 }); await shot(p, "enroll");
  await p.click("#enroll"); await p.waitForSelector("#tdp-path:not([hidden]) [data-done]"); await p.locator("[data-done]").first().click();
  await p.waitForSelector('#earned:has-text("+16 Bytes")'); await p.waitForFunction(() => document.querySelector(".x-bytes b").textContent === "16 Bytes"); await p.waitForFunction(() => !/\b0 day streak/.test(document.querySelector('#tdp-path').textContent)); await shot(p, "earned");
  await p.waitForTimeout(1200);
  await p.goto(base + "?p=board"); await p.waitForSelector(".l-streak"); assert.equal(await p.textContent(".l-streak .l-big b"), "1"); assert.equal(await p.textContent(".l-bytes .l-big b"), "16");
  assert.equal(await p.locator(".l-one").count(), 1); assert.equal(await p.locator(".l-off").count(), PATHS.length - 1);
  // Another browser has it all, the enrolment too.
  const q = await open(); await q.goto(base); await signIn(q, "lea"); await q.goto(base + "?p=board"); await q.waitForFunction(() => document.querySelector(".l-streak .l-big b")?.textContent === "1" && document.querySelectorAll(".l-one").length === 1);
  assert.deepEqual([...p.errs, ...q.errs], []); await p.context().close(); await q.context().close();
});

test("everyone is ranked by Bytes under a username of their own, or masked", { skip: !real }, async () => {
  const board = async p => { await p.goto(base + "?p=board"); await p.waitForSelector(".l-rank .me"); }, save = async (p, name) => { await p.goto(base + "?p=settings"); await p.fill("#pf-name", name); await p.click("#pf [type=submit]"); };
  const said = (p, t) => p.waitForFunction(t => [...document.querySelectorAll("#pf .pf-m")].some(m => m.textContent.includes(t)), t);
  const p = await open(); await p.goto(base); await signIn(p, "rio"); await p.waitForSelector(".x-bytes"); assert.equal(await p.textContent(".x-bytes b"), "0 Bytes");
  await p.goto(base + "?p=roadmap"); await p.click("#enroll"); await p.waitForSelector("#tdp-path:not([hidden]) [data-done]"); await p.locator("[data-done]").first().click(); await p.waitForSelector("#earned"); await p.waitForTimeout(1200);
  await board(p); assert.match(await p.textContent(".l-rank .me span"), /^[A-Za-z0-9]{5,20}$/); assert.equal(await p.locator('.l-rank a[href*="settings"]').count(), 0);
  await save(p, "no spaces"); await said(p, "only letters and numbers"); await save(p, "Rio1"); await said(p, "Saved."); assert.equal(await p.textContent("summary .x-name"), "Rio1"); await fits(p); await p.click("[data-shuffle]"); await p.locator("[data-av]").nth(3).click(); await p.click("#pf [type=submit]"); await said(p, "Saved."); await shot(p, "username", { fullPage: true });
  const q = await open(); await q.goto(base); await signIn(q, "sam"); await q.waitForSelector(".x-bytes"); await save(q, "rio1"); await said(q, "already has that one"); await save(q, "Sam1"); await said(q, "Saved.");
  await board(q); const mine = +(await q.textContent(".l-rank .me td")); assert.ok(mine > 1); await q.click('.l-rank a:has-text("Rio1")'); await q.waitForSelector(".r-who"); assert.match(await q.textContent(".r-who"), /Rio1.*16 Bytes/s); await shot(q, "reader");
  // Anonymous: the name is gone from the page and from the data, and nobody else can take it meanwhile.
  await p.goto(base + "?p=settings"); await p.click("#u-anon"); await said(p, "anonymous now"); await p.waitForTimeout(800);
  await board(p); assert.match(await p.textContent(".l-rank .me"), /Rio1youAnonymous to others/);
  // The first few are also on a roadmap's first page, and there too nobody hidden is named.
  await q.goto(base + "?p=roadmap"); await q.waitForSelector(".l-rank .me, #enroll"); if (await q.locator("#enroll").count()) { await q.click("#enroll"); await q.waitForSelector(".l-rank .me"); } assert.equal(await q.locator('.l-rank:has-text("Rio1")').count(), 0); assert.ok(await q.locator(".l-rank tbody tr").count() <= 6); assert.match(await q.textContent(".l-rank .me"), /Sam1/); assert.match(await q.textContent('.x-list [aria-current="page"]'), /Roadmaps/); await fits(q);
  await board(q); assert.equal(await q.locator('.l-rank:has-text("Rio1")').count(), 0); assert.ok(await q.locator('.l-rank [aria-label="Anonymous reader"]').count() >= 1); await shot(q, "ranking");
  let lines; await env.withSecurityRulesDisabled(async c => { lines = (await getDocs(collection(c.firestore(), "ranking"))).docs.map(d => d.id + JSON.stringify(d.data())).join(); }); assert.ok(!/rio1/i.test(lines) && !lines.includes(await uidOf(p)));
  await save(q, "RIO1"); await said(q, "already has that one");
  assert.deepEqual([...p.errs, ...q.errs], []); await p.context().close(); await q.context().close();
});

test("two accounts share nothing, in one browser or in two: each starts with a random avatar and no favourites", { skip: !real }, async () => {
  const p = await open(), seen = new Set(), start = async (p, name, gender) => {
    await p.goto(base); await p.waitForSelector("#tdp-signin"); await person(p, name); await p.click("#tdp-signin"); await p.waitForSelector(".pf-main form"); await p.waitForTimeout(500);
    const now = () => p.getAttribute(".pf-pick [data-av][aria-pressed=true]", "data-av"), first = await now(); assert.ok(!seen.has(first)); seen.add(first); assert.equal(await p.locator(".pf-favs [data-av]").count(), 0); assert.equal(await p.inputValue("#pf-first"), "");
    await p.fill("#pf-first", name); await p.check(`[name=gender][value=${gender}]`, { force: true }); const got = await now(); assert.ok(!seen.has(got)); seen.add(got); assert.equal(got[2] < "k", gender === "woman"); return got;
  };
  const save = async p => { await p.click("[type=submit]"); await p.waitForSelector(".tdp-bar"); await p.goto(base + "?p=settings"); await p.waitForSelector("#pf form"); await p.waitForTimeout(400); return [await p.getAttribute(".pf-pick [data-av][aria-pressed=true]", "data-av"), await p.locator(".pf-favs [data-av]").evaluateAll(b => b.map(x => x.dataset.av))]; };
  await start(p, "ana", "woman"); const pick = await p.locator(".pf-pick [data-av]").nth(3).getAttribute("data-av"); await p.click(`.pf-pick [data-av="${pick}"]`); assert.deepEqual(await save(p), [pick, [pick]]); seen.add(pick);
  await p.click("summary:has(.x-name)"); await p.click("#tdp-out"); await p.waitForSelector("#tdp-signin");
  const second = await start(p, "ben", "man"); assert.deepEqual(await save(p), [second, []]);
  const q = await open(), third = await start(q, "cleo", "woman"); assert.deepEqual(await save(q), [third, []]);
  // The first one still has theirs.
  await p.click("summary:has(.x-name)"); await p.click("#tdp-out"); await p.waitForSelector("#tdp-signin"); await person(p, "ana"); await p.click("#tdp-signin"); await p.waitForSelector(".tdp-bar"); await p.goto(base + "?p=settings"); await p.waitForSelector(`.pf-favs [data-av="${pick}"][aria-pressed=true]`);
  assert.deepEqual([...p.errs, ...q.errs], []); await p.context().close(); await q.context().close();
});

test("others see a new reader's username and avatar at once, and the new ones after a change, also from a second browser", { skip: !real }, async () => {
  const p = await open(), q = await open(), first = async (p, name) => { await p.goto(base); await p.waitForSelector("#tdp-signin"); await person(p, name); await p.click("#tdp-signin"); };
  const join = async (p, name) => { await first(p, name); await p.waitForSelector(".pf-main form"); await p.waitForTimeout(500); await p.fill("#pf-first", name); await p.check("[name=gender][value=man]", { force: true }); await p.fill("#pf-name", name + "Starts"); await p.waitForTimeout(900); await p.click("[type=submit]"); await p.waitForSelector(".tdp-bar"); await p.waitForTimeout(1200); };
  const seen = async () => { await p.goto(base + "?p=board"); await p.waitForSelector(".l-rank .me"); await p.waitForTimeout(600); return p.evaluate(() => ({ names: [...document.querySelectorAll(".l-rank tbody tr a")].map(a => a.textContent), hidden: document.querySelectorAll(".l-rank [aria-label='Anonymous reader']").length })); };
  await join(p, "ivo"); const before = await seen(); await join(q, "nils"); let r = await seen(); assert.ok(r.names.includes("nilsStarts"), JSON.stringify(r)); assert.equal(r.hidden, before.hidden);
  const rename = async (q, to) => { await q.goto(base + "?p=settings"); await q.waitForSelector("#pf-name"); await q.waitForTimeout(600); assert.equal(await q.isChecked("#u-anon"), false); await q.fill("#pf-name", to); await q.waitForTimeout(900); await q.click("#pf [type=submit]"); await q.waitForTimeout(1500); };
  await rename(q, "nilsAgain"); r = await seen(); assert.ok(r.names.includes("nilsAgain") && !r.names.includes("nilsStarts"), JSON.stringify(r)); assert.equal(r.hidden, before.hidden);
  // Hidden in one browser and shown again in another leaves no masked line behind.
  const q2 = await open(); await first(q2, "nils"); await q2.waitForSelector(".tdp-bar"); await q2.waitForTimeout(1200);
  await q.goto(base + "?p=settings"); await q.waitForTimeout(600); await q.click("#u-anon"); await q.waitForTimeout(1500); r = await seen(); assert.equal(r.hidden, before.hidden + 1);
  await q2.goto(base + "?p=settings"); await q2.waitForTimeout(1500); await q2.click("#u-anon"); await q2.waitForTimeout(1500); r = await seen(); assert.equal(r.hidden, before.hidden); assert.ok(r.names.includes("nilsAgain"), JSON.stringify(r));
  // The first browser still has the page from when it was hidden. It takes over the change instead of hiding again.
  await q.fill("#pf-last", "Later"); await q.click("#pf [type=submit]"); await q.waitForTimeout(2000); r = await seen(); assert.equal(r.hidden, before.hidden); assert.ok(r.names.includes("nilsAgain"), JSON.stringify(r));
  for (const x of [p, q, q2]) { assert.deepEqual(x.errs, []); await x.context().close(); }
});

test("a random username is one word nobody has, and only joins words when the single ones are taken", { skip: !real }, async () => {
  const ones = readFileSync("src/ranking.js", "utf8").match(/const ONE = "([^"]+)"/)[1].split(" "); assert.equal(new Set(ones).size, ones.length);
  const p = await open(); await p.goto(base); await p.waitForSelector("#tdp-signin"); await person(p, "otis"); await p.click("#tdp-signin"); await p.waitForSelector(".pf-main form"); await p.waitForTimeout(900);
  const next = async () => { const was = await p.inputValue("#pf-name"); await p.click("[data-random]"); await p.waitForFunction(w => document.querySelector("#pf-name").value !== w, was); return p.inputValue("#pf-name"); };
  assert.ok(ones.includes(await p.inputValue("#pf-name"))); assert.ok(ones.includes(await next()));
  const all = f => env.withSecurityRulesDisabled(async c => { for (const w of ones) await f(c.firestore().doc("names/" + w.toLowerCase())); }), had = new Set();
  await all(async d => { if ((await d.get()).exists) had.add(d.id); else await d.set({ uid: "nobody" }); });
  try { assert.match(await next(), /^(?=.{8,12}$)([A-Z][a-z]+){2}$/); await p.waitForFunction(() => /is free/.test(document.querySelector("#pf-name-m").textContent)); }
  finally { await all(async d => { if (!had.has(d.id)) await d.delete(); }); }
  // Someone takes the random one while the form is open: saving gives another instead of an error.
  const lost = await next(); await p.waitForFunction(() => /is free/.test(document.querySelector("#pf-name-m").textContent)); await env.withSecurityRulesDisabled(c => c.firestore().doc("names/" + lost.toLowerCase()).set({ uid: "nobody" }));
  await p.fill("#pf-first", "Otis"); await p.check("[name=gender][value=none]", { force: true }); await p.click("[type=submit]"); await p.waitForSelector(".tdp-bar"); const mine = await p.evaluate(() => JSON.parse(localStorage[Object.keys(localStorage).find(k => k.startsWith("tdp-my:"))]).public); assert.notEqual(mine.name, lost); assert.equal(mine.keys[0], mine.name.toLowerCase());
  assert.deepEqual(p.errs, []); await p.context().close();
});

test("the first sign-in asks who the reader is, and nothing opens before that", { skip: !real }, async () => {
  const p = await open(); await p.goto(base + "?p=board"); await p.waitForSelector("#tdp-signin"); await person(p, "wren"); await p.click("#tdp-signin"); await p.waitForSelector(".pf-main form");
  assert.equal(await p.locator(".tdp-bar").count(), 0); assert.equal(await p.inputValue("#pf-email"), "wren@example.com"); assert.match(await p.inputValue("#pf-name"), /^[A-Za-z0-9]{5,20}$/); await fits(p); await p.setViewportSize({ width: 1200, height: 900 });
  await p.click("[type=submit]"); await p.waitForSelector("#pf-gender-m.bad"); assert.equal(await p.evaluate(() => document.activeElement.id), "pf-first");
  await p.reload(); await p.waitForSelector(".pf-main form"); // still the same page
  await p.fill("#pf-first", "Fay"); await p.check("[name=gender][value=woman]", { force: true }); assert.equal(await p.getAttribute('[data-who="woman"]', "aria-pressed"), "true"); assert.equal(await p.locator("[data-av]").count(), 12);
  // A favourite stays while the rest is shuffled, and it is kept before anything is saved.
  const like = await p.locator(".pf-pick [data-av]").nth(4).getAttribute("data-av"), favs = () => p.locator(".pf-favs [data-av]").evaluateAll(b => b.map(x => x.dataset.av)); await p.click(`.pf-pick [data-fav="${like}"]`); await p.click("[data-shuffle]"); await p.click("[data-shuffle]"); assert.deepEqual(await favs(), [like]); await fits(p); await p.waitForTimeout(300); await p.reload(); await p.waitForSelector(".pf-favs [data-av]"); assert.deepEqual(await favs(), [like]); await p.fill("#pf-first", "Fay"); await p.check("[name=gender][value=woman]", { force: true });
  assert.ok((await p.locator("[data-av]").evaluateAll(b => b.map(x => x.dataset.av[2]))).every(c => c < "k")); await p.fill("#pf-mobile", "12"); await p.click("[type=submit]"); await p.waitForSelector("#pf-mobile-m.bad"); await p.fill("#pf-mobile", "+91 98765 43210");
  await p.fill("#pf-name", "FayOne"); await p.waitForSelector('#pf-name-m:has-text("is free")'); await p.click("[type=submit]"); await p.waitForSelector(".l-rank"); await p.waitForTimeout(600); // the page asked for
  const uid = await uidOf(p); let d; await env.withSecurityRulesDisabled(async c => { d = (await getDocs(collection(c.firestore(), "users", uid, "me"))).docs.find(x => x.id === "profile").data(); });
  assert.deepEqual([d.first, d.last, d.gender, d.email, d.mobile], ["Fay", "", "woman", "", "+91 98765 43210"]);
  await p.click("summary:has(.x-name)"); assert.match(await p.textContent(".x-who"), /FayOne.*Fay/s); await p.click('.x-set a:has-text("Your data")'); await p.waitForSelector("#b-save"); assert.equal(await p.locator("#pf-first").isVisible(), false);
  // Settings shows one tab, the address names it, and what's typed in another tab stays.
  const tab = t => p.click(`.st-tabs a:has-text("${t}")`), shown = () => p.locator(".st-body>section:visible").evaluateAll(s => s.map(x => x.id).join()); assert.equal(await p.locator(".st-tabs a").count(), 3); await fits(p);
  await tab("Your profile"); assert.equal(await p.inputValue("#pf-first"), "Fay");
  // The avatar that was saved is a favourite too. Trying one on isn't, and a heart takes one away.
  assert.deepEqual(await favs(), [like]); const mine = await p.locator(".pf-pick [data-av]").nth(1).getAttribute("data-av"); await p.click(`.pf-pick [data-av="${mine}"]`); assert.deepEqual(await favs(), [like]); await p.click("#pf [type=submit]"); await p.waitForFunction(() => document.querySelectorAll(".pf-favs [data-av]").length === 2); assert.deepEqual(await favs(), [mine, like]); await p.locator(".pf-pick [data-av]").nth(2).click(); assert.equal((await favs()).length, 2); await p.click(`.pf-favs [data-av="${like}"]`); assert.equal(await p.getAttribute('.pf-pick [data-av][aria-pressed=true]', "data-av"), like); await p.click("#pf [type=submit]"); await p.waitForSelector('#pf-all-m:text-is("Saved.")'); assert.deepEqual(await favs(), [mine, like]); await p.click(`.pf-favs [data-fav="${mine}"]`); await p.waitForFunction(() => document.querySelectorAll(".pf-favs [data-av]").length === 1); await shot(p, "favs"); await p.fill("#pf-first", "Faye"); await tab("Theme"); assert.equal(await shown(), "st-theme"); assert.match(await p.textContent(".st-tabs a:first-child"), /Not saved/);
  await p.goBack(); await p.goBack(); assert.equal(await shown(), "st-data"); await p.goForward(); await p.goForward(); assert.equal(await shown(), "st-theme"); assert.match(p.url(), /tab=theme/);
  let asks = 0; p.on("dialog", x => { asks++; x.accept(); }); await p.check("[name=theme][value=focus]", { force: true }); await p.waitForFunction(() => document.documentElement.dataset.look === "focus" && document.querySelector(".st-tabs small")); assert.equal(asks, 0); assert.equal(await shown(), "st-theme");
  await tab("Your profile"); assert.equal(await p.inputValue("#pf-first"), "Faye"); await p.click('.tdp-bar a[href="?p=notes"]:visible, .tdp-bar .x-menu:visible'); await p.waitForTimeout(300); if (!asks) await p.goto(base + "?p=notes"); assert.equal(asks, 1);
  const q = await open(); await q.goto(base); await q.waitForSelector("#tdp-signin"); await person(q, "wren"); await q.click("#tdp-signin"); await q.waitForSelector(".tdp-bar"); // asked once, in any browser
  assert.deepEqual([...p.errs, ...q.errs], []); await p.context().close(); await q.context().close();
});

test("DataStreak lays a roadmap out in sections, and its buttons still work there", { skip: !real }, async () => {
  const p = await open(); await p.goto(base); await signIn(p, "uma"); await p.waitForSelector(".x-bytes"); await p.goto(base + "?p=beginner"); await p.click("#enroll"); await p.setViewportSize({ width: 1300, height: 900 }); await p.waitForSelector(".ds-rail #tabs");
  await p.evaluate(() => { location.hash = "step-select"; }); await p.waitForSelector(".ds-work #code"); assert.ok(await p.locator(".ds-sec").count() >= 4); assert.ok(await p.locator(".ds-day [aria-current=step]").count() === 1);
  await p.locator('[data-act="chk"]').first().click(); await p.waitForFunction(() => document.querySelector("#c0").textContent.trim()); await p.click("[data-act=fin]").catch(() => {});
  await p.evaluate(() => { location.hash = "story"; }); await p.locator(".ds-q textarea").first().fill("I moved the nightly load."); await p.waitForSelector(".ds-q.on"); await p.evaluate(() => { location.hash = "words"; }); await p.fill("#ds-find", "alias"); assert.ok(await p.locator("#view dl>div:visible").count() < 6);
  assert.deepEqual(p.errs, []); await p.context().close();
});

test("selected text becomes a note through the right-click menu, and a tag can be recoloured there", { skip: !real }, async () => {
  const p = await open(); await p.goto(base); await signIn(p, "max"); await uidOf(p); await p.goto(base + "?p=beginner"); await p.click("#enroll"); await p.waitForSelector("#tdp-path:not([hidden]) #view");
  await p.evaluate(() => { location.hash = "step-select"; }); await p.waitForSelector("#view p");
  const at = await p.evaluate(() => { const e = [...document.querySelectorAll("#view p")].find(x => x.textContent.length > 60 && x.getClientRects().length); e.scrollIntoView({ block: "center" }); const r = document.createRange(); r.selectNodeContents(e); getSelection().removeAllRanges(); getSelection().addRange(r); const b = r.getClientRects()[0]; return { x: b.x + 20, y: b.y + 8, t: e.textContent.trim().slice(0, 20) }; });
  await p.waitForTimeout(400); await p.mouse.click(at.x, at.y, { button: "right" }); await p.waitForSelector("#tdp-menu"); await shot(p, "menu"); await p.click('#tdp-menu [data-m=note]');
  const box = p.locator("#tdp-take-box"); assert.ok((await box.locator("[data-f=text]").inputValue()).includes(at.t));
  await box.locator("[data-f=title]").fill("From the page"); await box.locator("[data-f=name]").fill("Queries"); await box.locator(".tg-make").waitFor(); await box.locator('.tg-make .n-dot[data-c="7"]').click(); await shot(p, "take-note"); await box.locator("[data-make]").click();
  await box.locator('.tg-on .n-chip[data-c="7"]').waitFor(); await box.locator(".tg-pen").first().click(); await box.locator(".tg-edit input[maxlength]").fill("SQL queries"); await box.locator('.tg-edit .n-dot[data-c="3"]').click(); await shot(p, "tag-edit"); await box.locator("[data-keep]").click();
  await box.locator('.tg-on .n-chip[data-c="3"]:has-text("SQL queries")').waitFor(); await fits(p); await shot(p, "take-note-phone"); await p.setViewportSize({ width: 1200, height: 850 });
  await box.locator("[type=submit]").click(); await box.waitFor({ state: "detached" });
  const notes = await stored(await uidOf(p), "notes"); assert.equal(notes.length, 1); assert.match(notes[0].id, /^beginner~step-select~/); assert.equal(notes[0].title, "From the page");
  assert.deepEqual(p.errs, []); await p.context().close();
});

test("only the owner has issues: added, changed, closed and found by number", async () => {
  const other = await open(); await other.goto(base + "?p=issues"); await signIn(other, "ned"); assert.equal(await other.locator('.x-list a:has-text("Issues")').count(), 0); assert.equal(await other.locator(".i-main").count(), 0); await other.context().close();
  const p = await open(); await p.goto(base); await signIn(p, "owner", "23267418"); await p.goto(base + "?p=issues"); await p.waitForSelector(".i-tools"); await p.click("[data-i=new]");
  await p.fill("#if-t", "Dark <b>map</b>"); await p.fill("#if-s", "Short words"); await p.fill("#if-b", "## What\n- [ ] one\n<script>x</script>"); await p.selectOption("#if-k", "bug"); await p.click(".i-form [type=submit]");
  await p.waitForSelector(".i-one"); assert.match(p.url(), /#1$/); assert.match(await p.textContent(".i-one h1"), /#1 Dark <b>map<\/b>/); assert.match(await p.textContent(".i-body"), /<script>x<\/script>/); await shot(p, "issue");
  await p.click("[data-i=edit]"); await p.selectOption("#if-st", "review"); await p.click(".i-form [type=submit]"); await p.waitForSelector('.i-state:has-text("Ready for review")');
  await p.click("[data-i=closed]"); await p.waitForSelector('.i-state:has-text("Closed")'); await p.click('a:has-text("All issues")'); await p.waitForSelector('[data-show=closed]:has-text("1")'); assert.equal(await p.locator(".i-grid li").count(), 0);
  await p.click("[data-show=closed]"); assert.equal(await p.locator(".i-grid li").count(), 1);
  await p.click("[data-i=new]"); await p.fill("#if-t", "Second"); await p.click(".i-form [type=submit]"); await p.waitForSelector('.i-one:has-text("#2")'); await p.reload(); await p.waitForSelector('.i-one:has-text("Second")'); await p.goto(base + "?p=issues"); await p.waitForSelector(".i-grid li"); await shot(p, "issues"); await fits(p);
  assert.deepEqual(p.errs, []); await p.context().close();
});

test("a roadmap for some people only: others don't see it, can ask, and get in when the owner says so", { skip: !real }, async () => {
  const own = await open(), p = await open(); let kept;
  try {
    await own.goto(base); await signIn(own, "owner", "23267418"); await own.goto(base + "?p=settings&tab=roadmaps"); const box = own.locator('[data-path="beginner"]'); await box.waitFor(); await shot(own, "settings", { fullPage: true });
    const save = async () => { await box.locator("[data-save]").click(); await box.locator('.n-msg:has-text("Saved.")').waitFor(); };
    await box.locator('input[value="some"]').check(); await box.locator("form").waitFor(); assert.match(await box.textContent(), /Not saved yet/); await save(); assert.match(await box.textContent(), /Push to Dev and Go Live once/); assert.doesNotMatch(await box.textContent(), /key|npm/); await shot(own, "who");
    // Saving gave every roadmap a lock of its own. Once the published files use it, nothing more is asked.
    if (kept = locked) { locked = { ...kept }; for (const id of ["roadmap", "beginner", "databricks", "terraform"]) { let jwk; await env.withSecurityRulesDisabled(async c => { jwk = (await getDoc(doc(c.firestore(), "public/key-" + id))).data().jwk; }); locked[id + ".enc"] = await lock(id, readFileSync(`content/${id}.html`), JSON.parse(jwk)); } }
    await own.reload(); await box.locator('.n-msg:text-is("Only you can see it.")').waitFor();
    await p.goto(base); await signIn(p, "oda", "77"); assert.equal(await p.locator('a[href^="?p=beginner"]').count(), 0); await p.goto(base + "?p=beginner"); await p.waitForSelector("#ask"); await shot(p, "ask"); await p.click("#ask"); await p.waitForSelector('#ask:has-text("Asked")');
    await own.reload(); await box.locator("[data-ok]").waitFor(); assert.match(await box.textContent(), /oda@example\.com/); await shot(own, "asked", { fullPage: true }); await box.locator("[data-ok]").click(); await box.locator('[data-del="77"]').waitFor();
    await p.goto(base + "?p=beginner"); await p.waitForSelector("#enroll");
    // By GitHub name: the account's number is what's kept.
    await own.route("https://api.github.com/users/**", r => r.fulfill({ json: { id: 88, login: "pia" } })); await box.locator("[name=q]").fill("@pia"); await box.locator("form [type=submit]").click(); await box.locator('[data-del="88"]').waitFor(); await save();
    await box.locator('[data-del="77"]').click(); await box.locator('[data-del="77"]').waitFor({ state: "detached" }); await save();
    await p.goto(base + "?p=beginner"); await p.waitForSelector("#ask");
    assert.deepEqual([...own.errs, ...p.errs], []);
  } finally { locked = kept || locked; await env.withSecurityRulesDisabled(c => deleteDoc(doc(c.firestore(), "roadmaps/beginner"))); await own.context().close(); await p.context().close(); }
});

test("a theme is kept for the next browser, and a backup puts progress back", { skip: !real }, async () => {
  const p = await open(); await p.goto(base); await reader(p, "pam"); const uid = await uidOf(p);
  await env.withSecurityRulesDisabled(async c => { await setDoc(doc(c.firestore(), "users", uid, "roadmap", "progress"), { done: { w1d1: "2026-12-20" } }); await setDoc(doc(c.firestore(), "users", uid, "keywords", "k"), { name: "Kept", color: 1 }); });
  await p.goto(base + "?p=settings&tab=data"); const [file] = await Promise.all([p.waitForEvent("download"), p.click("#b-save")]), text = readFileSync(await file.path(), "utf8"); assert.match(file.suggestedFilename(), /^datastreak-[\d-]+\.json$/); assert.doesNotMatch(text, /example\.com/);
  await env.withSecurityRulesDisabled(async c => { await setDoc(doc(c.firestore(), "users", uid, "roadmap", "progress"), { done: {} }); await deleteDoc(doc(c.firestore(), "users", uid, "keywords", "k")); });
  const put = (name, t) => p.setInputFiles("#b-file", { name, mimeType: "application/json", buffer: Buffer.from(t) });
  await put("x.json", '{"site":"else"}'); await p.waitForSelector('#tdp-msg:has-text("isn\'t a backup")'); await put("b.json", text); await p.click("[data-yes]"); await p.waitForSelector('#tdp-msg:has-text("Restored")');
  assert.deepEqual((await stored(uid, "roadmap"))[0].done, { w1d1: "2026-12-20" }); assert.equal((await stored(uid, "keywords"))[0].name, "Kept");
  await p.click('.st-tabs a:has-text("Theme")'); await p.check('[name=theme][value=trail]', { force: true }); await p.waitForFunction(() => document.documentElement.dataset.look === "trail"); await p.waitForTimeout(500);
  const q = await open(); await q.goto(base); await signIn(q, "pam"); await q.waitForFunction(() => document.documentElement.dataset.look === "trail"); assert.deepEqual([...p.errs, ...q.errs], []);
  await p.context().close(); await q.context().close();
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
    await p.goto(base); await reader(p, "joe"); await p.goto(base + "?p=beginner#step-select"); await p.waitForSelector("#tdp-pill:not([hidden])");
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
    await other.goto(base); await reader(other, "kim"); assert.equal(await other.locator("#tdp-env").count(), 0);
// Everyone else, signed in or not, is told and moved to the same page on Live, and never sees any of Dev.
    const turnedAway = async at => {
      await other.addInitScript(() => { new MutationObserver(() => { if (location.pathname.endsWith("/dev/") && document.querySelector(".tdp-bar,#tdp-path,#tdp-signin")) sessionStorage.setItem("leak", "1"); }).observe(document, { childList: true, subtree: true }); });
      await other.goto(base + "dev/" + at); await other.waitForSelector("h1:has-text(\"You don't have access to this page\")"); await shot(other, "away");
      await other.waitForURL(base + at.replace(/branch=\w+&?/, "").replace(/\?$/, "")); assert.equal(await other.evaluate(() => sessionStorage.getItem("leak")), null);
    };
    await turnedAway("?branch=trial&p=beginner#help"); await other.waitForSelector("#tdp-path:not([hidden])");
    await tap(other, "#tdp-out"); await other.waitForSelector("#tdp-signin"); await turnedAway("?p=notes"); await other.waitForSelector("#tdp-signin"); await reader(other, "kim");
    await other.goto(base); await other.waitForSelector(".tdp-bar");

    const id = deploy("dev", "d");
    await p.goto(base); await reader(p, "owner", "23267418"); assert.equal(await p.getAttribute("#tdp-env", "aria-checked"), "false"); await shot(p, "live-owner");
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
    const next = deploy("dev", "e"); await tap(p, "#tdp-env"); await onRelease(p, next); await p.waitForSelector(".tdp-bar"); await shot(p, "dev-home"); await p.keyboard.press("Tab"); const last = deploy("dev", "f"); await back(p); await p.click("#tdp-new button"); await onRelease(p, last);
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
    await p.goto(base); const main = deploy("dev", "a"), trial = branch("new-look/<b>", "b"); await reader(p, "owner", "23267418"); await p.goto(base + "dev/?p=beginner#step-select"); await p.waitForSelector("#tdp-pill:not([hidden])");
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

for (const [id, step, other, name] of [["databricks", "platform", "secrets", "Databricks and PySpark"], ["terraform", "why", "uc", "Terraform Roadmap"]]) test(`${name}: saves to the account, shows up on the board and opens in every theme`, { skip: !real }, async () => {
  const p = await open(); await p.goto(base); await reader(p, id.slice(0, 5)); const uid = await uidOf(p); await p.goto(`${base}?p=${id}#step-${step}`);
  await p.waitForSelector("#tdp-path:not([hidden]) [data-act=fin]"); await p.click("[data-act=fin]"); await p.click("[data-act=fin]");
  let saved; for (let i = 0; i < 40 && !saved?.done?.[step]; i++) { await p.waitForTimeout(100); saved = (await stored(uid, id))[0]; }
  assert.deepEqual(saved.done, { [step]: 1 });
  await p.goto(base); await p.waitForFunction(name => document.body.textContent.includes(name), name); if (process.env.SHOTS) await p.screenshot({ path: process.env.SHOTS + `/home-${id}.png`, fullPage: true });
  const errors = []; p.on("pageerror", e => errors.push(e.message));
  for (const f of readdirSync("src/themes")) {
    const t = f.replace(/\.css$/, ""); if (t === f || ["kit", "datastreak-path"].includes(t)) continue;
    await p.goto(base + "?p=settings&tab=theme"); await p.waitForSelector("[name=theme]", { state: "attached" }); await p.evaluate(t => document.querySelector(`[name=theme][value=${t}]`).click(), t); await p.waitForFunction(t => document.documentElement.dataset.look === t, t);
    for (const at of ["", "#step-" + other, "#topics"]) { await p.goto(`${base}?p=${id}&t=${t}${at}`); await p.waitForSelector("#tdp-path:not([hidden]) #view > *", { state: "attached" }); if (process.env.SHOTS) { await p.waitForTimeout(400); await p.screenshot({ path: `${process.env.SHOTS}/${id}-${t}${at}.png`.replace("#", "-") }); } }
  }
  assert.deepEqual(errors, []); await p.context().close();
});
test("progress names the next thing on each path", { skip: !real }, async () => {
  const { dayUnits, roadmapUnits, summary } = await import("../src/units.js"), read = p => JSON.parse(readFileSync(`content/${p}.html`, "utf8").match(/id="tdp-index">(.*?)<\/script>/s)[1]);
  const b = read("beginner"), r = read("roadmap"), P = PATHS;
  const fresh = summary(P[0], dayUnits(b.items, {}, "beginner"), b.topics); assert.equal(fresh.units.length, 30); assert.equal(fresh.started, false); assert.equal(fresh.next.n, 1);
  const day1 = dayUnits(b.items, {}, "beginner")[0].parts, done = { done: {}, drill: {}, proj: {}, test: { 1: { s: 7, of: 10 } } };
  for (const x of day1) if (x.kind === "step") done.done[x.href.split("#step-")[1]] = 1; else if (x.kind === "practice") for (let k = 0; k < 40; k++) done.drill[x.href.split("#practice-")[1] + ":" + k] = 1;
  const after = summary(P[0], dayUnits(b.items, done, "beginner"), b.topics); assert.equal(after.next.n, 2); assert.equal(after.units[0].done, after.units[0].total); assert.equal(after.done, day1.length);
  const w = summary(P[1], roadmapUnits(r.items, { done: { [r.items.find(x => x.i).i]: "2027-01-01" } }), r.topics); assert.equal(w.units.length, 48); assert.equal(w.done, 1); assert.equal(w.next.n, 1); assert.ok(w.units.every(u => u.title && u.total));
  for (const [i, n] of [[2, 54], [3, 24]]) { const id = P[i].id, d = read(id), all = { done: {}, drill: {}, proj: {}, score: {}, test: {} }, days = dayUnits(d.items, all, id); assert.equal(days.length, n); assert.equal(days.length, parseInt(P[i].len));
  for (const u of days) { all.test[u.n] = { s: 1, of: 1 }; for (const x of u.parts) { const [, k, at] = x.href.match(/#(\w+)-(\w+)$/); if (k === "step") all.done[at] = 1; else if (k === "mock") all.score[at] = 0; else for (let j = 0; j < 40; j++) all[k === "project" ? "proj" : "drill"][at + ":" + j] = 1; } }
  assert.equal(summary(P[i], dayUnits(d.items, all, id), d.topics).next, null); }
});
