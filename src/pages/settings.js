// Settings: the theme, the reader's own data, and for the owner who can see each roadmap.
import { deleteUser } from "firebase/auth";
import { deleteDoc } from "firebase/firestore";
import { dropRequest, findOnGitHub, makeKey, readPeople, savePerson, setWho } from "../access.js";
import { leaveRanking } from "../ranking.js";
import { check, docsOf, PLACES, putBack, readAll } from "../backup.js";
import { BOOT } from "../env.js";
import { confirmIdentity, db, esc, signInError } from "../firebase.js";
import { btn, icon, relabel } from "../icons.js";
import { choose, chosen, showMode, THEMES } from "../look.js";
import { PATHS } from "../paths.js";
import { nameSection, wireName } from "../username.js";
import { clearLocal, draw, leave, now, say, title, ui } from "../shell.js";
import { dayOf } from "../streak.js";

const MODES = [["auto", "Same as my device"], ["light", "Light"], ["dark", "Dark"]];
export function settingsPage() {
  const { theme, mode } = chosen();
  title("Settings");
  draw(`<main class="tdp-main st-main"><h1>Settings</h1>
<section><h2>${icon("theme", 22)}Theme</h2><p>Each one changes the whole site, not only its colours. Your progress and notes stay the same.</p>
<div class="st-grid" role="radiogroup" aria-label="Theme">${THEMES.map(t => `<label class="st-card"><input type="radio" name="theme" value="${t.id}"${t.id === theme ? " checked" : ""}><img src="${BOOT.root}assets/themes/${t.id}.webp" alt="" width="480" height="300" loading="lazy"><b>${t.name}</b><span>${t.about}</span></label>`).join("")}</div>
<div class="st-modes" role="radiogroup" aria-label="Light or dark">${MODES.map(([v, t]) => `<label class="s-box"><input type="radio" name="mode" value="${v}"${v === mode ? " checked" : ""}>${t}</label>`).join("")}</div></section>
${nameSection()}
<section id="t-data"><h2>${icon("lock", 22)}Your data</h2><p>Your progress, notes, tags, streak and settings, in one file. Keep it somewhere safe, or use it to put things back.</p>
<div class="n-row">${btn("down", "Download my data", 'class="tb" id="b-save"')}${btn("up", "Restore from a file", 'class="tb" id="b-load"')}<input id="b-file" type="file" accept="application/json,.json" hidden></div><div id="b-ask"></div>
<details class="tdp-acct"><summary>Delete my data</summary><p>This removes your progress and notes in every roadmap, your streak and settings, and your account on this site. It can't be undone. Your GitHub account isn't affected.</p>${btn("trash", "Delete my data", 'class="tb danger" id="tdp-del"')}</details></section>
${ui.owner ? `<section id="t-who"><h2>${icon("eye", 22)}Who can see each roadmap</h2><p class="n-mut">Only you see this part.</p><div id="w-root"><p>Loading…</p></div></section>` : ""}</main>`);
  const $ = id => document.querySelector(id);

  wireName($("#t-name .u-root"));
  if (location.hash === "#t-name") $("#t-name").scrollIntoView();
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
      await leaveRanking(db, ui.my.data.public.keys);
      clearLocal(user.uid);
      await deleteUser(user);
    } catch (err) { b.disabled = false; sure = false; relabel(b, "Delete my data"); say(String(err && err.code).startsWith("auth/") ? signInError(err) : "Your data wasn't fully deleted. Check your connection and try again."); }
    now.working = false;
  });
  if (ui.owner) whoPanel($("#w-root"));
}

const WHO = [["all", "Everyone who signs in"], ["me", "Only me"], ["some", "Only people I choose"]];
async function whoPanel(root) {
  let a, more;
  const load = async () => { a = await ui.access; if (a.ready) more = await readPeople(db); };
  try { await load(); } catch { root.innerHTML = "<p>Couldn't load this. Check your connection and reload the page.</p>"; return; }
  if (!a.ready) { root.innerHTML = `<p class="note">${icon("lock")}<span>Everyone who signs in can see every roadmap. You can change that here once the new database rules are published, because the database is what keeps people out.</span></p>`; return; }
  const name = id => more.people[id]?.name || "Account " + id;
  const show = () => {
    root.innerHTML = PATHS.map(p => { const w = a.who[p.id], asked = more.asked.filter(r => r.path === p.id && !w.ids.includes(r.id));
      return `<fieldset class="wh-one" data-path="${p.id}" style="--c:${p.color}"><legend>${esc(p.name)}</legend>${WHO.map(([v, t]) => `<label class="s-box"><input type="radio" name="who-${p.id}" value="${v}"${w.who === v ? " checked" : ""}>${t}</label>`).join("")}
${w.who === "some" ? `<ul class="wh-list">${w.ids.map(id => `<li><span>${icon("user")}${esc(name(id))}${more.people[id]?.email ? ` <span class="n-mut">${esc(more.people[id].email)}</span>` : ""}</span>${btn("close", "Remove", `class="tb" data-del="${id}"`)}</li>`).join("") || `<li class="n-mut">Nobody yet, so only you can see it.</li>`}</ul>
<form class="n-row"><input name="q" autocomplete="off" aria-label="GitHub username or email address" placeholder="GitHub username or email">${btn("plus", "Add person", 'class="tb"').replace('type="button"', 'type="submit"')}</form>` : ""}
${asked.length ? `<p><b>Asked for access</b></p><ul class="wh-list">${asked.map(r => `<li><span>${icon("user")}${esc(r.name || "No name")} <span class="n-mut">${esc(r.email)}</span></span><span class="n-row">${btn("check", "Let in", `class="tb" data-ok="${esc(r.ref)}"`)}${btn("close", "Dismiss", `class="tb" data-no="${esc(r.ref)}"`)}</span></li>`).join("")}</ul>` : ""}
${w.who !== "all" && !more.ownKey[p.id] ? `<p class="note">${icon("lock")}<span>This roadmap still opens with the key every reader has. To really close it, give it a key of its own. It then needs to be pushed to Dev again, and Live after that. Versions published before then stay readable to anyone who saved the shared key.</span></p>${btn("lock", "Give it its own key", 'class="tb" data-key')}` : ""}<p class="n-msg" role="status" hidden></p></fieldset>`; }).join("");
  };
  show();
  const tell = (path, t) => { const m = root.querySelector(`[data-path="${path}"] .n-msg`); m.textContent = t; m.hidden = !t; };
  async function set(path, next, done = "") {
    const was = a.who[path]; a.who[path] = next;
    try { await setWho(db, path, next.who, next.ids); show(); tell(path, done); } catch { a.who[path] = was; show(); tell(path, "Couldn't save. Check your connection and try again."); }
  }
  const letIn = (path, id, done) => set(path, { who: "some", ids: [...new Set([...a.who[path].ids, id])] }, done);
  root.addEventListener("change", e => { const path = e.target.closest("[data-path]").dataset.path; if (e.target.type === "radio") set(path, { ...a.who[path], who: e.target.value }); });
  root.addEventListener("submit", async e => {
    e.preventDefault(); const path = e.target.closest("[data-path]").dataset.path, q = e.target.q.value.trim(); if (!q) return;
    tell(path, "Looking…");
    try {
      if (q.includes("@") && !q.startsWith("@")) {
        // GitHub doesn't tell who owns an address, so the person shows it by signing in and asking.
        const r = more.asked.find(x => x.email.toLowerCase() === q.toLowerCase());
        if (!r) return tell(path, `Nobody with that address has asked yet. Send them ${BOOT.root}?p=${path}. After they sign in and press “Ask for access”, they show up here and you can let them in.`);
        await savePerson(db, r.id, r.name || r.email, r.email); more.people[r.id] = { name: r.name || r.email, email: r.email }; return letIn(path, r.id, "Added.");
      }
      const u = await findOnGitHub(q); if (!u) return tell(path, "GitHub has no account with that username.");
      await savePerson(db, u.id, u.name); more.people[u.id] = { name: u.name }; await letIn(path, u.id, `Added ${u.name}.`);
    } catch { tell(path, "Couldn't add them. Check your connection and try again."); }
  });
  root.addEventListener("click", async e => {
    const b = e.target.closest("button"), path = b?.closest("[data-path]")?.dataset.path; if (!path || b.type === "submit") return;
    b.disabled = true;
    try {
      if (b.dataset.del) await set(path, { ...a.who[path], ids: a.who[path].ids.filter(i => i !== b.dataset.del) });
      else if (b.dataset.ok) { const r = more.asked.find(x => x.ref === b.dataset.ok); await savePerson(db, r.id, r.name || r.email, r.email); more.people[r.id] = r; await dropRequest(db, r.ref); more.asked = more.asked.filter(x => x !== r); await letIn(path, r.id, "They can open it now."); }
      else if (b.dataset.no) { await dropRequest(db, b.dataset.no); more.asked = more.asked.filter(x => x.ref !== b.dataset.no); show(); }
      else if ("key" in b.dataset) { await makeKey(db, path); more.ownKey[path] = true; show(); tell(path, "It has its own key. Lock it again with “npm run publish-paths”, or let Local do it, and push it to Dev."); }
    } catch { b.disabled = false; tell(path, "That didn't work. Check your connection and try again."); }
  });
}
