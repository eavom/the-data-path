// Focus: one thing at a time. The home page is a single colour field with the next step on it, and everything else waits in a dock.
const icon = d => `<svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${d}</svg>`;
const HOME = icon('<path d="M4 11 12 4l8 7v9h-5.5v-6h-5v6H4z"/>'), SEARCH = icon('<circle cx="11" cy="11" r="6.5"/><path d="m16 16 4.5 4.5"/>'), NOTES = icon('<path d="M5 3.5h14v11l-6 6H5z"/><path d="M19 14.5h-6v6"/>'), ME = icon('<circle cx="12" cy="8" r="4"/><path d="M4.5 20.5c1-4 4-6 7.5-6s6.500 2 7.500 6"/>');

export const header = ui => `<nav class="f-dock" aria-label="Site">${[["", "./", HOME, "Home"], ["search", "?p=search", SEARCH, "Search"], ["notes", "?p=notes", NOTES, "Notes"]].map(([p, href, i, t]) => `<a href="${href}"${(ui.page || "") === p ? ' aria-current="page"' : ""}>${i}<span>${t}</span></a>`).join("")}
<details class="f-me"><summary>${ui.photo() || ME}<span>You</span></summary><div><b>${ui.esc(ui.name)}</b>${ui.devSwitch()}${ui.signOut}</div></details></nav>`;

export const landing = (ui, note) => `<main class="f-land"><div><h1>Learn data engineering, one step at a time.</h1><p>The Data Path always shows you the next thing to do. Finish it, and the next one is waiting.</p>${ui.signIn(note)}</div>
<ul>${ui.paths.map(p => `<li class="f-${p.id}"><b>${parseInt(p.len)}</b><h2>${ui.esc(p.name)}</h2><p>${ui.esc(p.about)}</p></li>`).join("")}</ul><p class="f-small">${ui.privacy}</p></main>`;

const time = m => m ? m >= 60 ? `${+(m / 60).toFixed(1)} h` : m + " min" : "";
const KIND = { step: "Lesson", practice: "Practice", project: "Project", test: "Test", session: "Session" };
function panel(ui, p, s, open) {
  if (!s) return `<section class="f-panel f-${p.id}"${open ? " data-open" : ""}><h2 class="f-name">${ui.esc(p.name)}</h2>${open ? `<a class="f-go" href="?p=${p.id}">Open the path</a>` : ""}</section>`;
  const n = s.next, left = n ? n.parts.filter(x => !x.ok).length : 0;
  const swap = `<button type="button" class="f-swap" data-swap="${p.id}"><span class="f-name">${ui.esc(p.name)}</span><b>${n ? n.n : "✓"}</b><span class="f-to">${n ? `${s.unit} ${n.n} of ${s.units.length}` : "Finished"}</span></button>`;
  if (!open) return `<section class="f-panel f-${p.id}" aria-label="${ui.esc(p.name)}">${swap}</section>`;
  if (!n) return `<section class="f-panel f-${p.id}" data-open><h2 class="f-name">${ui.esc(p.name)}</h2><div class="f-num" aria-hidden="true">✓</div><div class="f-next"><h1>You finished the whole path.</h1><a class="f-go" href="?p=${p.id}">Look back</a></div></section>`;
  return `<section class="f-panel f-${p.id}" data-open><h2 class="f-name">${ui.esc(p.name)}</h2>
<div class="f-num"><span>${s.unit}</span>${n.n}</div>
<div class="f-next"><p>${s.started ? "Next up" : "Start here"} · ${KIND[n.kind]}${n.minutes ? " · " + time(n.minutes) : ""}</p><h1>${ui.esc(n.title)}</h1><a class="f-go" href="${ui.esc(n.href)}">${s.started ? "Continue" : "Start"}</a></div>
<div class="f-foot"><ol class="f-parts" aria-label="${s.unit} ${n.n}">${n.parts.map(x => `<li class="${x.ok ? "ok" : x.title === n.title ? "now" : ""}"><a href="${ui.esc(x.href)}" title="${ui.esc(x.title)}"><span>${ui.esc(x.title)}${x.ok ? ", done" : ""}</span></a></li>`).join("")}</ol>
<p>${left} ${left === 1 ? "part" : "parts"} left in ${s.unit.toLowerCase()} ${n.n} · <a href="?p=${p.id}">See the whole path</a></p></div></section>`;
}
export const home = ui => `<main class="f-home">${ui.paths.map(p => `<section class="f-panel f-${p.id}"${p === ui.last ? " data-open" : ""}><h2 class="f-name">${ui.esc(p.name)}</h2></section>`).join("")}</main><div class="f-data">${ui.account}</div>`;
export function onHome(ui) {
  const root = document.querySelector(".f-home"); let open = ui.last.id, all = null;
  const draw = now => { if (now) all = now; root.innerHTML = ui.paths.map((p, i) => panel(ui, p, all?.[i], p.id === open)).join(""); };
  root.addEventListener("click", e => { const b = e.target.closest("[data-swap]"); if (!b) return; open = b.dataset.swap; draw(); root.querySelector("[data-open] .f-go").focus({ preventScroll: true }); scrollTo(0, 0); });
  ui.progress(draw).then(draw).catch(() => { if (!all) draw([]); });
}
export function onPage() {
  const me = document.querySelector(".f-me");
  addEventListener("click", e => { if (me.open && !me.contains(e.target)) me.open = false; });
  addEventListener("keydown", e => { if (e.key === "Escape" && me.open) { me.open = false; me.querySelector("summary").focus(); } });
}

// Inside a path: the day's parts as a strip across the top, and the path's own sections behind one button.
export function onPath(ui, path, root, trail) {
  const strip = document.createElement("div"), tabs = root.querySelector("#tabs"); strip.className = "f-strip f-" + path.id; root.prepend(strip); root.classList.add("f-" + path.id);
  const draw = () => {
    const t = trail(); if (!t) return;
    const u = t.at?.u ?? (t.next ? t.next.n - 1 : t.all.length - 1), day = t.all[u];
    // The journal's front page belongs to today; any other view gets the page to itself.
    root.classList.toggle("f-inner", !/^(|#map|#path)$/.test(location.hash));
    const name = tabs.querySelector("[aria-current=page]")?.textContent || "Sections";
    strip.innerHTML = `<a class="f-unit" href="${ui.esc(t.units[u].href)}"><small>${t.unit}</small><b>${day.n}</b></a><ol class="f-parts" aria-label="${t.unit} ${day.n}">${day.parts.map((x, k) => `<li class="${x.ok ? "ok" : ""}"><a href="${ui.esc(x.href)}" title="${ui.esc(x.title)}"${t.at?.u === u && t.at.k === k ? ' aria-current="step"' : ""}><span>${ui.esc(x.title)}${x.ok ? ", done" : ""}</span></a></li>`).join("")}</ol><button type="button" class="f-more" aria-expanded="${tabs.classList.contains("f-open")}" aria-controls="tabs">${ui.esc(name)}<svg viewBox="0 0 12 8" width="12" height="8" aria-hidden="true"><path d="m1 1 5 5 5-5" fill="none" stroke="currentColor" stroke-width="2"/></svg></button>`;
  };
  const show = on => { tabs.classList.toggle("f-open", on); strip.querySelector(".f-more")?.setAttribute("aria-expanded", on); };
  strip.addEventListener("click", e => { if (e.target.closest(".f-more")) { e.stopPropagation(); show(!tabs.classList.contains("f-open")); } });
  addEventListener("click", e => { if (!strip.contains(e.target)) show(false); if (root.contains(e.target)) setTimeout(draw, 60); });
  addEventListener("keydown", e => { if (e.key === "Escape" && tabs.classList.contains("f-open")) { show(false); strip.querySelector(".f-more").focus(); } });
  // The banner is gone here, so a page's top is the very top.
  const top = () => { if (scrollY < 160) scrollTo(0, 0); };
  addEventListener("hashchange", () => { show(false); top(); setTimeout(draw, 0); }); draw(); top();
}
