// Practice: questions to solve in SQL, Python, Terraform and Git. ?p=practice is the list, ?p=practice&q=<id> one question, and q=free-<language> a scratchpad without a question.
import { btn, icon } from "../icons.js";
import { editor } from "../practice/editor.js";
import { gitDesk } from "../practice/git-desk.js";
import { LANGS, QUESTIONS } from "../practice/list.js";
import { showRun } from "../practice/results.js";
import { execute, ready } from "../practice/run.js";
import { plan, print, Problem } from "../practice/terraform.js";
import { draw, title, ui } from "../shell.js";
import { textToHtml } from "../text.js";

const mine = id => ui.my.data.practice[id] || {}, href = id => `?p=practice&q=${id}`;
export function practicePage() { const q = QUESTIONS.find(x => x.id === ui.params.get("q")), free = /^free-(\w+)$/.exec(ui.params.get("q") || "")?.[1]; if (q) one(q); else if (LANGS[free]) one({ id: "free-" + free, lang: free, free: true, ...LANGS[free].free }); else list(); }

function list() {
  title("Practice"); draw(`<main class="tdp-main pr-main"><h1>Practice</h1><p class="tdp-lead">Pick a question, write your answer and run it against the test cases.</p><div id="pr-root"></div></main>`);
  const root = document.querySelector("#pr-root"), at = ui.params.get("lang"); let lang = LANGS[at] ? at : "";
  const show = () => {
    const done = l => QUESTIONS.filter(q => (!l || q.lang === l) && mine(q.id).ok).length, all = l => QUESTIONS.filter(q => !l || q.lang === l).length;
    root.innerHTML = `<div class="pr-langs" role="group" aria-label="Show">${[["", { name: "All", icon: "list" }], ...Object.entries(LANGS)].map(([k, l]) => `<button type="button" class="tb" data-lang="${k}" aria-pressed="${k === lang}">${icon(l.icon)}<span>${l.name} <b>${done(k)}/${all(k)}</b></span></button>`).join("")}</div>
${Object.entries(LANGS).filter(([k]) => !lang || k === lang).map(([k, l]) => `<section class="pr-set" data-l="${k}"><div class="pr-head"><h2>${icon(l.icon, 22)}${l.name}</h2><a href="${href("free-" + k)}">${icon("edit", 16)}<span>${l.free.title}</span></a></div><ul>${QUESTIONS.filter(q => q.lang === k).map(q => `<li><a href="${href(q.id)}"><span class="pr-tick${mine(q.id).ok ? " ok" : mine(q.id).at ? " on" : ""}">${icon(mine(q.id).ok ? "check" : mine(q.id).at ? "edit" : "play", 15)}</span><b>${q.title}</b><span class="pr-st">${mine(q.id).ok ? "Solved" : mine(q.id).at ? "Started" : ""}</span><span class="pr-lv" data-v="${q.level}">${q.level}</span></a></li>`).join("")}</ul></section>`).join("")}`;
  };
  root.addEventListener("click", e => { const b = e.target.closest("[data-lang]"); if (!b) return; lang = b.dataset.lang; history.replaceState(null, "", "?p=practice" + (lang ? "&lang=" + lang : "")); show(); root.querySelector(`[data-lang="${lang}"]`).focus(); });
  show(); ui.my.watch(show);
}

const cell = v => v === null ? '<td class="nil">NULL</td>' : `<td>${ui.esc(v)}</td>`;
const tables = t => Object.entries(t || {}).map(([n, [cols, rows]]) => `<figure class="pr-t"><figcaption>${icon("table", 16)}${n}</figcaption><div><table><thead><tr>${cols.map(c => `<th>${c.replace(/ (\w+)$/, " <small>$1</small>")}</th>`).join("")}</tr></thead><tbody>${rows.map(r => `<tr>${r.map(cell).join("")}</tr>`).join("")}</tbody></table></div></figure>`).join("");

function one(q) {
  const same = QUESTIONS.filter(x => x.lang === q.lang), next = same[same.findIndex(x => x.id === q.id) + 1], L = LANGS[q.lang], git = q.lang === "git";
  title(q.title);
  draw(`<main class="tdp-main pr-main pr-wide"><p class="pr-back">${btn("back", "All questions", 'class="tb"', `?p=practice&lang=${q.lang}`)}</p><div class="pr-desk${git ? " git" : ""}"><section class="pr-ask"><h1>${q.title}</h1><p class="pr-meta"><span>${icon(L.icon, 16)}${L.name}</span>${q.level ? `<span class="pr-lv" data-v="${q.level}">${q.level}</span>` : ""}<span id="pr-ok"></span></p><div class="pr-text">${textToHtml(q.text)}</div><div id="pr-more">${tables(q.tables)}</div></section>
<section class="pr-work" id="pr-work"></section></div></main>`);
  const solved = () => { document.querySelector("#pr-ok").innerHTML = mine(q.id).ok ? `<span class="pr-good">${icon("check", 16)}Solved</span>` : ""; };
  // What's typed is kept in this browser at once, and in the account when the typing stops.
  const keep = (code, ok) => { const old = mine(q.id); if (code.length > 20000 || (!ok && old.code === code)) return; const day = ok && (old.ok || new Date().toLocaleDateString("en-CA")); ui.my.set("practice", { [q.id]: { code, at: Date.now(), ...(day || old.ok ? { ok: day || old.ok } : {}) } }); if (ok) ui.my.studied(); solved(); };
  solved(); const tools = { q, saved: mine(q.id).code, keep, next: next && !q.free ? btn("go", "Next question", 'class="tb"', href(next.id)) : "" };
  if (git) gitDesk(document.querySelector("#pr-work"), document.querySelector("#pr-more"), tools); else codeDesk(document.querySelector("#pr-work"), tools);
}

function codeDesk(work, { q, saved, keep, next }) {
  const start = q.start ?? "";
  work.innerHTML = `<div class="pr-edit"></div><p class="pr-keys" id="pr-keys">Ctrl + Enter runs your code. To leave the editor with Tab, press Escape first.</p><div class="n-row pr-acts">${btn("play", "Run", `class="tb${q.free ? " main" : ""}" data-do="run"`)}${q.free ? "" : btn("check", "Submit", 'class="tb main" data-do="submit"')}${btn("redo", "Start again", 'class="tb" data-do="reset"')}${q.free ? "" : btn("eye", "Show an answer", 'class="tb" data-do="answer"')}</div><div id="pr-out" role="status" aria-live="polite"></div><div id="pr-ans" hidden></div>`;
  const out = work.querySelector("#pr-out"), ans = work.querySelector("#pr-ans"), acts = work.querySelector(".pr-acts"); let wait, busy = false;
  const save = () => { clearTimeout(wait); wait = 0; keep(ed.value); };
  const ed = editor(work.querySelector(".pr-edit"), { lang: q.lang, value: saved ?? start, label: `Your ${LANGS[q.lang].name} code`, onChange: () => { clearTimeout(wait); wait = setTimeout(save, 2500); }, onRun: () => go("run") });
  addEventListener("pagehide", () => { if (wait) save(); });
  if (q.lang !== "terraform") ready(q.lang).catch(() => {}); // it's there by the time the first answer is

  async function go(how) {
    if (busy) return; busy = true; for (const b of acts.querySelectorAll("button")) b.disabled = true;
    save(); out.innerHTML = `<p class="pr-busy">${icon("clock")}Running…</p>`; const slow = setTimeout(() => { out.innerHTML = `<p class="pr-busy">${icon("clock")}Getting ${LANGS[q.lang].name} ready. The first time takes a little longer.</p>`; }, 1500);
    let r; try { r = await judge(q, ed.value, how === "submit"); } catch (e) { r = { error: e.message }; } clearTimeout(slow);
    if (how === "submit" && r.passed) keep(ed.value, true);
    out.innerHTML = showRun(q, r, how === "submit", next); busy = false; for (const b of acts.querySelectorAll("button")) b.disabled = false;
  }
  acts.addEventListener("click", e => {
    const b = e.target.closest("[data-do]"); if (!b) return; const act = b.dataset.do;
    if (act === "run" || act === "submit") go(act);
    else if (act === "reset") { if (ed.value !== start && !b.dataset.sure) { b.dataset.sure = 1; b.querySelector("span").textContent = "Clear my code?"; setTimeout(() => { delete b.dataset.sure; b.querySelector("span").textContent = "Start again"; }, 4000); return; } delete b.dataset.sure; b.querySelector("span").textContent = "Start again"; ed.set(start); save(); out.innerHTML = ""; ed.focus(); }
    else { ans.hidden = !ans.hidden; b.querySelector("span").textContent = ans.hidden ? "Show an answer" : "Hide the answer"; if (!ans.hidden) { ans.innerHTML = "<h2>One way to solve it</h2><pre></pre>"; ans.querySelector("pre").textContent = q.answer; } }
  });
}

// Runs the code for the first tests, or for all of them: { passed, tests: [{ ok, … }] } or { error }. A scratchpad only gives what came out.
async function judge(q, code, all) {
  if (q.lang === "terraform") {
    const at = v => { try { return { plan: plan(code, v) }; } catch (e) { if (!(e instanceof Problem)) throw e; return { error: (e.line ? `Line ${e.line}: ` : "") + e.message, refused: e.refused }; } };
    const first = at(); if (q.free || first.error) return first.error ? { error: first.error } : { text: print(first.plan) };
    const tests = (all ? q.tests : q.tests.filter(t => !t[2])).map(([name, ok, vars, refused]) => { const r = vars ? at(vars) : first; return { name, vars, ok: refused ? r.refused !== undefined : !r.error && !!ok(r.plan), error: refused ? "" : r.error }; });
    return { tests, text: print(first.plan), passed: all && tests.every(t => t.ok) };
  }
  if (q.lang === "sql") {
    const sets = [q.tables, ...(all ? q.more || [] : []).map(m => Object.fromEntries(Object.entries(q.tables).map(([n, [cols]]) => [n, [cols, m[n] || []]])))], r = await execute("sql", { code, tests: sets, answer: q.answer, order: !!q.order, free: q.free });
    if (r[0].error && (q.free || r.every(t => t.error))) return { error: r[0].error }; if (q.free) return r[0]; return { tests: r, passed: all && r.every(t => t.ok) };
  }
  const r = await execute("python", { code, fn: q.fn, tests: q.free ? [] : all ? q.tests : q.tests.slice(0, q.show), free: q.free });
  return { ...r, tests: r.results, passed: all && !!r.results?.every(t => t.ok) };
}
