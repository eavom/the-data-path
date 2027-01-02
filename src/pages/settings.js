// Settings, one tab at a time: the profile, the theme, the reader's own data, and for the owner who can see each roadmap.
// Every tab is on the page and only one shows, so what was typed in one stays while the reader looks at another.
import { deleteUser } from "firebase/auth";
import { deleteDoc } from "firebase/firestore";
import { closedWhere, dropRequest, findOnGitHub, ownKeys, PUBLIC, readPeople, savePerson, setWho } from "../access.js";
import { leaveRanking } from "../ranking.js";
import { forget } from "../squads.js";
import { check, docsOf, PLACES, putBack, readAll } from "../backup.js";
import { BOOT } from "../env.js";
import { confirmIdentity, db, esc, signInError } from "../firebase.js";
import { btn, icon, relabel } from "../icons.js";
import { keptFor } from "../keep.js";
import { choose, chosen, showMode, THEMES } from "../look.js";
import { tabHref, tabLinks, tabs } from "../nav.js";
import { PATHS } from "../paths.js";
import { nameSection, wireName } from "../profile.js";
import { clearLocal, draw, leave, now, params, say, title, ui } from "../shell.js";
import { dayOf } from "../streak.js";

const MODES = [["auto", "Same as my device"], ["light", "Light"], ["dark", "Dark"]];
export function settingsPage() {
  const { theme, mode } = chosen();
  draw(`<main class="tdp-main st-main"><h1>Settings</h1><div class="st-two"><nav class="st-tabs" aria-label="Settings">${tabLinks(ui)}</nav><div class="st-body">
${nameSection()}
<section id="st-theme"><h2>${icon("theme", 22)}Theme</h2><p>Each one changes the whole site, not only its colours. Your progress and notes stay the same.</p>
<div class="st-grid" role="radiogroup" aria-label="Theme">${THEMES.map(t => `<label class="st-card"><input type="radio" name="theme" value="${t.id}"${t.id === theme ? " checked" : ""}><img src="${BOOT.root}assets/themes/${t.id}.webp" alt="" width="480" height="300" loading="lazy"><b>${t.name}</b><span>${t.about}</span></label>`).join("")}</div>
<div class="st-modes" role="radiogroup" aria-label="Light or dark">${MODES.map(([v, t]) => `<label class="s-box"><input type="radio" name="mode" value="${v}"${v === mode ? " checked" : ""}>${t}</label>`).join("")}</div></section>
<section id="st-data"><h2>${icon("lock", 22)}Your data</h2><p>Your profile, progress, notes, tags, streak and settings, in one file. Keep it somewhere safe, or use it to put things back.</p>
<div class="n-row">${btn("down", "Download my data", 'class="tb" id="b-save"')}${btn("up", "Restore from a file", 'class="tb" id="b-load"')}<input id="b-file" type="file" accept="application/json,.json" hidden></div><div id="b-ask"></div>
<details class="tdp-acct"><summary>Delete my data</summary><p>This removes your profile, your progress and notes in every roadmap, your streak and settings, and your account on this site. It can't be undone. Your GitHub account isn't affected.</p>${btn("trash", "Delete my data", 'class="tb danger" id="tdp-del"')}</details></section>
${ui.owner ? `<section id="st-roadmaps"><h2>${icon("eye", 22)}Who can see each roadmap</h2><p class="n-mut">Only you see this part.</p><div id="w-root"><p>Loading…</p></div></section>` : ""}</div></div></main>`);
  const $ = id => document.querySelector(id);

  // The tab is in the address, so a reload, Back and a bookmark open the same one.
  const all = tabs(ui), open = id => {
    const [tab, , name] = all.find(t => t[0] === id) || all[0]; title(`${name} · Settings`); say("");
    for (const s of document.querySelectorAll(".st-body>section")) s.hidden = s.id !== "st-" + tab;
    for (const a of document.querySelectorAll("[data-tab]")) if (a.dataset.tab === tab) a.setAttribute("aria-current", "page"); else a.removeAttribute("aria-current");
    return tab;
  };
  let at = open(params.get("tab"));
  addEventListener("popstate", () => { at = open(new URLSearchParams(location.search).get("tab")); });
  // The menu under the avatar has the same links.
  document.querySelector("#site").addEventListener("click", e => {
    const a = e.target.closest("[data-tab]"); if (!a || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
    e.preventDefault(); if (a.dataset.tab !== at) { history.pushState(null, "", tabHref(a.dataset.tab)); at = open(a.dataset.tab); }
    scrollTo(0, 0); $(`.st-tabs [data-tab="${at}"]`).focus({ preventScroll: true });
  });

  // What isn't saved yet: its tab says so, leaving the page asks first, and a reload by the site itself brings it back.
  const was = keptFor(ui.user.uid)?.view, kept = was?.path === "settings" ? was : {}, who = { draft: kept.draft || {}, people: kept.people || {} };
  const mark = () => { const open = { profile: form.dirty(), roadmaps: Object.keys(who.draft).length > 0 }; for (const a of document.querySelectorAll(".st-tabs [data-tab]")) { const on = !!open[a.dataset.tab]; if (on !== !!a.querySelector("small")) if (on) a.insertAdjacentHTML("beforeend", "<small>Not saved</small>"); else a.querySelector("small").remove(); } };
  const form = wireName($("#pf"), { kept: kept.profile, changed: () => mark() }); mark();
  now.dirty = () => form.dirty() || Object.keys(who.draft).length > 0;
  now.view = () => now.dirty() ? { path: "settings", profile: form.dirty() ? form.d : null, ...who } : null;
  document.querySelectorAll("[name=theme],[name=mode]").forEach(r => r.addEventListener("change", async () => {
    const look = { theme: $("[name=theme]:checked").value, mode: $("[name=mode]:checked").value, at: Date.now() };
    choose(look); showMode(); ui.my.set("look", look);
    if (r.name === "theme") leave(location.href);
  }));

  $("#b-save").addEventListener("click", async e => {
    const b = e.currentTarget; b.disabled = true;
    try {
      const a = Object.assign(document.createElement("a"), { href: URL.createObjectURL(new Blob([JSON.stringify(await readAll(db, ui.user.uid), null, 1)], { type: "application/json" })), download: `datastreak-${dayOf()}.json` });
      a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 10000); say("Your data is in your downloads.");
    } catch { say("Couldn't read your data. Check your connection and try again."); }
    b.disabled = false;
  });
  $("#b-load").addEventListener("click", () => $("#b-file").click());
  $("#b-file").addEventListener("change", async e => {
    let file, has; const ask = $("#b-ask"); say("");
    try { file = JSON.parse(await e.target.files[0].text()); has = check(file); } catch (err) { return say(err instanceof SyntaxError ? "This isn't a backup from this site." : err.message); } finally { e.target.value = ""; }
    ask.innerHTML = `<p class="note">${icon("help")}<span>This backup is from ${esc(new Date(has.saved).toLocaleString())} and has ${has.notes} notes. Your progress goes back to how it was then. Notes you wrote later stay.</span></p><div class="n-row">${btn("up", "Yes, restore it", 'class="tb main" data-yes')}${btn("close", "Cancel", 'class="tb" data-no')}</div>`;
    ask.querySelector("[data-no]").addEventListener("click", () => ask.replaceChildren());
    ask.querySelector("[data-yes]").addEventListener("click", async x => { x.currentTarget.disabled = true; try { await putBack(db, ui.user.uid, file); ask.replaceChildren(); say("Restored."); } catch { ask.replaceChildren(); say("Only part of it was restored. Check your connection and restore it again."); } });
  });

  let sure = false;
  $("#tdp-del").addEventListener("click", async e => {
    const b = e.currentTarget, user = ui.user;
    if (!sure) { sure = true; relabel(b, "Click again to delete everything"); return; }
    b.disabled = now.working = true;
    try {
      // Firebase only deletes an account right after a sign-in, so confirm it first: then nothing is half deleted.
      await confirmIdentity(user);
      for (const c of PLACES) for (const d of await docsOf(db, user.uid, c)) await deleteDoc(d.ref);
      await forget(db, ui); await leaveRanking(db, ui.my.data.public.keys);
      clearLocal(user.uid);
      now.dirty = null; await deleteUser(user);
    } catch (err) { b.disabled = false; sure = false; relabel(b, "Delete my data"); say(String(err && err.code).startsWith("auth/") ? signInError(err) : "Your data wasn't fully deleted. Check your connection and try again."); }
    now.working = false;
  });
  if (ui.owner) whoPanel($("#w-root"), who, mark);
}

const WHO = [["all", "Everyone who signs in"], ["me", "Only me"], ["some", "Only people I choose"]];
// draft: what's picked and not saved yet. people: the names of those just added.
async function whoPanel(root, { draft, people }, changed) {
  let a, more, closed = null; const said = {};
  const load = async () => { a = await ui.access; if (a.ready) { more = await readPeople(db); Object.assign(more.people, people); } };
  try { await load(); } catch { root.innerHTML = "<p>Couldn't load this. Check your connection and reload the page.</p>"; return; }
  if (!a.ready) { root.innerHTML = `<p class="note">${icon("lock")}<span>Everyone who signs in can see every roadmap. You can change that here after the next Push to Dev.</span></p>`; return; }
  const name = id => more.people[id]?.name || "Account " + id, of = path => draft[path] || a.who[path];
  const same = (x, y) => x.who === y.who && (x.who !== "some" || x.ids.join() === y.ids.join());
  // What saving it has done so far, in words.
  const now = path => {
    const w = a.who[path]; if (draft[path]) return "Not saved yet."; if (w.who === "all") return "Everyone who signs in can see it.";
    const who = w.who === "me" || !w.ids.length ? "Only you can see it" : `Only you and ${w.ids.length === 1 ? "1 person" : w.ids.length + " people"} can see it`;
    return closed?.[path] === "live" ? `${who}.` : closed ? `${who}. ${closed[path] ? "Go Live" : "Push to Dev and Go Live"} once to finish. Until then, others may still be able to open it.` : `${who}.`;
  };
  const show = () => {
    root.innerHTML = PATHS.map(p => { const w = of(p.id), asked = more.asked.filter(r => r.path === p.id && !a.who[p.id].ids.includes(r.id));
      return `<fieldset class="wh-one" data-path="${p.id}" style="--c:${p.color}"><legend>${esc(p.name)}</legend>${WHO.map(([v, t]) => `<label class="s-box"><input type="radio" name="who-${p.id}" value="${v}"${w.who === v ? " checked" : ""}>${t}</label>`).join("")}
${w.who === "some" ? `<ul class="wh-list">${w.ids.map(id => `<li><span>${icon("user")}${esc(name(id))}${more.people[id]?.email ? ` <span class="n-mut">${esc(more.people[id].email)}</span>` : ""}</span>${btn("close", "Remove", `class="tb" data-del="${id}"`)}</li>`).join("") || `<li class="n-mut">Nobody yet, so only you can see it.</li>`}</ul>
<form class="n-row"><input name="q" autocomplete="off" aria-label="GitHub username or email address" placeholder="GitHub username or email">${btn("plus", "Add person", 'class="tb"').replace('type="button"', 'type="submit"')}</form>` : ""}
<div class="n-row wh-save">${btn("check", "Save", `class="tb main" data-save${draft[p.id] ? "" : " disabled"}`)}<p class="n-msg" role="status">${esc(said[p.id] || now(p.id))}</p></div>
${asked.length ? `<p><b>Asked for access</b></p><ul class="wh-list">${asked.map(r => `<li><span>${icon("user")}${esc(r.name || "No name")} <span class="n-mut">${esc(r.email)}</span></span><span class="n-row">${btn("check", "Let in", `class="tb" data-ok="${esc(r.ref)}"`)}${btn("close", "Dismiss", `class="tb" data-no="${esc(r.ref)}"`)}</span></li>`).join("")}</ul>` : ""}</fieldset>`; }).join(""); changed();
  };
  // Something is private already, so every roadmap gets its own lock before the next push.
  const ready = async () => { if (PATHS.some(p => a.who[p.id].who !== "all")) await ownKeys(db, more.ownKey); };
  const look = () => ready().catch(() => {}).then(() => closedWhere(db)).then(c => { closed = c; if (!Object.keys(draft).length && !root.contains(document.activeElement)) show(); else for (const p of PATHS) if (!said[p.id] && !draft[p.id]) tell(p.id, now(p.id)); }).catch(() => {});
  const tell = (path, t) => { root.querySelector(`[data-path="${path}"] .n-msg`).textContent = t; };
  show(); look();
  const change = (path, next) => { delete said[path]; if (same(next, a.who[path])) delete draft[path]; else draft[path] = next; show(); };
  // The choice, and a lock of its own for each roadmap that has none yet.
  async function save(path, next) {
    tell(path, "Saving…");
    try {
      for (const id of next.ids) if (more.people[id] && !a.who[path].ids.includes(id)) await savePerson(db, id, more.people[id].name, more.people[id].email);
      await setWho(db, path, next.who, next.ids); a.who[path] = next; delete draft[path];
      if (next.who !== "all") await ownKeys(db, more.ownKey);
      closed ||= await closedWhere(db).catch(() => null); said[path] = "Saved. " + now(path); show();
    } catch { said[path] = "Couldn't save all of it. Check your connection and try again."; draft[path] = next; show(); }
    delete said[path];
  }
  const add = (path, id, person) => { more.people[id] = people[id] = person; const w = of(path); change(path, { who: "some", ids: [...new Set([...w.ids, id])] }); root.querySelector(`[data-path="${path}"] [data-save]`).focus(); };
  root.addEventListener("change", e => { if (e.target.type !== "radio") return; const path = e.target.closest("[data-path]").dataset.path, v = e.target.value; change(path, { ...of(path), who: v }); root.querySelector(`[name="who-${path}"][value="${v}"]`).focus(); });
  root.addEventListener("submit", async e => {
    e.preventDefault(); const path = e.target.closest("[data-path]").dataset.path, q = e.target.q.value.trim(); if (!q) return;
    tell(path, "Looking…");
    try {
      if (q.includes("@") && !q.startsWith("@")) {
        // GitHub doesn't tell who owns an address, so the person shows it by signing in and asking.
        const r = more.asked.find(x => x.email.toLowerCase() === q.toLowerCase());
        if (!r) return tell(path, `Nobody with that address has asked yet. Send them ${PUBLIC}?p=${path}. After they sign in and press “Ask for access”, they show up here and you can let them in.`);
        return add(path, r.id, { name: r.name || r.email, email: r.email });
      }
      const u = await findOnGitHub(q); if (!u) return tell(path, "GitHub has no account with that username.");
      add(path, u.id, { name: u.name });
    } catch { tell(path, "Couldn't look them up. Check your connection and try again."); }
  });
  root.addEventListener("click", async e => {
    const b = e.target.closest("button"), path = b?.closest("[data-path]")?.dataset.path; if (!path || b.type === "submit") return;
    if (b.dataset.del) return change(path, { ...of(path), ids: of(path).ids.filter(i => i !== b.dataset.del) });
    b.disabled = true;
    if ("save" in b.dataset) return save(path, draft[path]);
    try {
      if (b.dataset.ok) { const r = more.asked.find(x => x.ref === b.dataset.ok); more.people[r.id] = { name: r.name || r.email, email: r.email }; await save(path, { who: "some", ids: [...new Set([...a.who[path].ids, r.id])] }); if (a.who[path].ids.includes(r.id)) { await dropRequest(db, r.ref); more.asked = more.asked.filter(x => x !== r); show(); } }
      else if (b.dataset.no) { await dropRequest(db, b.dataset.no); more.asked = more.asked.filter(x => x.ref !== b.dataset.no); show(); }
    } catch { b.disabled = false; tell(path, "That didn't work. Check your connection and try again."); }
  });
}
