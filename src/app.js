import { onAuthStateChanged, signOut, deleteUser } from "firebase/auth";
import { getDocsFromServer, collection, deleteDoc } from "firebase/firestore";
import { auth, db, configured, signIn, confirmIdentity, signInError, esc } from "./firebase.js";
import { PATHS } from "./paths.js";
import { loadPath, readIndex } from "./content.js";
import { moveOldNotes } from "./migrate.js";
import { mountPlace, openNotebook } from "./notebook.js";
import { placeHere, placeInfo } from "./places.js";
import { makeStore } from "./store.js";
import * as hooks from "./design.js";
import { openNotes } from "./notes.js";
import { loadProgress, PROGRESS_KEY } from "./progress.js";
import { find, loadSearch, openSearch } from "./search.js";
import { trailOf } from "./units.js";
import { BOOT, devBar, devSwitch, isOwner, onDev, wait, wireEnv } from "./env.js";
import { keep, keptFor, packDrafts } from "./keep.js";
import { watchVersion } from "./update.js";

const design = { ...hooks }; // some hooks are optional
const GH = '<svg viewBox="0 0 16 16" width="20" height="20" aria-hidden="true"><path fill="currentColor" d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27s1.36.09 2 .27c1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.01 8.01 0 0 0 16 8c0-4.42-3.58-8-8-8Z"/></svg>';

const site = document.querySelector("#site");
const params = new URLSearchParams(location.search), page = params.get("p");
const wanted = PATHS.find(p => p.id === page) || { notes: { name: "your notes" }, search: { name: "search" } }[page];
const LAST_KEY = "tdp-last:";
const keysOf = uid => PATHS.flatMap(p => p.keys.map(k => k + ":" + uid));
let shown, store, nb, view = null, working = false, leaving = false; // working: signing in or deleting an account, which a reload would cut short
const unsaved = () => !!(store?.unsaved() || nb?.unsaved());
const saving = () => !!(working || store?.unsaved() || nb?.saving());

// Before this page goes away for a new version, or for Dev or Live: saves finish, and unfinished work is kept for the next page.
async function settle() {
  for (let i = 0; i < 60 && saving(); i++) await wait(200);
  if (saving() || !keep({ uid: shown, drafts: nb ? packDrafts(nb.drafts) : [], view: view?.() })) return false;
  leaving = true; setTimeout(() => { leaving = false; }, 20000); // in case the page stays after all
  return true;
}
const leave = async url => { if (!(await settle())) { say("Your last change isn't saved yet. Check your connection and try again."); return false; } if (url === location.href) location.reload(); else location.href = url; return true; };

// What a design (src/designs/) gets to build its pages with.
const ui = {
  esc, page, paths: PATHS, params, user: null,
  signIn: note => `<button type="button" id="tdp-signin" class="tdp-gh"${configured ? "" : " disabled"}>${GH}Sign in with GitHub</button><p id="tdp-msg" class="tdp-msg" role="status"${note ? "" : " hidden"}>${esc(note || "")}</p>`,
  privacy: "You need a GitHub account to use the site. It receives your GitHub name, picture and email address to know who you are, and gets no access to your repositories. Progress and notes are kept under your account, and other readers can't see them.",
  get name() { return ui.user.displayName || ui.user.email || "Signed in"; },
  photo: () => ui.user.photoURL ? `<img src="${esc(ui.user.photoURL)}" alt="" width="28" height="28" referrerpolicy="no-referrer">` : "",
  // Every signed-in page needs these two somewhere.
  signOut: '<button type="button" id="tdp-out">Sign out</button>',
  devSwitch: () => onDev ? "" : devSwitch(ui.user),
  // The home page needs this one.
  account: '<details class="tdp-acct"><summary>Your data</summary><p>This removes your progress and notes in every path, your Notes page, and your account on this site. It can\'t be undone. Your GitHub account isn\'t affected.</p><button type="button" id="tdp-del">Delete my data</button></details>',
  // The path opened last, or the first one.
  get last() { try { return PATHS.find(p => p.id === localStorage.getItem(LAST_KEY + ui.user.uid)) || PATHS[0]; } catch { return PATHS[0]; } },
  progress: onKept => loadProgress(db, ui.user.uid, onKept),
  search: () => loadSearch(db, ui.user.uid), find,
};
const bar = (user, here) => { ui.user = user; return devBar(user) + `<div class="tdp-bar">${design.header(ui, here)}</div><p id="tdp-msg" class="tdp-msg" role="status" hidden></p>`; };
const say = t => { const m = document.querySelector("#tdp-msg"); if (m) { m.textContent = t; m.hidden = !t; } };

function clearLocal(uid) { try { [PROGRESS_KEY, LAST_KEY].forEach(k => localStorage.removeItem(k + uid)); keysOf(uid).forEach(k => localStorage.removeItem(k)); } catch { /* storage may be blocked */ } }

function wireBar(user) {
  wireEnv(user, leave);
  design.onPage?.(ui);
  let forced = false;
  document.querySelector("#tdp-out").addEventListener("click", async e => {
    const b = e.currentTarget; b.disabled = true;
    for (let i = 0; i < 25 && saving() && !forced; i++) await wait(200);
    if (unsaved() && !forced) {
      forced = true; b.disabled = false;
      return say("You have changes or an unfinished note that isn't saved yet. Save it, or choose Sign out again to leave without it.");
    }
    store = nb = null;
    clearLocal(user.uid);
    await signOut(auth);
    location.href = BOOT.root;
  });
}

function landing(note) {
  document.title = "The Data Path";
  site.innerHTML = design.landing(ui, note);
  document.querySelector("#tdp-signin").addEventListener("click", async e => {
    const b = e.currentTarget; b.disabled = working = true; say("");
    try { await signIn(); } catch (err) { say(signInError(err)); b.disabled = false; }
    working = false;
  });
}

// Dev, for anyone but the owner: a short notice, then the same page on Live. Nothing of Dev is drawn first.
function turnAway(user) {
  const live = BOOT.root + location.search + location.hash, go = () => location.replace(live);
  document.title = "Taking you to The Data Path";
  document.documentElement.classList.remove("tdp-ondev");
  site.innerHTML = `<main class="tdp-away"><svg viewBox="0 0 24 24" width="56" height="56" aria-hidden="true"><path fill="currentColor" d="M12 1.5a5.25 5.25 0 0 0-5.25 5.25V9.5H6A2.5 2.5 0 0 0 3.5 12v8A2.5 2.5 0 0 0 6 22.5h12a2.5 2.5 0 0 0 2.5-2.5v-8A2.5 2.5 0 0 0 18 9.5h-.75V6.75A5.25 5.25 0 0 0 12 1.5Zm2.75 8h-5.5V6.75a2.75 2.75 0 0 1 5.5 0V9.5ZM12 13.25a1.75 1.75 0 0 1 1 3.19v1.81a1 1 0 0 1-2 0v-1.81a1.75 1.75 0 0 1 1-3.19Z"/></svg>
<div role="alert"><h1>You don't have access to this page</h1><p>We're taking you to The Data Path.${user ? "" : " If this page is yours, sign in there first."}</p></div><div class="tdp-away-bar" aria-hidden="true"><i></i></div><a href="${esc(live)}">Go there now</a></main>`;
  site.querySelector("a").addEventListener("click", e => { e.preventDefault(); go(); });
  setTimeout(go, 4500);
}

function home(user) {
  document.title = "The Data Path";
  site.innerHTML = bar(user) + design.home(ui);
  wireBar(user);
  design.onHome?.(ui);
  let sure = false;
  document.querySelector("#tdp-del").addEventListener("click", async e => {
    const b = e.currentTarget;
    if (!sure) { sure = true; b.textContent = "Click again to delete everything"; return; }
    b.disabled = working = true;
    try {
      // Firebase only deletes an account right after a sign-in, so confirm it first: then nothing is half deleted.
      await confirmIdentity(user);
      for (const c of [...PATHS.map(p => p.id), "notes", "keywords"]) for (const d of (await getDocsFromServer(collection(db, "users", user.uid, c))).docs) await deleteDoc(d.ref);
      clearLocal(user.uid);
      await deleteUser(user);
    } catch (err) { b.disabled = false; sure = false; b.textContent = "Delete my data"; say(String(err && err.code).startsWith("auth/") ? signInError(err) : "Your data wasn't fully deleted. Check your connection and try again."); }
    working = false;
  });
}

// Puts a path's page into this one. Its scripts are re-created because scripts set through innerHTML don't run.
function mount(html, root) {
  const page = new DOMParser().parseFromString(html, "text/html");
  const scripts = [];
  for (const s of page.querySelectorAll("script")) { if (s.type !== "application/json") scripts.push(s.textContent); s.remove(); }
  for (const n of page.head.querySelectorAll("style")) document.head.append(document.importNode(n, true));
  root.append(...[...page.body.childNodes].map(n => document.importNode(n, true)));
  for (const code of scripts) { const s = document.createElement("script"); s.textContent = code; document.body.append(s); }
}

// Notes beside the page: a button that stays in reach, and a panel for the place the reader is at.
let drawer;
function makeDrawer(path) {
  const el = document.createElement("aside"), pill = document.createElement("button");
  el.id = "tdp-drawer"; el.hidden = true; el.setAttribute("aria-label", "Notes for this place");
  el.innerHTML = `<div class="d-top"><div><b>Notes</b><div class="d-where"></div></div><button type="button" class="d-close">Close</button></div><div class="d-body"></div><a class="d-all" href="?p=notes">See all notes</a>`;
  pill.id = "tdp-pill"; pill.type = "button"; pill.hidden = true; pill.setAttribute("aria-controls", "tdp-drawer");
  document.body.append(el, pill);
  let at = null;
  const count = () => { const c = nb.at(path.id, placeHere(path.id)).length; pill.textContent = c ? `Notes (${c})` : "Add a note"; };
  const show = () => { count(); if (el.hidden) return; const place = placeHere(path.id); if (place === at) return; at = place;
    el.querySelector(".d-where").textContent = placeInfo(path.id, place).title;
    const box = document.createElement("div"); el.querySelector(".d-body").replaceChildren(box); mountPlace(nb, box, path.id, place); };
  const set = on => { el.hidden = !on; pill.hidden = on; document.documentElement.classList.toggle("tdp-side", on); at = null; if (on) show(); else el.querySelector(".d-body").replaceChildren(); };
  pill.addEventListener("click", () => { set(true); el.querySelector("textarea,[data-nb=new]")?.focus(); });
  el.querySelector(".d-close").addEventListener("click", () => { set(false); pill.focus(); });
  addEventListener("hashchange", show);
  return { open: () => set(true), isOpen: () => !el.hidden, start: () => { pill.hidden = false; show(); }, count };
}

// Takes a search result to its exact place: one session or question (open), or the line that holds a piece of text (find).
function showResult(root) {
  const open = params.get("open"), text = params.get("find"), notes = params.get("notes");
  if (!open && !text && !notes) return;
  // Used once: moving around the path afterwards shouldn't bring the result back.
  history.replaceState(null, "", location.pathname + "?p=" + page + location.hash);
  if (open) return window.TDP.open?.(open);
  if (notes) return drawer.open();
  setTimeout(() => {
    const view = root.querySelector("#view") || root, hit = [...view.querySelectorAll("*")].filter(e => !e.closest("option,script,style") && e.textContent.trim().startsWith(text)).pop();
    if (!hit) return;
    for (let d = hit.closest("details"); d; d = d.parentElement.closest("details")) d.open = true;
    hit.classList.add("tdp-found"); hit.scrollIntoView({ block: "center", behavior: "instant" });
  }, 60);
}

let pathMark, dialogPlace;
const digest = async t => btoa(String.fromCharCode(...new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(t)))));
// Puts the reader back where they were: the same test question, answer, timer and open notes.
function restore(user, path) {
  view = () => ({ path: path.id, hash: location.hash, of: pathMark, state: window.TDP.hold?.(), drawer: drawer.isOpen(), dialog: document.querySelector("#dlg:not([hidden]) #nbx") && dialogPlace, y: scrollY });
  const was = keptFor(user.uid)?.view;
  if (!was || was.path !== path.id || was.hash !== location.hash) return;
  // A question list from another edition of the path might not fit this one.
  if (was.state && was.of === pathMark) window.TDP.resume?.(was.state);
  if (was.dialog) window.TDP.open?.(was.dialog);
  if (was.drawer) drawer.open();
  scrollTo({ top: was.y, behavior: "instant" });
}

async function openPath(user, path) {
  document.title = path.name + " · The Data Path";
  site.innerHTML = bar(user, path.name) + '<p class="tdp-wait" id="tdp-wait" role="status">Loading your progress…</p>';
  wireBar(user);
  const waiting = document.querySelector("#tdp-wait");
  const failed = t => { waiting.innerHTML = `${esc(t)} <button type="button">Try again</button>`; waiting.querySelector("button").addEventListener("click", () => location.reload()); };
  let html;
  // The old notes move first: the page is built for the new ones.
  try { [html] = await Promise.all([loadPath(db, path.id), moveOldNotes(db, user.uid)]); }
  catch { return failed("Couldn't load this path. Check your connection."); }
  if (!html) return failed("This path hasn't been published yet.");

  pathMark = await digest(html);
  const root = document.createElement("div");
  root.id = "tdp-path"; root.hidden = true;
  site.after(root);
  const slow = setTimeout(() => failed("Your progress is taking a long time to load. Check your connection."), 15000);
  store = makeStore(db, user.uid, path.id, {
    onReady: () => { clearTimeout(slow); waiting.remove(); root.hidden = false; dispatchEvent(new HashChangeEvent("hashchange")); drawer.start(); design.onPath?.(ui, path, root, trail); showResult(root); restore(user, path); },
    onError: () => { clearTimeout(slow); failed("Couldn't load your progress."); },
  });
  window.claude = store.claude;
  const index = readIndex(path.id, html);
  try { localStorage.setItem(LAST_KEY + user.uid, path.id); } catch { /* storage may be blocked */ }
  // Where the reader is, from the copy of their progress that the path keeps in this browser.
  const trail = () => { let mine; try { mine = JSON.parse(localStorage.getItem(path.keys[0] + ":" + user.uid)); } catch { /* storage may be blocked */ } return index && trailOf(path, index, mine || {}, location.hash); };
  nb = openNotebook(db, user.uid);
  const label = place => { const c = nb.at(path.id, place).length; return c ? `Notes (${c})` : "Add notes"; };
  window.TDP = { key: ":" + user.uid, edited: store.edited,
    notes: (el, place) => { dialogPlace = place; mountPlace(nb, el, path.id, place); },
    noteLabel: place => `<span data-nbc="${esc(place)}">${label(place)}</span>` };
  drawer = makeDrawer(path);
  nb.watch(() => { for (const e of document.querySelectorAll("[data-nbc]")) { const t = label(e.dataset.nbc); if (e.textContent !== t) e.textContent = t; } drawer.count(); });
  mount(html, root);
}

function notesPage(user) {
  document.title = "Notes · The Data Path";
  site.innerHTML = bar(user) + '<div id="tdp-notes"></div>';
  wireBar(user);
  moveOldNotes(db, user.uid).catch(() => {}); // tried again on the next visit
  nb = openNotebook(db, user.uid);
  openNotes(db, nb, document.querySelector("#tdp-notes"), params);
}

function searchPage(user) {
  document.title = "Search · The Data Path";
  site.innerHTML = bar(user) + '<div id="tdp-search"></div>';
  wireBar(user);
  moveOldNotes(db, user.uid).catch(() => {}).then(() => openSearch(db, user.uid, document.querySelector("#tdp-search")));
}

addEventListener("beforeunload", e => { if (unsaved() && !leaving) e.preventDefault(); });

watchVersion({ db, settle });

if (!configured) landing("Sign-in isn't set up yet.");
else onAuthStateChanged(auth, user => {
  const uid = user ? user.uid : null;
  if (shown !== undefined) { if (shown !== uid) { store = nb = null; if (onDev && !uid) location.replace(BOOT.root); else location.reload(); } return; }
  shown = uid;
  if (onDev && !(user && isOwner(user))) turnAway(user);
  else if (!user) landing(wanted ? "Sign in to open " + (PATHS.includes(wanted) ? "the " : "") + wanted.name + "." : "");
  else if (page === "notes") notesPage(user);
  else if (page === "search") searchPage(user);
  else if (wanted) openPath(user, wanted);
  else home(user);
});
