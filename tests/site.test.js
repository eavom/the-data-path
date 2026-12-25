// Drives the built site in a browser against the Firebase emulators, with two small stand-in paths,
// or with the real ones when content/ exists.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { existsSync, readFileSync } from "node:fs";
import { extname } from "node:path";
import { chromium } from "playwright";
import { lock } from "../tools/lock.mjs";
import { stamps } from "../tools/stamp.mjs";
import { initializeTestEnvironment } from "@firebase/rules-unit-testing";
import { doc, setDoc, getDoc, deleteDoc } from "firebase/firestore";

const PROJECT = "demo-tdp", TYPES = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".svg": "image/svg+xml" };
const real = existsSync("content/roadmap.html");
let env, server, base, browser, locked, live = null; // live: a newer deploy, as { file: text }
const publish = async jwk => { locked = {}; for (const p of ["roadmap", "beginner"]) locked[`paths/${p}.enc`] = await lock(p, real ? readFileSync(`content/${p}.html`) : `<h1>${p}</h1>`, JSON.parse(jwk)); };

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
    if (live?.[f]) { r.setHeader("content-type", TYPES[extname(f)] || "application/json"); return r.end(live[f]); }
    if (locked[f]) return r.end(locked[f]);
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
  await p.click('a[href="?p=roadmap"]'); await p.waitForSelector("#tdp-path:not([hidden]) [data-done]");
  await p.locator("[data-done]").first().click();
  for (let i = 0; i < 40 && !(await progressDocs()).length; i++) await p.waitForTimeout(100);
  await p.goto(base + "?p=beginner#help"); await p.waitForSelector("#bin");
  await p.goto(base + "?p=roadmap"); await p.waitForSelector("#tdp-path:not([hidden]) [data-done]");
  const docs = await progressDocs(); assert.equal(docs.length, 1); assert.equal(Object.keys(docs[0][1].done).length, 1);

  await p.click("#tdp-out"); await p.waitForSelector("#tdp-signin");
  assert.equal(await p.evaluate(() => Object.keys(localStorage).filter(k => k.startsWith("tdp-")).length), 0);
  await signIn(p, "bob"); await p.goto(base + "?p=roadmap"); await p.waitForSelector("#tdp-path:not([hidden]) [data-done]");
  assert.equal(await p.evaluate(ticked), 0);
  assert.deepEqual(p.errs, []);

  const q = await open(360); await q.goto(base); await signIn(q, "ann"); await q.goto(base + "?p=roadmap");
  await q.waitForSelector("#tdp-path:not([hidden]) [data-done]");
  assert.equal(await q.evaluate(ticked), 1);
  assert.ok(await q.evaluate(() => document.documentElement.scrollWidth <= innerWidth), "fits a phone");
  if (process.env.SHOTS) { await q.screenshot({ path: process.env.SHOTS + "/phone.png" }); await p.screenshot({ path: process.env.SHOTS + "/roadmap.png" }); await p.goto(base + "?p=beginner"); await p.waitForSelector("#tdp-path:not([hidden])"); await p.screenshot({ path: process.env.SHOTS + "/beginner.png" }); await p.goto(base); await p.waitForSelector(".tdp-paths"); await p.screenshot({ path: process.env.SHOTS + "/home.png" }); await p.click("#tdp-out"); await p.waitForSelector("#tdp-signin"); await p.screenshot({ path: process.env.SHOTS + "/landing.png" }); }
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
  await publish(first); await q.goto(base + "?p=roadmap"); await q.waitForSelector("#tdp-path:not([hidden]) h1");
  assert.deepEqual(q.errs, []); await q.context().close();
});

const uidOf = p => p.evaluate(() => Object.keys(localStorage).filter(k => k.startsWith("firebase:authUser")).map(k => JSON.parse(localStorage[k]).uid)[0]);
const stored = async (uid, col) => { let out; await env.withSecurityRulesDisabled(async c => { const { getDocs, collection } = await import("firebase/firestore"); out = (await getDocs(collection(c.firestore(), "users", uid, col))).docs.map(d => ({ ...d.data(), id: d.id })); }); return out; };
const shot = async (p, name, opts) => { if (process.env.SHOTS) await p.screenshot({ path: `${process.env.SHOTS}/${name}.png`, ...opts }); };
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

  await p.goto(base + "?p=roadmap#week-1"); await p.waitForSelector("#tdp-path:not([hidden]) [data-open=w1d1]");
  await p.click('button[data-open="w1d1"]'); await p.fill("#nbx [data-f=text]", "Session note"); await p.click('#nbx [data-nb=pick]:has-text("Basics")'); await p.click("#nbx [type=submit]");
  await p.waitForSelector("#nbx .n-note"); await shot(p, "session-notes"); await p.click("#nclose"); assert.equal(await p.textContent('button[data-open="w1d1"]'), "Notes (1)");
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
  await p.click('.tdp-find a:has-text("Advanced search")'); await p.waitForSelector("#s-more:not([hidden])");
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

test("the version marks match the files", () => {
  for (const [f, text] of Object.entries(stamps())) assert.equal(readFileSync(f, "utf8"), text, f + ": run npm run build");
});

test("a newer version loads by itself, and never over unfinished work", async () => {
  const now = JSON.parse(readFileSync("version.json", "utf8")), html = readFileSync("index.html", "utf8");
  const deploy = v => { live = { "version.json": JSON.stringify({ ...now, ...v }), "index.html": html.replaceAll("?v=" + now.site, "?v=" + (v.site || now.site)) }; };
  const on = p => p.evaluate(() => new URL(document.querySelector('script[src*="app.js"]').src).searchParams.get("v"));
  let away = 0;
  const back = p => p.evaluate(ms => { const real = Date.now; Date.now = () => real() + ms; document.dispatchEvent(new Event("visibilitychange")); Date.now = real; }, away += 120000);
  const p = await open(); let loads = 0; p.on("load", () => loads++);
  try {
    await p.goto(base); await signIn(p, "joe"); await p.goto(base + "?p=notes"); await p.waitForSelector("#n-new textarea");
    // The browser still holds the old page, as it would within ten minutes. An ordinary visit ends on the new one.
    await p.goto(base); await p.waitForSelector(".tdp-paths"); deploy({ site: "aaaaaaaaaa" });
    await p.goto(base + "?p=notes"); await p.waitForFunction(() => document.querySelector('script[src$="app.js?v=aaaaaaaaaa"]'));
    await p.waitForSelector("#n-new textarea");

    // Someone writing a note is only told, and the note stays.
    await p.fill("#n-new textarea", "half written"); deploy({ site: "bbbbbbbbbb" }); await back(p);
    await p.waitForSelector("#tdp-new"); await shot(p, "new-version"); await p.click("#tdp-new button");
    await p.waitForFunction(() => /Save or cancel/.test(document.querySelector("#tdp-new").textContent));
    assert.equal(await p.inputValue("#n-new textarea"), "half written"); assert.equal(await on(p), "aaaaaaaaaa");
    await fits(p); await p.fill("#n-new [data-f=name]", "Draft"); await p.click("#n-new [type=submit]"); await p.waitForSelector(".n-note");
    await p.click("#tdp-new button"); await p.waitForFunction(() => document.querySelector('script[src$="app.js?v=bbbbbbbbbb"]'));
    await p.waitForSelector('.n-note:has-text("half written")');

    // A new path file alone counts too, for a reader who has that path open and comes back to it.
    await p.goto(base + "?p=beginner"); await p.waitForSelector("#tdp-path:not([hidden])"); await p.waitForTimeout(300);
    loads = 0; deploy({ site: "bbbbbbbbbb", roadmap: "1" }); await back(p); await p.waitForTimeout(500); assert.equal(loads, 0);
    deploy({ site: "bbbbbbbbbb", roadmap: "1", beginner: "2" }); await Promise.all([p.waitForEvent("load"), back(p)]);
    await p.waitForSelector("#tdp-path:not([hidden])"); await p.waitForTimeout(500); assert.equal(loads, 1); assert.equal(await p.locator("#tdp-new").count(), 0);

    // While the new page isn't being served everywhere yet, nothing reloads.
    live["version.json"] = JSON.stringify({ ...now, site: "cccccccccc" }); await back(p); await p.waitForTimeout(500); assert.equal(loads, 1);
    assert.deepEqual(p.errs, []);
  } finally { live = null; await p.context().close(); }
});
