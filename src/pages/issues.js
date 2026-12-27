// The owner's issues: a grid of them, and one opened with everything it says. The address keeps which one (?p=issues#7).
import { db, esc } from "../firebase.js";
import { btn, icon, relabel } from "../icons.js";
import { KIND, saveIssue, STATUS, syncIssues } from "../issues.js";
import { draw, now, say, title } from "../shell.js";
import { textToHtml } from "../text.js";

const day = t => new Date(t).toLocaleDateString(undefined, { day: "numeric", month: "short" });
const name = (list, id) => (list.find(x => x[0] === id) || list[0])[1];
const state = i => `<span class="i-state" data-s="${esc(i.status)}">${icon({ open: "issues", doing: "clock", review: "eye", closed: "check" }[i.status] || "issues", 15)}${name(STATUS, i.status)}</span>`;
const START = "## What\n\n\n## Why\n\n\n## Details\n- \n\n## Done when\n- [ ] \n";

export function issuesPage() {
  title("Issues");
  draw(`<main class="tdp-main i-main"><div id="i-root"><p class="tdp-wait" role="status">Loading the issues…</p></div></main>`);
  const root = document.querySelector("#i-root");
  let data = null, show = "now", q = "", form = null, note = "";
  const get = n => data.issues.find(i => i.n === n);
  now.view = null;

  function list() {
    const count = { now: data.issues.filter(i => i.status !== "closed").length, review: data.issues.filter(i => i.status === "review").length, closed: data.issues.filter(i => i.status === "closed").length };
    const words = q.toLowerCase().split(/\s+/).filter(Boolean);
    const some = data.issues.filter(i => (show === "now" ? i.status !== "closed" : i.status === show) && words.every(w => `#${i.n} ${i.title} ${i.body}`.toLowerCase().includes(w)));
    root.innerHTML = `<div class="pg-top"><div><h1>Issues</h1><p class="tdp-lead">Ideas, changes and bugs for this site. Only you can see them. Tell Claude “work on issue 3” and it reads everything written there.</p></div>${btn("plus", "New issue", 'class="tb main" data-i="new"')}</div>
${data.cloud ? "" : `<p class="note">${icon("help")}<span>These are saved on this computer only. They'll be on Dev and Live too, still just for you, once the new database rules are published.</span></p>`}
<div class="i-tools"><div class="i-tabs" role="group" aria-label="Show">${[["now", "issues", "Open"], ["review", "eye", "Ready for review"], ["closed", "check", "Closed"]].map(([k, i, t]) => `<button type="button" class="tb" data-show="${k}" aria-pressed="${show === k}">${icon(i)}<span>${t} <b>${count[k]}</b></span></button>`).join("")}</div><label class="i-find">${icon("search")}<input id="i-q" type="search" autocomplete="off" placeholder="Find an issue" aria-label="Find an issue" value="${esc(q)}"></label></div>
<ul class="i-grid">${some.map(i => `<li><a href="?p=issues#${i.n}"><span class="i-n">#${i.n}</span><h2>${esc(i.title)}</h2><p>${esc(i.sum || "")}</p><div class="i-foot">${state(i)}<span>${name(KIND, i.kind)}</span><span>${day(i.updated)}</span></div></a></li>`).join("")}</ul>${some.length ? "" : `<p class="n-mut">${q ? "Nothing matches. Try other words." : show === "closed" ? "Nothing is closed yet." : show === "review" ? "Nothing waits for you." : "No open issues. Add one with New issue."}</p>`}`;
  }
  function one(i) {
    title(`#${i.n} ${i.title}`);
    root.innerHTML = `<article class="i-one"><p>${btn("back", "All issues", 'class="tb"', "?p=issues#")}</p><h1><span class="i-n">#${i.n}</span> ${esc(i.title)}</h1>
<div class="i-foot">${state(i)}<span>${name(KIND, i.kind)}</span><span>Added ${day(i.created)}</span><span>Changed ${day(i.updated)}</span></div>
<div class="n-row i-acts">${btn("edit", "Edit", 'class="tb" data-i="edit"')}${btn("copy", "Copy for Claude", 'class="tb" data-i="copy"')}${i.status === "closed" ? btn("redo", "Open again", 'class="tb" data-i="open"') : btn("check", "Close issue", 'class="tb" data-i="closed"')}</div>
${i.sum ? `<p class="tdp-lead">${esc(i.sum)}</p>` : ""}<div class="i-body">${textToHtml(i.body)}</div></article>`;
  }
  function write(i) {
    title(i ? `Edit #${i.n}` : "New issue");
    const pick = (id, all, at, label) => `<div><label for="${id}">${label}</label><select id="${id}">${all.map(([v, t]) => `<option value="${v}"${v === at ? " selected" : ""}>${t}</option>`).join("")}</select></div>`;
    root.innerHTML = `<form class="tdp-nb i-form"><h1>${i ? `Edit #${i.n}` : "New issue"}</h1><label for="if-t">Title</label><input id="if-t" maxlength="200" autocomplete="off" value="${esc(i?.title)}">
<label for="if-s">In one or two sentences</label><textarea id="if-s" rows="2" maxlength="500">${esc(i?.sum)}</textarea>
<div class="n-row i-picks">${pick("if-k", KIND, i?.kind, "Type")}${pick("if-st", STATUS, i?.status, "Status")}</div>
<label for="if-b">Details</label><textarea id="if-b" rows="18" maxlength="50000" spellcheck="true">${esc(i ? i.body : START)}</textarea><p class="n-mut">Write ## before a heading, - before a point, and - [ ] before something to tick off.</p>
<div class="n-row">${btn("check", i ? "Save changes" : "Add issue", 'class="tb n-main"').replace('type="button"', 'type="submit"')}${btn("close", "Cancel", 'class="tb" data-i="cancel"')}</div></form>`;
    root.querySelector("#if-t").focus();
  }
  const at = () => +location.hash.slice(1) || 0;
  function render() {
    if (!data) return;
    if (form) return write(form.n ? get(form.n) : null);
    const i = at() && get(at());
    if (i) one(i); else { title("Issues"); list(); }
    if (note) { say(note); note = ""; } else say("");
  }
  async function save(i) {
    try { await saveIssue(db, i, data); } catch { say("Couldn't save. Check your connection and try again."); return false; }
    data.issues = [i, ...data.issues.filter(x => x.n !== i.n)].sort((a, b) => b.n - a.n); return true;
  }
  root.addEventListener("click", async e => {
    const f = e.target.closest("[data-show]"); if (f) { show = f.dataset.show; list(); root.querySelector(`[data-show="${show}"]`).focus(); return; }
    const b = e.target.closest("[data-i]"); if (!b) return;
    const act = b.dataset.i, i = get(at());
    if (act === "new") { form = {}; render(); }
    else if (act === "edit") { form = { n: i.n }; render(); }
    else if (act === "cancel") { form = null; render(); }
    else if (act === "copy") { await navigator.clipboard.writeText(`Issue #${i.n}: ${i.title}\nType: ${name(KIND, i.kind)}. Status: ${name(STATUS, i.status)}.\n\n${i.sum}\n\n${i.body}`).then(() => relabel(b, "Copied", "check"), () => say("Your browser didn't allow copying.")); }
    else { b.disabled = true; if (await save({ ...i, status: act, updated: Date.now() })) { note = act === "closed" ? `#${i.n} is closed.` : `#${i.n} is open again.`; render(); } else b.disabled = false; }
  });
  root.addEventListener("input", e => { if (e.target.id === "i-q") { q = e.target.value; const c = e.target.selectionStart; list(); const n = root.querySelector("#i-q"); n.focus(); n.setSelectionRange(c, c); } });
  root.addEventListener("submit", async e => {
    e.preventDefault(); const v = id => root.querySelector(id).value, t = v("#if-t").trim(); if (!t) return say("Give it a title.");
    const old = form.n && get(form.n), time = Date.now(), i = { n: old ? old.n : Math.max(0, ...data.issues.map(x => x.n)) + 1, title: t, sum: v("#if-s").trim(), kind: v("#if-k"), status: v("#if-st"), body: v("#if-b").trimEnd(), created: old ? old.created : time, updated: time };
    const b = root.querySelector("[type=submit]"); b.disabled = true;
    if (!(await save(i))) { b.disabled = false; return; }
    form = null; note = old ? "Saved." : `Added as #${i.n}.`; if (at() !== i.n) location.hash = i.n; else render();
  });
  addEventListener("hashchange", () => { form = null; render(); scrollTo(0, 0); });
  // Leaving with an unfinished issue asks first, as for a note.
  addEventListener("beforeunload", e => { if (form && !now.leaving) e.preventDefault(); });
  syncIssues(db).then(d => { data = d; render(); }).catch(e => { root.innerHTML = `<h1>Issues</h1><p class="tdp-lead">${e.code === "not-ready" ? "This list needs the newest database rules. They're published when the change that brought this page is pushed to Dev." : "Couldn't load the issues. Check your connection and reload the page."}</p>`; });
}
