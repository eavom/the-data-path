// Squads, mentions, the bell and the marks on paragraphs, with several readers in a browser against the Firebase emulators. Needs the real roadmaps in content/.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { existsSync, readFileSync } from "node:fs";
import { extname } from "node:path";
import { chromium } from "playwright";
import { initializeTestEnvironment } from "@firebase/rules-unit-testing";
import { doc, setDoc } from "firebase/firestore";
import { lock } from "../tools/lock.mjs";

const TYPES = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".svg": "image/svg+xml", ".webp": "image/webp" }, SHOTS = process.env.SHOTS, real = existsSync("content/beginner.html");
let env, server, base, browser, rules = readFileSync("firestore.rules", "utf8");
const shot = (p, name, o) => SHOTS && p.screenshot({ path: `${SHOTS}/${name}.png`, ...o });
before(async () => {
  env = await initializeTestEnvironment({ projectId: "demo-tdp", firestore: { rules, host: "127.0.0.1", port: 8080 } }); await env.clearFirestore();
  await fetch("http://127.0.0.1:9099/emulator/v1/projects/demo-tdp/accounts", { method: "DELETE" }); // accounts of an earlier test file aren't new ones
  const pair = await crypto.subtle.generateKey({ name: "RSA-OAEP", modulusLength: 3072, publicExponent: new Uint8Array([1, 0, 1]), hash: "SHA-256" }, true, ["encrypt", "decrypt"]), enc = {};
  await env.withSecurityRulesDisabled(async c => setDoc(doc(c.firestore(), "content/key"), { jwk: JSON.stringify(await crypto.subtle.exportKey("jwk", pair.privateKey)) }));
  if (real) for (const p of ["roadmap", "beginner", "databricks", "terraform"]) enc[p] = await lock(p, readFileSync(`content/${p}.html`), await crypto.subtle.exportKey("jwk", pair.publicKey));
  server = createServer((q, r) => {
    let f = new URL(q.url, "http://x").pathname.slice(1) || "index.html";
    if (f === "config.js") { r.setHeader("content-type", TYPES[".js"]); return r.end('window.TDP_CONFIG={apiKey:"fake",authDomain:"localhost",projectId:"demo-tdp",appId:"x",emulators:{auth:"http://127.0.0.1:9099",firestorePort:8080}}'); }
    const path = /^releases\/\w+\/paths\/(\w+)\.enc$/.exec(f); if (path) return r.end(enc[path[1]]);
    f = f.replace(/^releases\/\w+\//, "build/"); if (f.includes("..") || !existsSync(f)) { r.statusCode = 404; return r.end(); } r.setHeader("content-type", TYPES[extname(f)] || "application/json"); r.end(readFileSync(f));
  }).listen(0);
  base = `http://localhost:${server.address().port}/`; browser = await chromium.launch();
});
after(async () => { await browser?.close(); server?.close(); await env?.cleanup(); });

async function reader(name, id = name, enrolled = ["beginner"]) {
  const c = await browser.newContext({ viewport: { width: 1280, height: 850 } }); await c.route(u => !["localhost", "127.0.0.1"].includes(u.hostname), r => r.abort());
  const p = await c.newPage(); p.errs = []; p.on("pageerror", e => p.errs.push(e.message)); p.setDefaultTimeout(15000);
  await p.goto(base); await p.waitForSelector("#tdp-signin"); await p.evaluate(u => { window.TDP_TEST_USER = u; }, { sub: id, email: name + "@example.com", name }); await p.click("#tdp-signin");
  await p.waitForSelector(".pf-main form"); await p.fill("#pf-name", name); await p.fill("#pf-first", "Test"); await p.check("[name=gender][value=none]", { force: true }); await p.click(".pf-main [type=submit]"); await p.waitForSelector(".tdp-bar");
  const uid = await p.evaluate(() => Object.keys(localStorage).filter(k => k.startsWith("firebase:authUser")).map(k => JSON.parse(localStorage[k]).uid)[0]);
  await env.withSecurityRulesDisabled(c => setDoc(doc(c.firestore(), "users", uid, "me", "enrolled"), Object.fromEntries(enrolled.map(e => [e, Date.now()])))); await p.reload(); await p.waitForSelector(".tdp-bar");
  await p.waitForFunction(({ uid, n }) => { const l = JSON.parse(localStorage["tdp-link:" + uid] || "{}"); return l.name && Object.keys(l).length >= 2 + n; }, { uid, n: enrolled.length }); await p.waitForFunction(uid => localStorage["tdp-rank:" + uid], uid); return p;
}
const go = async (p, to, sel) => { await p.goto(base + to); await p.waitForSelector(sel); };
const unread = (p, n) => p.waitForFunction(n => { const b = document.querySelector("#tdp-bell b"); return b && (n ? b.textContent === String(n) && !b.hidden : b.hidden); }, n);
const bells = async p => { if (!await p.locator("#tdp-bells").count()) await p.click("#tdp-bell"); await p.waitForFunction(() => { const l = document.querySelectorAll("#tdp-bells li"); return l.length && !/Loading/.test(l[0].textContent); }); return (await p.locator("#tdp-bells li").allTextContents()).map(t => t.replace(/\s+/g, " ")); };
const tag = async box => { await box.locator("[data-f=name]").fill("Team"); await box.page().waitForTimeout(50); await box.locator("[data-f=name]").press("Enter"); await box.locator(".tg-on .n-chip").waitFor(); };
// Selects a paragraph of the step and takes a note on it.
async function take(p, nth = 0) {
  const at = await p.evaluate(nth => { const e = [...document.querySelectorAll("#view p")].filter(x => x.textContent.length > 60 && x.getClientRects().length)[nth]; e.scrollIntoView({ block: "center" }); const r = document.createRange(); r.selectNodeContents(e); getSelection().removeAllRanges(); getSelection().addRange(r); const b = r.getClientRects()[0]; return { x: b.x + 20, y: b.y + 8, t: e.textContent.trim().slice(0, 30) }; }, nth);
  await p.waitForTimeout(300); await p.mouse.click(at.x, at.y, { button: "right" }); await p.click("#tdp-menu [data-m=note]"); return { box: p.locator("#tdp-take-box"), ...at };
}
const write = async (box, text) => { const a = box.locator("[data-f=text]"); await a.focus(); await box.page().keyboard.press("Control+End"); await a.pressSequentially(text, { delay: 8 }); };
let ann, bob, eva, mova;

test("a new reader is told they're in @alldatastreakusers, and the name opens its members", { skip: !real }, async () => {
  mova = await reader("Mova", "23267418"); ann = await reader("Ann"); bob = await reader("Bob"); eva = await reader("Eva", "Eva", []);
  await unread(eva, 1); assert.match((await bells(eva)).join(), /You're in @alldatastreakusers/); await unread(eva, 0);
  await eva.click('#tdp-bells a:has-text("@alldatastreakusers")'); await eva.waitForSelector(".sq-people li"); const all = await eva.textContent(".sq-people"); for (const n of ["Ann", "Bob", "Mova", "Eva"]) assert.match(all, new RegExp(n));
  await eva.reload(); await eva.waitForSelector(".sq-people li"); await unread(eva, 0);
  await unread(ann, 2); const a = (await bells(ann)).join(); assert.match(a, /@alldatastreakusers/); assert.match(a, /@30DaysBeginnerPathSquad/); await shot(ann, "bell-new");
  assert.match((await bells(mova)).join(), /@creator/);
  await go(ann, "?p=squads&s=creator", ".sq-people li"); assert.match(await ann.textContent(".sq-people"), /Mova/); assert.equal(await ann.locator(".sq-people li").count(), 1);
  await go(ann, "?p=squads&s=path-beginner", ".sq-people li"); assert.equal(await ann.locator(".sq-people li").count(), 3); await shot(ann, "squad-roadmap");
  await go(eva, "?p=squads&s=path-beginner", "h1.sq-name,h1"); await eva.waitForSelector("text=Enroll to join"); 
});
test("enrolling puts a reader in the roadmap's Squad", { skip: !real }, async () => {
  await go(eva, "?p=terraform", "#enroll"); await eva.click("#enroll"); await eva.waitForSelector("#tdp-path:not([hidden])"); await unread(eva, 1); assert.match((await bells(eva)).join(), /@TerraformSquad/);
  await go(eva, "?p=squads&s=path-terraform", ".sq-people li"); assert.match(await eva.textContent(".sq-people"), /Eva/);
});
test("a reader makes a Squad, adds people, and they can leave", { skip: !real }, async () => {
  await go(ann, "?p=squads", "#sq-name"); await ann.fill("#sq-name", "Creator"); await ann.click("#sq-new [type=submit]"); assert.match(await ann.textContent("#sq-msg"), /already/);
  await shot(ann, "squads", { fullPage: true });
  await ann.fill("#sq-name", "NightOwls"); await ann.click("#sq-new [type=submit]"); await ann.waitForSelector("#sq-who");
  for (const n of ["Bob", "Eva"]) { await ann.fill("#sq-who", n); await ann.click("#sq-add [type=submit]"); await ann.waitForSelector(`.sq-people a:text-is("${n}")`); }
  await ann.fill("#sq-who", "Nobody1"); await ann.click("#sq-add [type=submit]"); await ann.waitForFunction(() => /Nobody shows/.test(document.querySelector("#sq-msg").textContent)); await shot(ann, "squad-own");
  await bob.waitForFunction(() => +document.querySelector("#tdp-bell b").textContent >= 1); assert.match((await bells(bob)).join(), /Ann added you to @NightOwls/);
  await bob.click('#tdp-bells a:has-text("@NightOwls")'); await bob.waitForSelector(".sq-people li"); assert.equal(await bob.locator("#sq-add").count(), 0);
  await go(eva, "?p=squads", ".sq-list"); await eva.click('.sq-list a:has-text("@NightOwls")'); await eva.click("[data-end]"); await eva.click("[data-end]"); await eva.waitForSelector("#sq-new"); assert.equal(await eva.locator('.sq-list a:has-text("@NightOwls")').count(), 0);
});
test("a mention shares one note with that person, who lands on its paragraph", { skip: !real }, async () => {
  await go(ann, "?p=beginner#step-select", "#tdp-path:not([hidden]) #view p"); const { box, t } = await take(ann); assert.match(await box.textContent(), /Only you can read this note/);
  await write(box, "What do you think, @bo"); await box.locator('.mn-list [role=option]:has-text("@Bob")').waitFor(); await shot(ann, "mention-list"); await ann.keyboard.press("Enter");
  await ann.waitForFunction(() => /Bob can read this note/.test(document.querySelector("#tdp-take-box .mn-who").textContent)); await tag(box); await shot(ann, "mention-who"); await box.locator("[type=submit]").click(); await box.waitFor({ state: "detached" });
  await ann.waitForSelector(".nb-mark"); assert.equal(await ann.getAttribute(".nb-mark", "data-n"), "1 note"); assert.ok((await ann.evaluate(() => document.querySelector(".nb-on").textContent)).includes(t));
  // A second note on the same paragraph.
  await ann.click(".nb-mark"); await box.locator(".n-note").waitFor(); await box.locator("[data-more]").click(); await write(box, "Mine only"); await tag(box); await box.locator("[type=submit]").click(); await box.waitFor({ state: "detached" });
  await ann.waitForSelector('.nb-mark[data-n="2 notes"]'); assert.equal(await ann.locator(".nb-mark").count(), 1); await shot(ann, "marker"); await ann.click(".nb-mark"); await box.locator(".n-note").nth(1).waitFor(); await shot(ann, "marker-open"); await ann.keyboard.press("Escape");

  await bob.goto(base); await bob.waitForSelector(".tdp-bar"); await unread(bob, 1); const all = await bells(bob); assert.match(all[0], /Ann mentioned you in a note.*What do you think/); await shot(bob, "bell-mention"); await bob.click("#tdp-bells li:first-child a");
  await bob.waitForSelector("#tdp-drawer:not([hidden]) .n-other"); assert.match(await bob.textContent("#tdp-drawer .n-other"), /Ann.*What do you think, @Bob/s); assert.ok(!(await bob.textContent("#tdp-drawer")).includes("Mine only"));
  await bob.waitForSelector('.nb-mark[data-n="1 note"]'); assert.ok(await bob.evaluate(() => { const r = document.querySelector(".nb-on").getBoundingClientRect(); return r.top >= 0 && r.bottom <= innerHeight; })); assert.match(bob.url(), /p=beginner#step-select/); await shot(bob, "landed");
  // Eva isn't mentioned, and isn't in the roadmap.
  await go(eva, "", ".tdp-bar"); await eva.waitForTimeout(500); assert.ok(!(await bells(eva)).join().includes("mentioned"));
});
test("a Squad mention reaches its people; an @ in quoted or pasted text shares nothing", { skip: !real }, async () => {
  await go(ann, "?p=beginner#step-select", "#tdp-path:not([hidden]) #view p"); let { box } = await take(ann, 1);
  await write(box, "For all, @30"); await box.locator('[role=option]:has-text("@30DaysBeginnerPathSquad")').click(); assert.equal(await box.locator("[data-f=text]").inputValue().then(v => v.endsWith("@30DaysBeginnerPathSquad ")), true);
  await write(box, "@all"); await ann.waitForTimeout(500); assert.equal(await box.locator('[role=option]:has-text("@alldatastreakusers")').count(), 0, "only the owner mentions everyone"); await ann.keyboard.press("Escape"); await tag(box); await box.locator("[type=submit]").click(); await box.waitFor({ state: "detached" });
  await unread(bob, 1); await bob.click("#tdp-drawer .d-close"); assert.match((await bells(bob))[0], /Ann mentioned @30DaysBeginnerPathSquad/); await mova.goto(base); await mova.waitForSelector(".tdp-bar"); await mova.click("#tdp-bell"); await mova.waitForSelector("#tdp-bells li:has-text(\"Ann mentioned @30Days\")");
  ({ box } = await take(ann, 1)); await box.locator("[data-f=text]").evaluate(e => { e.value += "@Bob pasted"; e.dispatchEvent(new InputEvent("input", { bubbles: true, inputType: "insertFromPaste" })); }); assert.match(await box.locator(".mn-who").textContent(), /Only you/); await ann.evaluate(() => document.querySelector("#tdp-take-box [data-close]").click());
  // The Notes page: the owner tells everyone, and someone outside the roadmap opens a note by itself.
  await go(mova, "?p=notes", "#n-new [data-f=text]"); const n = mova.locator("#n-new"); await write(n, "Welcome @alld"); await n.locator('[role=option]:has-text("@alldatastreakusers")').click(); await tag(n); await n.locator("[type=submit]").click();
  await bells(eva); await eva.click('#tdp-bells li:has-text("Mova mentioned @alldatastreakusers") a'); await eva.waitForSelector("#sh-note .n-other"); assert.match(await eva.textContent("#sh-note"), /Welcome/);
  await mova.waitForSelector('.n-note:has-text("Shared with @alldatastreakusers")'); await mova.click(".n-note [data-nb=del]"); await mova.click(".n-note [data-nb=del]"); await mova.waitForSelector(".n-note", { state: "detached" }); await eva.reload(); await eva.waitForSelector("text=This note isn't here");
});
test("an anonymous reader is masked in Squads and as a writer, and can't be mentioned", { skip: !real }, async () => {
  await go(bob, "?p=settings&tab=profile", "#u-anon"); await bob.check("#u-anon"); await bob.waitForSelector("text=You're anonymous now"); await bob.waitForTimeout(600);
  await go(ann, "?p=squads", ".sq-list"); await ann.click('.sq-list a:has-text("@NightOwls")'); await ann.waitForSelector(".sq-people li"); const t = await ann.textContent(".sq-people"); assert.ok(!t.includes("Bob")); assert.match(t, /••••/);
  await go(ann, "?p=notes", "#n-new [data-f=text]"); await write(ann.locator("#n-new"), "@Bob"); await ann.waitForSelector("text=Nobody with that name");
  await go(bob, "?p=notes", "#n-new [data-f=text]"); const n = bob.locator("#n-new"); await write(n, "Hi @ann"); await n.locator('[role=option]:has-text("@Ann")').click(); await bob.waitForFunction(() => /You're anonymous/.test(document.querySelector("#n-new .mn-who").textContent)); await tag(n); await n.locator("[type=submit]").click();
  await ann.waitForFunction(() => +document.querySelector("#tdp-bell b").textContent >= 1); assert.match((await bells(ann))[0], /An anonymous reader mentioned you/);
});
test("the owner manages every Squad: names, descriptions, people", { skip: !real }, async () => {
  const save = async (name, about) => { await mova.fill("#sq-ename", name); if (about != null) await mova.fill("#sq-about", about); await mova.click("#sq-edit [type=submit]"); await mova.waitForFunction(() => /Saved|taken|Use only/.test(document.querySelector("#sq-msg").textContent + document.querySelector("#sq-emsg").textContent)); return mova.evaluate(() => document.querySelector("#sq-msg").textContent + document.querySelector("#sq-emsg").textContent); };
  const add = async n => { await mova.fill("#sq-who", n); await mova.click("#sq-add [type=submit]"); await mova.waitForFunction(() => /Added|already|Nobody/.test(document.querySelector("#sq-msg").textContent)); return mova.textContent("#sq-msg"); };
  const off = async n => { await mova.click(`#sq-in [data-who="${n}"]`); await mova.waitForFunction(() => /Removed/.test(document.querySelector("#sq-msg").textContent)); };
  const open = async name => { await go(mova, "?p=squads&manage=1", ".sq-manage"); await mova.click(`.sq-manage a.tb[aria-label="Manage @${name}"]`); await mova.waitForSelector("#sq-edit"); };
  await go(ann, "?p=squads&manage=1", "#sq-new"); assert.equal(await ann.locator("text=Manage Squads").count(), 0); await go(ann, "?p=squads&s=path-beginner", ".sq-people li"); assert.equal(await ann.locator("#sq-edit, [data-off]").count(), 0);
  await go(mova, "?p=squads", ".sq-list"); await mova.click('a:has-text("Manage Squads")'); await mova.waitForSelector("#sq-made"); const t = await mova.textContent("#sq"); for (const n of ["creator", "alldatastreakusers", "30DaysBeginnerPathSquad", "TerraformSquad", "NightOwls"]) assert.ok(t.includes("@" + n), n); await shot(mova, "manage", { fullPage: true });
  // A roadmap's Squad: a new name, and the note that mentioned the old one still leads to it. Removing stays; enrolled or not, the owner can add.
  await open("30DaysBeginnerPathSquad"); assert.match(await save("Ann"), /taken/); assert.match(await save("TerraformSquad"), /taken/); assert.match(await save("a b"), /Use only/); assert.match(await save("FirstSteps", "Everyone who starts from zero"), /Saved/); assert.equal(await mova.textContent("h1"), "@FirstSteps"); await shot(mova, "manage-one", { fullPage: true });
  await off("Ann"); assert.match(await mova.textContent("#sq-out"), /Ann/); await shot(mova, "manage-removed", { fullPage: true });
  await ann.evaluate(() => { for (const k of Object.keys(localStorage)) if (k.startsWith("tdp-link:")) localStorage.removeItem(k); }); await go(ann, "?p=squads", ".sq-list"); assert.ok(!(await ann.textContent("#sq")).includes("FirstSteps")); assert.ok(!(await bells(ann)).join().includes("FirstSteps")); await ann.waitForTimeout(500); await go(ann, "?p=squads&s=path-beginner", "h1:has-text(\"isn't here\")");
  await mova.reload(); await mova.waitForSelector("#sq-in li"); assert.ok(!(await mova.textContent("#sq-in")).includes("Ann"), "signing in again doesn't bring her back"); await mova.click("#sq-out [data-on]"); await mova.waitForSelector('#sq-in a:text-is("Ann")'); assert.equal(await mova.locator("#sq-out").count(), 0);
  await go(ann, "", ".tdp-bar"); await unread(ann, 1); assert.match((await bells(ann))[0], /You're in @FirstSteps/);
  assert.match(await add("Eva"), /Added Eva/); assert.match(await add("Eva"), /already/); await go(eva, "?p=squads", ".sq-list"); await eva.click('.sq-list a:has-text("@FirstSteps")'); await eva.waitForSelector('#sq-in a:text-is("Ann")');
  await go(ann, "?p=notes", ".n-note"); await ann.click('.n-note a.mn:has-text("@30DaysBeginnerPathSquad")'); await ann.waitForSelector('h1:text-is("@FirstSteps")');
  // Everyone: removed from the list and from what everyone is told.
  await open("alldatastreakusers"); await off("Eva"); assert.match(await mova.textContent("#sq-out"), /Eva/); await go(ann, "?p=squads&s=alldatastreakusers", "#sq-in li"); assert.ok(!(await ann.textContent("#sq-in")).includes("Eva")); await go(eva, "", ".tdp-bar"); await eva.waitForTimeout(400); assert.ok(!(await bells(eva)).join().includes("@alldatastreakusers"));
  assert.match(await add("Eva"), /Added Eva/); await go(eva, "", ".tdp-bar"); await unread(eva, 1); assert.match((await bells(eva)).join(), /You're in @alldatastreakusers/);
  // @creator with a helper, under another name.
  await go(eva, "", ".tdp-bar"); await unread(eva, 0); await open("creator"); assert.match(await save("TheTeam"), /Saved/); assert.match(await add("Eva"), /Added Eva/); await eva.reload(); await unread(eva, 1); assert.match((await bells(eva))[0], /Mova added you to @TheTeam/); await go(eva, "?p=squads", ".sq-list"); assert.equal(await eva.locator('.sq-list a:has-text("@TheTeam")').count(), 1);
  // A reader's Squad the owner isn't in.
  await open("NightOwls"); assert.match(await mova.textContent("#sq"), /You aren't in this Squad/); assert.equal(await mova.locator('#sq-in [data-who="Ann"]').count(), 0); assert.match(await save("EarlyBirds", "Up at five"), /Saved/); assert.match(await add("Eva"), /Added Eva/); await off("Eva");
  await go(ann, "?p=squads", ".sq-list"); await ann.click('.sq-list a:has-text("@EarlyBirds")'); await ann.waitForSelector("#sq-edit"); assert.match(await ann.textContent(".tdp-lead"), /Up at five/);
  await mova.click("[data-end]"); await mova.click("[data-end]"); await mova.waitForSelector("text=Nobody has made a Squad yet"); await go(ann, "?p=squads", ".sq-list"); assert.ok(!(await ann.textContent("#sq")).includes("EarlyBirds"));
});
test("the bell fits every theme, on a phone too", { skip: !real }, async () => {
  const src = readFileSync("src/look.js", "utf8"), themes = [...src.matchAll(/^ {2}\["(\w+)"/gm)].map(m => m[1]); assert.ok(themes.length > 10); const bad = [], ok = (v, t) => { if (!v) bad.push(t); };
  for (const theme of themes) for (const [width, height] of [[1280, 850], [360, 760]]) {
    await ann.setViewportSize({ width, height }); await ann.evaluate(theme => localStorage.setItem("tdp-look", JSON.stringify({ theme, mode: "auto" })), theme);
    await go(ann, "", "#tdp-bell"); await ann.waitForTimeout(150);
    const b = await ann.locator("#tdp-bell").boundingBox(); ok(b && b.x >= 0 && b.x + b.width <= width + 1 && b.y >= 0 && b.y + b.height <= height, `${theme} ${width}: ${JSON.stringify(b)}`);
    await bells(ann); const r = await ann.locator("#tdp-bells").boundingBox(); ok(r.x >= 0 && r.x + r.width <= width && r.y >= 0 && r.y + r.height <= height + 1, `${theme} ${width} panel ${JSON.stringify(r)}`); const wide = () => ann.evaluate(() => document.documentElement.scrollWidth - innerWidth), by = await wide();
    // The Desktop theme's own windows stick out on a phone. The bell mustn't add to that.
    if (by > 0) { await ann.evaluate(() => document.querySelector("#tdp-bell").remove()); ok(theme === "desktop" && await wide() === by, `${theme} ${width} is ${by} too wide`); }
    await shot(ann, `theme-${theme}-${width}`);
    // The owner's pages add no width of their own, and their fields and buttons stay on the page.
    await mova.setViewportSize({ width, height }); await mova.evaluate(theme => localStorage.setItem("tdp-look", JSON.stringify({ theme, mode: "auto" })), theme);
    for (const [to, sel] of [["?p=squads&manage=1", ".sq-manage"], ["?p=squads&s=path-beginner", "#sq-edit"]]) { await go(mova, to, sel); const out = await mova.evaluate(() => [...document.querySelectorAll("#sq a, #sq button, #sq input")].filter(e => { const r = e.getBoundingClientRect(); return r.width && (r.left < 0 || r.right > innerWidth + 1); }).length); ok(!out, `${theme} ${width} ${sel}: ${out} outside`); await shot(mova, `m-${theme}-${width}-${sel.slice(1)}`); }
  }
  assert.deepEqual(bad, []);
});
test("no page had an error", { skip: !real }, () => { for (const p of [ann, bob, eva, mova]) assert.deepEqual(p.errs, []); });
