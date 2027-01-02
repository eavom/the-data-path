// A roadmap: its page out of the encrypted file, the reader's progress, and the site's notes, streak and Bytes around it.
import { askAccess } from "../access.js";
import { bell } from "../bell.js";
import { size } from "../bytes.js";
import { loadPath, readIndex } from "../content.js";
import { dressPath } from "../dress-path.js";
import { db, esc } from "../firebase.js";
import { btn, icon, relabel } from "../icons.js";
import { keptFor } from "../keep.js";
import { moveOldNotes } from "../migrate.js";
import { mountPlace, openNotebook } from "../notebook.js";
import { placeHere, placeInfo } from "../places.js";
import { keepOne, keptDays, loadProgress } from "../progress.js";
import { rankOnPath } from "../rank-list.js";
import { draw, now, page, params, say, setLast, share, showBytes, title, ui } from "../shell.js";
import { makeStore } from "../store.js";
import { streakOf } from "../streak.js";
import { otherNote } from "../others.js";
import { atPlace, markSpots } from "../spots.js";
import { given, link, ofPath } from "../squads.js";
import { notesOn, takeNotes } from "../take-note.js";
import { toast } from "../toast.js";
import { trailOf } from "../units.js";

export async function pathPage(path) {
  title(path.name);
  if (!ui.paths.includes(path)) return ask(path);
  if (!ui.my.data.enrolled[path.id]) {
    draw('<p class="tdp-wait" id="tdp-wait" role="status">Loading…</p>', path.name);
    // Someone who already has progress here enrolled by starting; another browser may know about it too.
    const [[far]] = await Promise.all([loadProgress(db, ui.user.uid, [path]).catch(() => [null]), ui.my.ready]);
    if (!ui.my.data.enrolled[path.id]) { if (far?.started) ui.my.enroll(path.id); else return enroll(path, far); }
  }
  open(path);
}

// Not theirs to see: a way to ask.
function ask(path) {
  draw(`<main class="tdp-main"><h1>This roadmap is private</h1><p class="tdp-lead">Only people the owner has let in can open it. You can ask, and the owner sees your name and email address.</p>${btn("lock", "Ask for access", 'class="tb main" id="ask"')}</main>`);
  document.querySelector("#ask").addEventListener("click", async e => {
    const b = e.currentTarget; b.disabled = true;
    try { await askAccess(db, ui.user, path.id); relabel(b, "Asked. Look again later", "check"); } catch { b.disabled = false; say("Couldn't ask. Check your connection and try again."); }
  });
}

// Before the first step: what the roadmap holds, and the button that starts it.
function enroll(path, far) {
  const stages = far ? [...new Set(far.units.map(u => u.topic))].filter(Boolean) : [];
  draw(`<main class="tdp-main e-main"><section class="rm" style="--c:${path.color}"><div class="rm-head"><h1>${esc(path.name)}</h1><p>${esc(path.len)}</p></div>
<div class="rm-body"><p class="tdp-lead">${esc(path.about)}</p>${stages.length ? `<h2>What you'll go through</h2><ol class="e-stages">${stages.map(s => `<li>${esc(s)}</li>`).join("")}</ol>` : ""}<p>Your progress, streak and Bytes for this roadmap start when you enroll.</p>${btn("play", "Enroll", 'class="tb main" id="enroll"')}</div></section></main>`, path.name);
  document.querySelector("#enroll").addEventListener("click", () => { ui.my.enroll(path.id).then(() => link(db, ui)).catch(() => {}); open(path); if (given(ui).some(s => s.path === path.id)) toast(`You're in @${ofPath(path).name} now.`); });
}

async function open(path) {
  title(path.name);
  draw('<p class="tdp-wait" id="tdp-wait" role="status">Loading your progress…</p>', path.name);
  const waiting = document.querySelector("#tdp-wait");
  const failed = t => { waiting.innerHTML = `${esc(t)}<br>${btn("redo", "Try again")}`; waiting.querySelector("button").addEventListener("click", () => location.reload()); };
  let html;
  // The old notes move first: the page is built for the new ones.
  try { [html] = await Promise.all([loadPath(db, path.id), moveOldNotes(db, ui.user.uid)]); }
  catch (e) { return e.code === "private" ? ask(path) : failed("Couldn't load this roadmap. Check your connection."); }
  if (!html) return failed("This roadmap hasn't been published yet.");

  const mark = await digest(html), uid = ui.user.uid, root = document.createElement("div");
  root.id = "tdp-path"; root.hidden = true; site().after(root);
  const slow = setTimeout(() => failed("Your progress is taking a long time to load. Check your connection."), 15000);
  const index = readIndex(path.id, html); setLast(path.id);
  // Where the reader is, from the copy of their progress that the roadmap keeps in this browser.
  const trail = () => { let mine; try { mine = JSON.parse(localStorage.getItem(path.keys[0] + ":" + uid)); } catch { /* storage may be blocked */ } return index && trailOf(path, index, mine || {}, location.hash); };
  let far = null, redress = () => {}, rerank = () => {};
  // Something was saved: finishing a part counts for today's streak and earns Bytes.
  const saved = () => setTimeout(() => {
    const t = trail(); if (!t) return;
    if (far && t.done > far.done) { ui.my.studied(); redress(); earned(t.bytes - far.bytes); }
    far = t; keepOne(uid, t); showBytes(); clearTimeout(told); told = setTimeout(() => share().then(rerank), 4000);
  }, 60);
  now.store = makeStore(db, uid, path.id, {
    onSave: saved,
    onReady: () => { clearTimeout(slow); waiting.remove(); root.hidden = false; dispatchEvent(new HashChangeEvent("hashchange")); far = trail(); if (far) { keepOne(uid, far); showBytes(); } drawer.start(); now.look.onPath?.(ui, path, root, trail); redress = dressPath(root, () => streakOf([...Object.keys(ui.my.data.days), ...keptDays(uid)]).now); takeNotes(now.nb, root, path.id); spots = markSpots(now.nb, root, path.id, () => bell().here(path.id, placeHere(path.id)), (notes, text, sum) => notesOn(now.nb, path.id, notes, text, sum)); bell().watch(() => { spots.soon(); drawer.others(); }); rerank = rankOnPath(root); showResult(root); restore(path, mark); },
    onError: () => { clearTimeout(slow); failed("Couldn't load your progress."); },
  });
  window.claude = now.store.claude;
  const nb = now.nb = openNotebook(db, uid);
  const label = place => { const c = nb.at(path.id, place).length; return c ? `Notes (${c})` : "Add notes"; };
  window.TDP = { key: ":" + uid, edited: now.store.edited,
    notes: (el, place) => { dialogPlace = place; mountPlace(nb, el, path.id, place); },
    noteLabel: place => `<span data-nbc="${esc(place)}">${label(place)}</span>` };
  drawer = makeDrawer(path, nb);
  nb.watch(() => { for (const e of document.querySelectorAll("[data-nbc]")) { const t = label(e.dataset.nbc); if (e.textContent !== t) e.textContent = t; } drawer.count(); });
  mount(html, root);
}
const site = () => document.querySelector("#site");

let gone, told, spots;
function earned(bytes) {
  if (bytes <= 0) return;
  const s = streakOf([...Object.keys(ui.my.data.days), ...keptDays(ui.user.uid)]);
  document.querySelector("#earned")?.remove(); clearTimeout(gone);
  const e = document.createElement("div"); e.id = "earned"; e.setAttribute("role", "status");
  e.innerHTML = `${icon("bytes")}<b>+${size(bytes)}</b>${s.now > 1 ? `${icon("flame")}<span>${s.now} days in a row</span>` : ""}`;
  document.body.append(e); gone = setTimeout(() => e.remove(), 3200);
}

// Takes a search result to its exact place: one session or question (open), or the line that holds a piece of text (find).
function showResult(root) {
  const open = params.get("open"), text = params.get("find"), notes = params.get("notes"), shared = params.get("shared");
  if (!open && !text && !notes && !shared) return;
  // Used once: moving around the roadmap afterwards shouldn't bring the result back.
  history.replaceState(null, "", location.pathname + "?p=" + page + location.hash);
  if (shared) return showShared(shared, open);
  if (open) return window.TDP.open?.(open);
  if (notes) return drawer.open();
  setTimeout(() => {
    const view = root.querySelector("#view") || root, hit = [...view.querySelectorAll("*")].filter(e => !e.closest("option,script,style") && e.textContent.trim().startsWith(text)).pop();
    if (!hit) return;
    for (let d = hit.closest("details"); d; d = d.parentElement.closest("details")) d.open = true;
    hit.classList.add("tdp-found"); hit.scrollIntoView({ block: "center", behavior: "instant" });
  }, 60);
}

// From a notification: the note beside its place, and its paragraph in view. A session's own box covers the page, so there the note opens over it.
async function showShared(id, open) {
  const n = await bell().note(id); if (!n) return toast("This note was deleted, or it isn't shared with you any more.");
  bell().extra = [id]; if (open) window.TDP.open?.(open);
  if (open || !atPlace(n.note, page, placeHere(page))) notesOn(now.nb, page, [n]); else drawer.open(id);
  spots.soon(); setTimeout(() => { const el = spots.find(n); if (!el) return; for (let d = el.closest("details"); d; d = d.parentElement.closest("details")) d.open = true; el.scrollIntoView({ block: "center", behavior: "instant" }); el.classList.add("nb-look"); setTimeout(() => el.classList.remove("nb-look"), 4000); }, 120);
}

let dialogPlace;
const digest = async t => btoa(String.fromCharCode(...new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(t)))));
// Puts the reader back where they were: the same test question, answer, timer and open notes.
function restore(path, mark) {
  now.view = () => ({ path: path.id, hash: location.hash, of: mark, state: window.TDP.hold?.(), drawer: drawer.isOpen(), dialog: document.querySelector("#dlg:not([hidden]) #nbx") && dialogPlace, y: scrollY });
  const was = keptFor(ui.user.uid)?.view;
  if (!was || was.path !== path.id || was.hash !== location.hash) return;
  // A question list from another edition of the roadmap might not fit this one.
  if (was.state && was.of === mark) window.TDP.resume?.(was.state);
  if (was.dialog) window.TDP.open?.(was.dialog);
  if (was.drawer) drawer.open();
  scrollTo({ top: was.y, behavior: "instant" });
}

// Puts a roadmap's page into this one. Its scripts are re-created because scripts set through innerHTML don't run.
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
function makeDrawer(path, nb) {
  const el = document.createElement("aside"), pill = document.createElement("button");
  el.id = "tdp-drawer"; el.hidden = true; el.setAttribute("aria-label", "Notes for this place");
  el.innerHTML = `<div class="d-top"><div><b>Notes</b><div class="d-where"></div></div>${btn("close", "Close", 'class="tb d-close"')}</div><div class="d-others tdp-nb"></div><div class="d-body"></div>${btn("notes", "See all notes", 'class="tb d-all"', "?p=notes")}`;
  pill.id = "tdp-pill"; pill.type = "button"; pill.hidden = true; pill.setAttribute("aria-controls", "tdp-drawer"); pill.innerHTML = icon("notes") + "<span></span>";
  document.body.append(el, pill);
  let at = null, mark = "", drawn = 0;
  // What others shared with the reader at this place. mark: the one a notification led to.
  const others = async () => { const box = el.querySelector(".d-others"); if (el.hidden) return; const turn = ++drawn, all = await Promise.all((bell()?.here(path.id, placeHere(path.id)) || []).map(n => otherNote(n, n.id === mark))); if (turn === drawn) box.replaceChildren(...all); };
  const count = () => { const c = nb.at(path.id, placeHere(path.id)).length; pill.lastChild.textContent = c ? `Notes (${c})` : "Add a note"; };
  const show = () => { count(); if (el.hidden) return; const place = placeHere(path.id); if (place === at) return; at = place; others();
    el.querySelector(".d-where").textContent = placeInfo(path.id, place).title;
    const box = document.createElement("div"); el.querySelector(".d-body").replaceChildren(box); mountPlace(nb, box, path.id, place); };
  const set = on => { el.hidden = !on; pill.hidden = on; document.documentElement.classList.toggle("tdp-side", on); at = null; if (on) show(); else el.querySelector(".d-body").replaceChildren(); };
  pill.addEventListener("click", () => { set(true); el.querySelector("textarea,[data-nb=new]")?.focus(); });
  el.querySelector(".d-close").addEventListener("click", () => { set(false); pill.focus(); });
  addEventListener("hashchange", show);
  return { open: id => { mark = id || ""; set(true); if (id) el.scrollTop = 0; }, others, isOpen: () => !el.hidden, start: () => { pill.hidden = false; show(); }, count };
}
