// Skyline: each path is a city at dusk. A stage is a building, a day or week is a floor, and every finished part lights a window.
const hide = t => `<span class="k-hide">${t}</span>`;
export const header = (ui, here) => {
  const link = (href, t, on, c = "") => `<a href="${href}"${c}${on ? ' aria-current="page"' : ""}>${ui.esc(t)}</a>`;
  return `<a class="k-brand" href="./"><svg viewBox="0 0 26 24" width="26" height="24" aria-hidden="true"><path d="M1 23V11h7v12M9 23V2h8v21M18 23V8h7v15z" fill="currentColor"/><path d="M11.500 6h3M11.500 10h3M20.500 12h2.500M3.500 15H6" stroke="#ffd25e" stroke-width="2.200"/></svg>The Data Path</a>
<nav aria-label="Site">${ui.paths.map(p => link("?p=" + p.id, p.name, here === p.name, ' class="k-wide"')).join("")}${link("?p=search", "Search", ui.page === "search")}${link("?p=notes", "Notes", ui.page === "notes")}</nav>
<details class="k-me"><summary aria-label="${ui.esc(ui.name)}">${ui.photo() || `<b>${ui.esc(ui.name[0])}</b>`}</summary><div><span>${ui.esc(ui.name)}</span>${ui.devSwitch()}${ui.signOut}</div></details>`;
};

// Neighbours far away: plain shapes, always the same.
const far = `<svg class="k-far" viewBox="0 0 1200 200" preserveAspectRatio="none" aria-hidden="true"><path d="M0 200V${Array.from({ length: 34 }, (_, i) => `${Math.round(92 + 58 * Math.sin(i * 2.3) + 26 * Math.sin(i * 5.1))}H${Math.round((i + 1) * 1200 / 34)}`).join("V")}V200z"/></svg>`;
const windows = (done, total) => Array.from({ length: total }, (_, i) => `<i${i < done ? ' class="on"' : ""}></i>`).join("");
const stagesOf = s => s.units.reduce((all, u) => { const last = all[all.length - 1]; last && last.name === u.topic ? last.units.push(u) : all.push({ name: u.topic || s.name, units: [u] }); return all; }, []);

export const landing = (ui, note) => {
  const made = [[5, 4], [8, 5], [3, 5], [6, 4], [9, 5], [4, 6], [7, 4], [10, 5], [5, 5]];
  return `<main class="k-scene k-land"><div class="k-say"><h1>Learn data engineering. Light up the city.</h1><p>Every lesson you finish turns on a window. Two paths, two cities, and your progress in any browser.</p>${ui.signIn(note)}</div>
${far}<div class="k-city" aria-hidden="true">${made.map(([f, w], b) => `<div class="k-block r${b % 4}"><div class="k-tower">${Array.from({ length: f }, (_, i) => `<span class="k-floor">${Array.from({ length: w }, (_, j) => `<i${(b * 7 + i * 5 + j * 3) % 11 < 9 - b ? ' class="on"' : ""}></i>`).join("")}</span>`).join("")}</div></div>`).join("")}</div>
<div class="k-street"><ul>${ui.paths.map(p => `<li><h2>${ui.esc(p.name)}</h2><p><b>${ui.esc(p.len)}.</b> ${ui.esc(p.about)}</p></li>`).join("")}</ul><p>${ui.privacy}</p></div></main>`;
};

export const home = ui => `<main class="k-home"><div class="k-scene"><div class="k-switch" role="group" aria-label="City">${ui.paths.map(p => `<button type="button" data-city="${p.id}">${ui.esc(p.name)}</button>`).join("")}</div><div class="k-say" aria-live="polite"></div>${far}<div class="k-city"></div></div><div class="k-under">${ui.account}</div></main>`;

export function onHome(ui) {
  const root = document.querySelector(".k-home"), say = root.querySelector(".k-say"), city = root.querySelector(".k-city"); let open = ui.last.id, all = null;
  const draw = now => {
    if (now) all = now; const s = all?.[ui.paths.findIndex(p => p.id === open)];
    root.querySelectorAll("[data-city]").forEach(b => b.setAttribute("aria-pressed", b.dataset.city === open));
    if (!s) { if (all) { say.innerHTML = `<h1>The city couldn't load.</h1><a class="k-go" href="?p=${open}">Open the path</a>`; city.innerHTML = ""; } return; }
    const n = s.next, u = s.unit.toLowerCase(), left = n ? n.parts.filter(p => !p.ok).length : 0;
    say.innerHTML = n ? `<p>${s.unit} ${n.n} of ${s.units.length}</p><h1>${ui.esc(n.title)}</h1><a class="k-go" href="${ui.esc(n.href)}">${s.started ? "Continue" : "Start"}</a><p class="k-left">${left} ${left === 1 ? "window" : "windows"} still dark on this floor</p>` : `<h1>The whole city is lit. You finished the path.</h1><a class="k-go" href="?p=${s.id}">Look back</a>`;
    const stages = stagesOf(s), tall = Math.max(...stages.map(g => g.units.length)); city.style.setProperty("--tall", tall); city.style.setProperty("--wide", Math.max(...s.units.map(x => x.total)));
    city.innerHTML = stages.map((g, b) => `<section class="k-block r${b % 4}${g.units.some(x => x.n === n?.n) ? " here" : ""}" style="--w:${Math.max(...g.units.map(x => x.total))}"><div class="k-tower">${[...g.units].reverse().map(x => `<a class="k-floor${x.n === n?.n ? " now" : ""}" href="${x.href}" title="${s.unit} ${x.n}: ${ui.esc(x.title)}"><b>${hide(s.unit + " ")}${x.n}</b>${windows(x.done, x.total)}${hide(`${ui.esc(x.title)}, ${x.done} of ${x.total} done`)}</a>`).join("")}</div><h2>${ui.esc(g.name)}</h2></section>`).join("");
    const here = city.querySelector(".here"); if (here) city.scrollLeft = here.offsetLeft - city.clientWidth / 2 + here.offsetWidth / 2;
  };
  root.addEventListener("click", e => { const b = e.target.closest("[data-city]"); if (b) { open = b.dataset.city; draw(); } });
  ui.progress(draw).then(draw).catch(() => { if (!all) draw([]); });
}
export function onPage() {
  const me = document.querySelector(".k-me");
  addEventListener("click", e => { if (me.open && !me.contains(e.target)) me.open = false; });
  addEventListener("keydown", e => { if (e.key === "Escape" && me.open) { me.open = false; me.querySelector("summary").focus(); } });
}

// Inside a path: the building the reader is in stands beside the page, with the current floor opened up.
export function onPath(ui, path, root, trail) {
  const side = document.createElement("aside"); side.className = "k-side"; root.querySelector("#tabs").after(side);
  const draw = () => {
    const t = trail(); if (!t) return;
    root.classList.toggle("k-inner", !/^(|#map|#path)$/.test(location.hash));
    const u = t.at?.u ?? (t.next ? t.next.n - 1 : t.all.length - 1), k = t.at?.k ?? -1, g = stagesOf(t).find(x => x.units.some(y => y.n === u + 1));
    side.setAttribute("aria-label", g.name);
    side.innerHTML = `<div class="k-tower">${[...g.units].reverse().map(x => x.n !== u + 1 ? `<a class="k-floor" href="${x.href}" title="${ui.esc(x.title)}"><b>${hide(t.unit + " ")}${x.n}</b>${windows(x.done, x.total)}</a>`
      : `<div class="k-open"><a href="${x.href}">${t.unit} ${x.n}</a><ol>${t.all[u].parts.map((p, i) => `<li class="${p.ok ? "on" : ""}"><a href="${ui.esc(p.href)}"${i === k ? ' aria-current="step"' : ""}><i aria-hidden="true"></i>${ui.esc(p.title)}${p.ok ? hide(", done") : ""}</a></li>`).join("")}</ol></div>`).join("")}</div><p>${ui.esc(g.name)}</p>`;
    side.querySelector("[aria-current]")?.scrollIntoView({ block: "nearest", inline: "center" });
  };
  const top = () => { if (scrollY < 200) scrollTo(0, 0); root.querySelector("#tabs [aria-current=page]")?.scrollIntoView({ block: "nearest", inline: "center" }); };
  root.addEventListener("click", () => setTimeout(draw, 60));
  addEventListener("hashchange", () => { top(); setTimeout(draw, 0); }); draw(); top();
}
