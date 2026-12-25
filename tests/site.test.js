// Drives the built site in a browser against the Firebase emulators, with two small stand-in paths,
// or with the real ones when content/ exists.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { existsSync, readFileSync } from "node:fs";
import { extname } from "node:path";
import { chromium } from "playwright";
import { lock } from "../tools/lock.mjs";
import { initializeTestEnvironment } from "@firebase/rules-unit-testing";
import { doc, setDoc, getDoc, deleteDoc } from "firebase/firestore";

const PROJECT = "demo-tdp", TYPES = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".svg": "image/svg+xml" };
const real = existsSync("content/roadmap.html");
let env, server, base, browser, locked;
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

test("notes are filed under coloured keywords", async () => {
  const p = await open(); await p.goto(base + "?p=notes"); await signIn(p, "eve");
  await p.waitForSelector("#n-body:not([hidden])");
  const addWord = async (name, color) => { await p.fill("#k-name", name); await p.check(`[name=k-color][value="${color}"]`); await p.click("#k-add"); await p.waitForSelector(`#k-list .n-chip:text-is("${name}")`); };
  await addWord("SQL", 5); await addWord("Spark", 1);
  await p.fill("#k-name", "sql"); await p.click("#k-add"); assert.match(await p.textContent("#k-msg"), /already have/);
  await p.fill("#k-name", "");

  await p.fill("#n-title", "Window functions"); await p.fill("#n-text", "<b>ROW_NUMBER</b> has no ties");
  await p.click("#n-save"); assert.match(await p.textContent("#n-msg"), /at least one keyword/);
  assert.equal(await p.locator(".n-note").count(), 0);
  await p.click('#n-pick button:has-text("SQL")'); await p.click('#n-pick button:has-text("Spark")'); await p.click("#n-save");
  await p.waitForFunction(() => document.querySelector("#n-msg").textContent === "Saved.");
  await p.fill("#n-title", "Shuffle"); await p.click('#n-pick button:has-text("Spark")'); await p.click("#n-save");
  await p.waitForFunction(() => document.querySelectorAll(".n-note").length === 2 && document.querySelector("#n-msg").textContent === "Saved.");
  if (process.env.SHOTS) { await p.screenshot({ path: process.env.SHOTS + "/notes.png", fullPage: true }); await p.setViewportSize({ width: 360, height: 800 }); await p.screenshot({ path: process.env.SHOTS + "/notes-phone.png", fullPage: true }); assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth)); }

  await p.reload(); await p.waitForSelector(".n-note");
  await p.click('#n-filter button:has-text("SQL")');
  assert.deepEqual(await p.locator(".n-note h3").allTextContents(), ["Window functions"]);
  assert.equal(await p.textContent(".n-note .n-text"), "<b>ROW_NUMBER</b> has no ties");
  await p.click('#n-filter button:has-text("SQL")');

  await p.click('[aria-label="Delete Spark"]'); assert.match(await p.textContent("#k-msg"), /only keyword on one note/);
  await p.locator(".n-note", { hasText: "Shuffle" }).locator("[data-act=n-edit]").click();
  await p.click('#n-pick button:has-text("SQL")'); await p.click("#n-save");
  await p.waitForFunction(() => document.querySelector("#n-msg").textContent === "Saved.");
  await p.click('[aria-label="Delete Spark"]'); await p.click('[aria-label="Delete Spark"]');
  await p.waitForFunction(() => document.querySelectorAll("#k-list .n-word").length === 1);
  assert.equal(await p.locator('.n-note .n-chip:text-is("SQL")').count(), 2);
  await p.locator("[data-act=n-del]").first().click(); await p.locator("[data-act=n-del]").first().click();
  await p.waitForFunction(() => document.querySelectorAll(".n-note").length === 1);
  await p.reload(); await p.waitForSelector(".n-note"); assert.equal(await p.locator(".n-note").count(), 1);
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
  await p.click("#s-adv"); await p.click('#s-words button:has-text("Tuning")'); assert.deepEqual(await titles(), ["Broadcast rule"]);
  if (process.env.SHOTS) { await p.click("#s-clear"); await p.waitForTimeout(100); await p.screenshot({ path: process.env.SHOTS + "/search.png" }); await p.setViewportSize({ width: 360, height: 800 }); await p.screenshot({ path: process.env.SHOTS + "/search-phone.png", fullPage: false }); assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), "fits a phone"); await p.setViewportSize({ width: 1200, height: 850 }); await p.click('#s-words button:has-text("Tuning")'); }
  await p.click('.s-hit a:has-text("Broadcast rule")'); await p.waitForSelector('.n-note.tdp-found:has-text("Broadcast rule")');
  await p.goBack(); await p.waitForSelector(".s-hit"); assert.deepEqual(await titles(), ["Broadcast rule"]);

  await p.click("#s-clear"); await p.check('[name=kind][value=lesson]'); await p.check('[name=src][value=roadmap]'); await p.fill("#s-from", "3"); await p.fill("#s-to", "3"); await search("");
  assert.ok((await p.locator(".s-hit .n-mut").allTextContents()).every(t => /Lesson · .*(Week 3|Week overview)/.test(t)));
  await p.locator('.s-hit a[href*="open=w3"]').first().click(); await p.waitForSelector("#dlg:not([hidden]) #nt");
  assert.ok(!(await p.evaluate(() => location.search)).includes("open"));

  await p.goto(base + "?p=search"); await search("zanzibar"); await p.click(".s-hit a"); await p.waitForSelector("#dlg:not([hidden])"); assert.equal(await p.inputValue("#nt"), "remember zanzibar");
  await p.goto(base + "?p=search"); await search("difference between WHERE and HAVING");
  const hit = p.locator('.s-hit:has(a[href*="open=sql1"])'); assert.match(await hit.textContent(), /Open it to see the answer/); await hit.locator("a").click();
  await p.waitForFunction(() => /WHERE and HAVING/.test(document.querySelector(".drill .q")?.textContent || ""));
  await p.goto(base + "?p=search"); await search("qqqqzz"); await p.waitForFunction(() => /Nothing found/.test(document.querySelector("#s-msg")?.textContent));
  assert.deepEqual(p.errs, []); await p.context().close();
});
