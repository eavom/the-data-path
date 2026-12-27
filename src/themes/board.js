// Board: sticky notes on a board. The home page is four columns, from done to later; a path keeps the day's notes in a strip on top.
import { follow, hide, me, pick, stagesOf, wireHome, wireMe } from "./kit.js";

export const header = (ui, here) => `<a class="b-brand" href="./">${mark}DataStreak</a>${ui.nav()}${me(ui)}`;
const mark = '<svg viewBox="0 0 30 28" width="32" height="30" aria-hidden="true"><path d="M2 5l15-3 3 15-15 3z" fill="#ff8fb4"/><path d="M11 10l16 1-1 16-12-1-4-4z" fill="#ffd83d"/><path d="M10 22l4 .3-.2 3.7z" fill="#c79a00"/></svg>';
const paper = i => `n${i % 6}`, tilt = i => `--r:${[-1.4, .9, -.5, 1.5, -1, .6][i % 6]}deg`;
const left = n => `${n} ${n === 1 ? "part" : "parts"}`;

export const landing = (ui, note) => `<main class="b-land"><div class="b-say"><h1>Move one note a day to Done.</h1><p>Two roadmaps into data engineering, on a board. You always see what's finished, what's today and what comes after.</p>${ui.signIn(note)}</div>
<div class="b-lanes" aria-hidden="true">${[["Done", ["See the whole picture", "Look inside a table"], 3], ["Today", ["Short ways to change a list"], 0], ["Next", ["Work on a server", "Build a pipeline"], 4]].map(([t, notes, c]) => `<div><h2>${t}</h2>${notes.map((x, i) => `<p class="b-note ${paper(c + i)}" style="${tilt(c + i)}">${x}</p>`).join("")}</div>`).join("")}</div>
<ul>${ui.paths.map((p, i) => `<li class="b-note ${i ? "n3" : "n0"}" style="${tilt(i)}"><h2>${ui.esc(p.name)}</h2><b>${ui.esc(p.len)}</b><p>${ui.esc(p.about)}</p></li>`).join("")}</ul><p class="b-small">${ui.privacy}</p></main>`;

export const home = ui => `<main class="b-home">${pick(ui)}<div class="b-board" aria-live="polite"></div>${ui.status}</main>`;
export function onHome(ui) {
  const root = document.querySelector(".b-home"), board = root.querySelector(".b-board");
  wireHome(ui, root, (s, path) => {
    if (!s) { board.innerHTML = `<section class="b-today"><h1>The board couldn't load.</h1><a class="b-go" href="?p=${path.id}">${ui.icon("play", 20)}Open the path</a></section>`; return; }
    const n = s.next, at = n ? n.n : s.units.length + 1, stages = stagesOf(s), c = u => stages.findIndex(g => g.units.includes(u));
    const small = u => `<a class="b-note ${paper(c(u))}" style="${tilt(u.n)}" href="${u.href}"><small>${s.unit} ${u.n}</small><b>${ui.esc(u.title)}</b>${u.done ? `<span>${u.done} of ${u.total}</span>` : `<span>${left(u.total)}</span>`}</a>`;
    // Days of one stage lie on a pile, which opens to a list.
    const pile = (g, units) => { const i = stages.indexOf(g); return `<details class="b-pile ${paper(i)}" style="${tilt(i)};--n:${Math.min(3, units.length - 1)}"><summary class="b-note ${paper(i)}"><b>${ui.esc(g.name)}</b><span>${units.length} ${s.unit.toLowerCase()}${units.length > 1 ? "s" : ""}</span></summary><ol>${units.map(u => `<li><a href="${u.href}"><small>${u.n}</small>${ui.esc(u.title)}</a></li>`).join("")}</ol></details>`; };
    const piles = test => stages.map(g => [g, g.units.filter(test)]).filter(([, u]) => u.length).map(([g, u]) => pile(g, u)).join("");
    const done = piles(u => u.n < at), next = s.units.slice(at, at + 3), later = piles(u => u.n > at + 3);
    board.innerHTML = `<section class="b-today">${n ? `<h1>${s.started ? "Today" : "Start here"}</h1><div class="b-note b-big ${paper(c(s.units[at - 1]))}"><p>${s.unit} ${n.n} of ${s.units.length}</p><h2>${ui.esc(n.topic)}</h2><ol>${n.parts.map(p => `<li class="${p.ok ? "ok" : ""}${p.href === n.href ? " at" : ""}"><a href="${ui.esc(p.href)}">${tick(p.ok)}<span>${ui.esc(p.title)}${p.ok ? hide(", done") : ""}</span></a></li>`).join("")}</ol><a class="b-go" href="${ui.esc(n.href)}">${ui.icon("play", 20)}${s.started ? "Continue" : "Start"}</a></div>` : `<h1>All done</h1><a class="b-go" href="?p=${s.id}">${ui.icon("play", 20)}Look back</a>`}</section>
<section class="b-done"><h2>Done <i>${s.units.filter(u => u.n < at).length}</i></h2>${done || "<p>Finished days pile up here.</p>"}</section>
<section class="b-next"><h2>Next <i>${next.length}</i></h2>${next.map(small).join("")}</section>
<section class="b-later"><h2>Later <i>${Math.max(0, s.units.length - at - 3)}</i></h2>${later}</section>`;
  });
}
const tick = ok => `<svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 5.5C9 4 15 4.3 20 4.5c.6 5 .4 10 0 15-5 .6-11 .5-16 0-.5-5-.4-9 0-14z"/>${ok ? '<path d="M7 12l4 5L21 3" stroke-width="3"/>' : ""}</svg>`;
export const onPage = wireMe;
export function onPath(ui, path, root, trail) {
  const strip = document.createElement("nav"); strip.className = "b-strip"; root.prepend(strip); let was = "";
  follow(root, trail, ({ t, n, k, day, stage, s }) => {
    strip.setAttribute("aria-label", `${t.unit} ${n}`);
    const note = (p, i) => `<a class="b-note ${paper(s)}" style="${tilt(i)}" href="${ui.esc(p.href)}"${i === k ? ' aria-current="step"' : ""}>${tick(p.ok)}<b>${ui.esc(p.title)}${p.ok ? hide(", done") : ""}</b></a>`;
    strip.innerHTML = `<a class="b-day" href="${t.units[n - 1].href}"><small>${t.unit}</small><b>${n}</b><span>${ui.esc(stage.name)}</span></a><div class="b-row">${day.parts.map(note).join("")}</div>`;
    const now = n + "/" + k; if (now !== was) { was = now; const row = strip.querySelector(".b-row"), on = row.querySelector("[aria-current]") || row.children[day.parts.findIndex(p => !p.ok)]; if (on) row.scrollLeft = on.offsetLeft - row.offsetLeft - 60; }
  });
}
