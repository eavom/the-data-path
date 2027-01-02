// What every page shares: the reader, the bar at the top, messages, and leaving a page without losing work.
import { signOut } from "firebase/auth";
import { AVATAR, avatar, randomAvatar } from "./avatar.js";
import { mayRead, SEEN_KEY, shownAtOnce } from "./access.js";
import { bellButton, wireBell } from "./bell.js";
import { size, streakBytes } from "./bytes.js";
import { btn, icon } from "./icons.js";
import { forgetIndexes } from "./content.js";
import { BOOT, devSwitch, isOwner, onDev, wait, wireEnv } from "./env.js";
import { auth, configured, db, esc } from "./firebase.js";
import { keep, packDrafts } from "./keep.js";
import { choose, chosen, showMode } from "./look.js";
import { MY_KEY, openMy } from "./my.js";
import { nav, settingsNav, wireNav } from "./nav.js";
import { PATHS } from "./paths.js";
import { kept, loadProgress, PROGRESS_KEY } from "./progress.js";
import { claim, freeName, inTurn, randomName, RANK_KEY, send } from "./ranking.js";
import { find, loadSearch } from "./search.js";
import { LINK_KEY, link } from "./squads.js";
import { streakOf } from "./streak.js";

export const SITE = "DataStreak";
export const site = document.querySelector("#site"), params = new URLSearchParams(location.search), page = params.get("p");
const GH = '<svg viewBox="0 0 16 16" width="20" height="20" aria-hidden="true"><path fill="currentColor" d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27s1.36.09 2 .27c1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.01 8.01 0 0 0 16 8c0-4.42-3.58-8-8-8Z"/></svg>';
const LAST_KEY = "tdp-last:";

// This page's state. dirty(): a form on it has changes nobody saved. working: signing in or deleting an account, which a reload would cut short.
export const now = { user: null, store: null, nb: null, view: null, dirty: null, working: false, leaving: false, look: {} };
export const unsaved = () => !!(now.store?.unsaved() || now.nb?.unsaved() || now.dirty?.());
const saving = () => !!(now.working || now.store?.unsaved() || now.nb?.saving());

// Before this page goes away for a new version, or for Dev or Live: saves finish, and unfinished work is kept for the next page.
export async function settle() {
  for (let i = 0; i < 60 && saving(); i++) await wait(200);
  if (saving() || !keep({ uid: now.user?.uid ?? null, drafts: now.nb ? packDrafts(now.nb.drafts) : [], view: now.view?.() })) return false;
  now.leaving = true; setTimeout(() => { now.leaving = false; }, 20000); // in case the page stays after all
  return true;
}
export const leave = async url => { if (!(await settle())) { say("Your last change isn't saved yet. Check your connection and try again."); return false; } if (url === location.href) location.reload(); else location.href = url; return true; };

export const say = t => { const m = document.querySelector("#tdp-msg"); if (m) { m.textContent = t; m.hidden = !t; } };
export const title = t => { document.title = t ? `${t} · ${SITE}` : SITE; };

// What a theme (src/themes/) gets to build its pages with.
export const ui = {
  esc, icon, page, params, user: null, my: null, owner: false, paths: PATHS, access: null, site: SITE,
  signIn: note => `<button type="button" id="tdp-signin" class="tdp-gh"${configured ? "" : " disabled"}>${GH}<span>Sign in with GitHub</span></button><p id="tdp-msg" class="tdp-msg" role="status"${note ? "" : " hidden"}>${esc(note || "")}</p>`,
  privacy: "You need a GitHub account to use the site. It receives your GitHub name, picture and email address to know who you are, and gets no access to your repositories. Your name, gender, mobile number, progress and notes are kept under your account, and other readers can't see them. Only a note in which you mention someone can be read by the people you mention. The ranking and Squads show your username and avatar, and the ranking your Bytes. You choose those two, and can go anonymous.",
  get name() { return ui.my?.data.public.name || ui.user.displayName || ui.user.email || "Signed in"; },
  // What to call the reader on their own pages.
  get first() { return ui.my?.data.profile.first || ui.name; },
  photo: () => avatar(ui.my?.data.public.avatar, 32),
  bell: bellButton,
  // Every signed-in page needs these three somewhere.
  nav: own => nav(ui, own), signOut: btn("out", "Sign out", 'id="tdp-out" class="tb"'), devSwitch: () => onDev ? "" : devSwitch(ui.user),
  // The inside of the menu that opens from the avatar.
  account: () => `<p class="x-who"><b class="x-name">${esc(ui.name)}</b><small>${esc([ui.my.data.profile.first, ui.my.data.profile.last].filter(Boolean).join(" "))}</small></p>${settingsNav(ui)}${ui.devSwitch()}${ui.signOut}`,
  // After a change of username, name or avatar.
  showMe() { for (const e of document.querySelectorAll("summary .av")) e.outerHTML = ui.photo(); for (const e of document.querySelectorAll(".x-name")) e.textContent = ui.name; for (const e of document.querySelectorAll(".x-who small")) e.textContent = [ui.my.data.profile.first, ui.my.data.profile.last].filter(Boolean).join(" "); },
  // The roadmap opened last, or the first one.
  get last() { try { return ui.paths.find(p => p.id === localStorage.getItem(LAST_KEY + ui.user.uid)) || ui.paths[0]; } catch { return ui.paths[0]; } },
  // The streak in one line, with the way to the Learning Board. It fills in once the progress is known.
  get status() { return `<p class="x-status">${status(null)}</p>`; },
  progress: onKept => { const got = all => { for (const e of document.querySelectorAll(".x-status")) e.innerHTML = status(all); showBytes(all); return all; }; return loadProgress(db, ui.user.uid, ui.paths, onKept && (all => onKept(got(all)))).then(got).then(all => { share(); return all; }); },
  search: () => loadSearch(db, ui.user.uid, ui.paths), find,
};
const streak = all => streakOf([...Object.keys(ui.my.data.days), ...(all || []).flatMap(x => x?.days || [])]);
function status(all) {
  const s = streak(all);
  return `<a href="?p=board">${icon("flame")}<span>${s.now ? `${s.now} ${s.now === 1 ? "day" : "days"} in a row` : "Start a streak today"}</span></a>`;
}
// Everything earned, in every roadmap together, on the button in the bar.
export const bytesIn = all => all.reduce((n, x) => n + (x?.bytes || 0), 0) + streakBytes(streak(all).runs);
export function showBytes(all = Object.values(kept(ui.user.uid))) {
  const e = document.querySelector(".x-bytes"), t = size(bytesIn(all)), b = e?.querySelector("b"); if (!b || b.textContent === t) return;
  b.textContent = t; e.classList.remove("up"); void e.offsetWidth; e.classList.add("up");
}
// Tells the ranking how many Bytes the reader has, from the summaries kept in this browser.
export const share = () => inTurn(async () => {
  await ui.my.ready;
  const uid = ui.user.uid, far = kept(uid), all = ui.paths.map(p => far[p.id]); let p = ui.my.data.public; if (!all.every(Boolean) || !p.name) return;
  // The random username, or one picked while the database couldn't reserve it yet.
  for (let i = 0; i < 3 && !p.keys?.length; i++) {
    const got = await claim(db, uid, p).catch(() => ({ is: "later" })); if (got.is === "later") return;
    await ui.my.set("public", got.is === "ok" ? { keys: got.keys } : { name: await freeName(db) }); p = ui.my.data.public;
  }
  if (await send(db, uid, p, bytesIn(all)) !== false) return link(db, ui);
  // The key isn't theirs any more: they changed it in another browser, or put an old backup back.
  if (await ui.my.again("public")) await send(db, uid, ui.my.data.public, bytesIn(all)); else ui.my.set("public", { keys: [] });
});
export const setLast = id => { try { localStorage.setItem(LAST_KEY + ui.user.uid, id); } catch { /* storage may be blocked */ } };

// The theme this reader chose in another browser.
function wear({ theme, mode }) {
  const was = chosen(); if (!theme || (was.theme === theme && was.mode === mode)) return;
  choose({ theme, mode }); showMode();
  if (chosen().theme === theme && was.theme !== theme && !unsaved()) location.reload();
}

// Finds out who's reading and which roadmaps they may see. Pages don't wait for the answer when there's an earlier one.
export async function meet(user) {
  Object.assign(ui, { user, owner: isOwner(user), my: openMy(db, user.uid) }); now.user = user;
  // Everyone starts with a random username and avatar. The first ones a browser makes up give way to any that were chosen.
  const start = () => { const p = ui.my.data.public; if (!p.name || !AVATAR.test(p.avatar)) ui.my.set("public", { name: p.name || randomName(), avatar: AVATAR.test(p.avatar) ? p.avatar : randomAvatar(ui.my.data.profile.gender), at: p.at || 1 }); };
  if (shownAtOnce(user.uid)) start(); else await Promise.race([ui.my.ready, wait(4000)]).then(start);
  ui.my.ready.then(() => { start(); wear(ui.my.data.look); });
  const known = shownAtOnce(user.uid);
  ui.access = mayRead(db, user.uid, ui.owner);
  if (known) { ui.paths = known; ui.access.then(a => { if (a.paths.length !== known.length && !unsaved()) location.reload(); }).catch(() => {}); }
  else ui.paths = (await ui.access.catch(() => ({ paths: PATHS }))).paths;
}

export function clearLocal(uid) {
  try { [PROGRESS_KEY, LAST_KEY, MY_KEY, SEEN_KEY, RANK_KEY, LINK_KEY, "tdp-next:"].forEach(k => localStorage.removeItem(k + uid)); PATHS.flatMap(p => p.keys).forEach(k => localStorage.removeItem(`${k}:${uid}`)); } catch { /* storage may be blocked */ }
  forgetIndexes();
}

let asked = false;
// Draws a signed-in page: the theme's bar, then body. The home page is a theme's own, so nothing is put around it.
export function draw(body, here, own = false) {
  site.innerHTML = `<div class="tdp-bar">${now.look.header(ui, here)}</div><p id="tdp-msg" class="tdp-msg" role="status" hidden></p>${own ? body : `<div class="page">${body}</div>`}`;
  wireEnv(ui.user, leave); wireNav(); wireBell(); showBytes();
  // A browser that hasn't seen this reader's progress yet looks it up once.
  if (!asked && !ui.paths.every(p => kept(ui.user.uid)[p.id])) { asked = true; ui.progress().catch(() => {}); }
  now.look.onPage?.(ui);
  wireOut();
}
export function wireOut() {
  let forced = false;
  document.querySelector("#tdp-out").addEventListener("click", async e => {
    const b = e.currentTarget; b.disabled = true;
    for (let i = 0; i < 25 && saving() && !forced; i++) await wait(200);
    if (unsaved() && !forced) {
      forced = true; b.disabled = false;
      return say("You have changes or an unfinished note that isn't saved yet. Save it, or choose Sign out again to leave without it.");
    }
    now.store = now.nb = now.dirty = null;
    clearLocal(ui.user.uid);
    await signOut(auth);
    location.href = BOOT.root;
  });
}
