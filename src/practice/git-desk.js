// Git practice: the goals and the picture to reach, a terminal, the commits as they are now, and the files. All of it is a pretend repository (git.js).
import { btn, icon } from "../icons.js";
import { esc } from "../text.js";
import { repo } from "./git.js";
import { graph } from "./graph.js";

const read = t => { try { const l = JSON.parse(t); return Array.isArray(l) ? l.filter(x => typeof x === "string" || (x && typeof x.f === "string" && typeof x.t === "string")).slice(0, 400) : []; } catch { return []; } };
export function gitDesk(work, more, { q, saved, keep, next }) {
  let g, file = null, past = [], at = 0, won = false; const shown = []; // shown: the lines of the terminal
  const goal = q.answer && (() => { const x = repo(q.setup); x.play(q.answer); return x; })();
  more.innerHTML = `${q.goals.length ? `<h2>Goals</h2><ul class="pr-goals" aria-live="polite"></ul><h2>How it should look</h2>${graph(goal, "The goal")}` : ""}<div id="pr-done" role="status"></div>`;
  work.innerHTML = `<div class="pr-now"><h2>Your repository</h2><div id="pr-pic"></div></div><div class="pr-term"><div class="pr-lines" id="pr-lines" role="log" aria-label="Terminal" tabindex="0"></div><form autocomplete="off"><label for="pr-cmd"></label><input id="pr-cmd" type="text" maxlength="1000" autocapitalize="off" autocorrect="off" spellcheck="false" aria-label="Type a command" placeholder="git status"></form></div>
<div class="n-row pr-acts">${btn("back", "Undo last command", 'class="tb" data-do="undo"')}${btn("redo", "Start again", 'class="tb" data-do="reset"')}${q.answer ? btn("eye", "Show an answer", 'class="tb" data-do="answer"') : ""}${btn("help", "Commands", 'class="tb" data-do="help"')}</div><div id="pr-ans" hidden></div><div class="pr-files"><h2>Files</h2><div id="pr-files"></div></div>`;
  const $ = s => work.querySelector(s), cmd = $("#pr-cmd"), lines = $("#pr-lines");
  const prompt = () => `practice${g.s.made ? ` (${g.s.head.branch || (g.at() ? g.short(g.at()) : "")})` : ""} $`;

  function files() {
    const { s } = g, last = g.tree(g.at()), all = [...new Set([...Object.keys(s.work), ...Object.keys(s.index), ...Object.keys(last)])].sort();
    const state = f => s.clash.includes(f) ? ["Conflict", "bad"] : s.index[f] === undefined && s.work[f] !== undefined ? last[f] !== undefined ? ["Removed from Git", "new"] : ["New", "new"] : s.work[f] !== s.index[f] ? [s.index[f] !== last[f] ? "Staged, then changed" : s.work[f] === undefined ? "Deleted" : "Changed", "new"] : s.index[f] !== last[f] ? ["Staged", "in"] : ["Committed", ""];
    $("#pr-files").innerHTML = file !== null ? `<form class="pr-file"><label for="pr-ft">${esc(file)}</label><textarea id="pr-ft" rows="8" spellcheck="false" autocapitalize="off">${esc("\n" + (s.work[file] ?? ""))}</textarea><div class="n-row">${btn("check", "Save file", 'class="tb main"').replace('type="button"', 'type="submit"')}${btn("close", "Cancel", 'class="tb" data-do="close"')}</div></form>` : all.length ? `<ul>${all.map(f => `<li>${s.work[f] === undefined ? `<span>${esc(f)}</span>` : `<button type="button" data-file="${esc(f)}">${icon("edit", 15)}<span>${esc(f)}</span></button>`}${s.made ? `<i class="${state(f)[1]}">${state(f)[0]}</i>` : ""}</li>`).join("")}</ul>` : `<p class="pr-n">There are no files. Make one with touch NAME.</p>`;
  }
  function show() {
    $("#pr-pic").innerHTML = graph(g, "Your repository"); const pic = $(".pr-graph"); if (pic) pic.scrollLeft = 1e5; files(); work.querySelector(".pr-term label").textContent = prompt();
    lines.innerHTML = shown.map(l => `<div class="${l.k}">${esc(l.t)}</div>`).join(""); lines.scrollTop = 1e6;
    const met = q.goals.map(([, ok]) => { try { return !!ok(g); } catch { return false; } }), list = more.querySelector(".pr-goals");
    if (list) list.innerHTML = q.goals.map(([t], i) => `<li class="${met[i] ? "ok" : ""}">${icon(met[i] ? "check" : "off", 16)}<span>${esc(t)}</span></li>`).join("");
    const win = met.length > 0 && met.every(Boolean); more.querySelector("#pr-done").innerHTML = win ? `<div class="pr-sum good">${icon("check", 22)}<b>Solved</b>${next}</div>` : "";
    if (g.log.length || saved) keep(JSON.stringify(g.log), win && !won); won = win;
  }
  function say(t, k = "") { if (t) shown.push({ t: t.replace(/\n$/, ""), k }); if (shown.length > 300) shown.splice(0, shown.length - 300); }
  function type(line) {
    line = line.trim(); if (!line) return; past.push(line); at = past.length; say(`${prompt()} ${line}`, "cmd");
    const edit = /^(?:edit|nano|vim?|code|notepad) +(\S+)$/.exec(line);
    if (line === "clear") shown.length = 0; else if (edit) { file = edit[1]; say("Opened below. Save it when you're done."); } else { const r = g.run(line); say(r.out, r.bad ? "bad" : ""); }
    show(); if (file !== null) $("#pr-ft").focus();
  }
  function begin(log = []) { g = repo(q.setup); g.play(log); shown.length = 0; file = null; for (const x of log.slice(-30)) say(typeof x === "string" ? `$ ${x}` : `$ edit ${x.f}`, "cmd"); }

  work.querySelector(".pr-term form").addEventListener("submit", e => { e.preventDefault(); const v = cmd.value; cmd.value = ""; type(v); });
  cmd.addEventListener("keydown", e => { if (e.key !== "ArrowUp" && e.key !== "ArrowDown") return; e.preventDefault(); at = Math.min(past.length, Math.max(0, at + (e.key === "ArrowUp" ? -1 : 1))); cmd.value = past[at] || ""; });
  $(".pr-term").addEventListener("click", e => { if (!getSelection().toString() && e.target !== cmd) cmd.focus(); });
  $("#pr-files").addEventListener("submit", e => { e.preventDefault(); const f = file, r = g.write(f, $("#pr-ft").value.replace(/\n*$/, "\n")); if (r.bad) { say(r.out, "bad"); return show(); } file = null; say(`Saved ${f}`); show(); cmd.focus(); });
  work.addEventListener("click", e => {
    const f = e.target.closest("[data-file]"), b = e.target.closest("[data-do]"); if (f) { file = f.dataset.file; files(); return $("#pr-ft").focus(); } if (!b) return; const act = b.dataset.do, ans = $("#pr-ans");
    if (act === "undo") { if (!g.log.length) return; const l = g.log.slice(0, -1); begin(l); show(); cmd.focus(); }
    else if (act === "reset") { begin(); show(); cmd.focus(); }
    else if (act === "help") { type("help"); cmd.focus(); }
    else if (act === "close") { file = null; files(); cmd.focus(); }
    else { ans.hidden = !ans.hidden; b.querySelector("span").textContent = ans.hidden ? "Show an answer" : "Hide the answer"; if (!ans.hidden) ans.innerHTML = `<h2>One way to do it</h2><pre>${esc(q.answer.map(x => typeof x === "string" ? x : `edit ${x.f}, so that it says:\n${x.t.replace(/^/gm, "    ").trimEnd()}`).join("\n"))}</pre>`; }
  });
  begin(read(saved)); won = q.goals.length > 0 && q.goals.every(([, ok]) => { try { return ok(g); } catch { return false; } }); show();
}
