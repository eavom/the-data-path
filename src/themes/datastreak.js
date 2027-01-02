// DataStreak, the main theme. Every roadmap is one block of its own colour with a bar for each day or week in it, and the same bars make the logo.
// What a theme gives: header(ui, here), the inside of the bar, with ui.nav() and ui.signOut in it; landing(ui, note), with ui.signIn(note) in it; home(ui).
// Optional: onPage(ui) once a page's bar is there, onHome(ui), and onPath(ui, path, root, trail) once a roadmap is on the page;
// trail() says how far the reader is and where (src/units.js).
import { size } from "../bytes.js";
import { btn, icon } from "../icons.js";
import { hide, wireMe } from "./kit.js";

const LOGO = '<svg viewBox="0 0 28 24" width="28" height="24" aria-hidden="true"><path d="M4 21v-6M11 21V10M18 21v-8M25 21V3" fill="none" stroke="currentColor" stroke-width="4"/></svg>';
export const header = ui => `<a class="ds-brand" href="./">${LOGO}<span>${ui.site}</span></a>${ui.nav(["search", "bytes", "bell"])}<a class="ds-search" href="?p=search"${ui.page === "search" ? ' aria-current="page"' : ""}>${icon("search")}<span>Search</span></a>${ui.bell}${mine(ui)}`;
// Who's reading and what they've earned; it opens the settings.
const mine = ui => `<details class="x-me ds-card"><summary>${ui.photo()}<span class="ds-who"><span class="x-name">${ui.esc(ui.name)}</span><small class="x-bytes" title="The Bytes you have earned">${icon("bytes", 16)}<b>0 Bytes</b></small></span>${icon("open", 16)}</summary><div>${ui.account()}</div></details>`;
export const onPage = wireMe;
export { onPath } from "./datastreak-path.js";

const bars = n => `<span class="rm-bar" aria-hidden="true">${Array.from({ length: n }, () => "<i></i>").join("")}</span>`;
export const landing = (ui, note) => `<main class="ds-land"><section class="ds-hello"><p class="ds-word">${LOGO}${ui.site}</p><h1>Learn data engineering. Keep the streak.</h1><p>Follow a roadmap one part at a time. Every lesson, test and project you finish earns Bytes, and your progress is there in any browser.</p>${ui.signIn(note)}</section>
<section class="ds-two">${ui.paths.map(p => `<div class="rm" style="--c:${p.color}"><div class="rm-head"><h2>${ui.esc(p.name)}</h2><p>${ui.esc(p.len)}</p>${bars(parseInt(p.len))}</div><div class="rm-body"><p>${ui.esc(p.about)}</p></div></div>`).join("")}</section><p class="tdp-small">${ui.privacy}</p></main>`;

export const home = ui => `<main class="tdp-main ds-home"><div id="ds-now"></div><h1 class="ds-h">Roadmaps</h1><div class="ds-two" id="ds-maps">${ui.paths.map(p => card(ui, p)).join("")}</div>${ui.status}</main>`;

function card(ui, p, s) {
  const mine = s && (s.started || ui.my.data.enrolled[p.id]), pct = s ? Math.round(s.done / s.total * 100) : 0;
  return `<section class="rm" style="--c:${p.color}"><div class="rm-head"><h2><a href="?p=${p.id}">${ui.esc(p.name)}</a></h2><p>${mine && s.next ? `${s.unit} ${s.next.n} of ${s.units.length}` : ui.esc(p.len)}</p>${s ? `<span class="rm-bar" aria-hidden="true">${s.units.map(u => `<i style="--p:${mine ? Math.round(u.done / u.total * 100) : 0}%"></i>`).join("")}</span>` : bars(parseInt(p.len))}</div>
<div class="rm-body">${mine ? `<div class="l-facts"><p><b>${pct}%</b> done</p><p><b>${size(s.bytes)}</b> earned</p></div>${s.next ? btn("play", "Continue" + hide(` ${ui.esc(p.name)}`), 'class="tb main"', ui.esc(s.next.href)) : btn("go", "Look back", 'class="tb"', "?p=" + p.id)}` : `<p>${ui.esc(p.about)}</p>${s ? btn("play", "Enroll", `class="tb main" data-enroll="${p.id}"`) : ""}`}</div></section>`;
}
export function onHome(ui) {
  const top = document.querySelector("#ds-now"), maps = document.querySelector("#ds-maps"); let all = null;
  const draw = now => {
    if (now) all = now;
    maps.innerHTML = ui.paths.map((p, i) => card(ui, p, all?.[i])).join("");
    // The next step of the roadmap opened last comes first on the page.
    const s = all?.find(x => x?.id === ui.last?.id && (x.started || ui.my.data.enrolled[x.id])) || all?.find(x => x && x.started), n = s?.next;
    top.innerHTML = n ? `<p class="ds-at" style="--c:${s.color}">${icon("roadmaps")}${ui.esc(s.name)}, ${s.unit.toLowerCase()} ${n.n}</p><p class="ds-next">${ui.esc(n.title)}</p><div class="n-row">${btn("play", s.started ? "Continue" : "Start", 'class="tb main big"', ui.esc(n.href))}${n.minutes ? `<span class="ds-min">${icon("clock")}${n.minutes} min</span>` : ""}<span class="ds-min">${icon("list")}${n.parts.filter(p => !p.ok).length} left ${s.unit === "Day" ? "in this day" : "this week"}</span></div>` : "";
  };
  maps.addEventListener("click", e => { const b = e.target.closest("[data-enroll]"); if (b) { ui.my.enroll(b.dataset.enroll); location.href = "?p=" + b.dataset.enroll; } });
  ui.progress(draw).then(draw).catch(() => { if (!all) maps.insertAdjacentHTML("beforebegin", `<p>Couldn't load your progress. Check your connection and reload the page.</p>`); });
}
