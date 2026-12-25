// Workbook: the site as a spreadsheet. A menu and a formula bar on top (type to go anywhere), sheets along the bottom,
// and on the home page one cell per day or week that fills in as the reader finishes it.
const GRID = '<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path d="M3 5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" fill="currentColor"/><path d="M3.500 9.500h17M3.500 15h17M9.500 4v16.500" stroke="var(--chrome)" stroke-width="1.700"/></svg>';
const letter = i => String.fromCharCode(65 + i);
const hide = t => `<span class="w-hide">${t}</span>`;

const formula = (name, text) => `<div class="w-fx"><output class="w-ref">${name}</output><i aria-hidden="true">fx</i><input id="w-go" type="search" role="combobox" aria-expanded="false" aria-controls="w-list" aria-autocomplete="list" aria-label="Go to a day, a topic or a note" autocomplete="off" spellcheck="false" placeholder="${text}"><kbd aria-hidden="true">/</kbd><ul id="w-list" role="listbox" aria-label="Places" hidden></ul></div>`;
export const header = (ui, here) => {
  const link = (href, t, on, c = "") => `<a href="${href}"${c}${on ? ' aria-current="page"' : ""}>${ui.esc(t)}</a>`;
  return `<div class="w-menu"><a class="w-brand" href="./">${GRID}<b>The Data Path</b></a><nav aria-label="Site">${link("./", "Home", !ui.page)}${ui.paths.map(p => link("?p=" + p.id, p.name, here === p.name, ' class="w-wide"')).join("")}${link("?p=notes", "Notes", ui.page === "notes")}${link("?p=search", "Search", ui.page === "search")}</nav>
<details class="w-me"><summary>${ui.photo()}<span>${ui.esc(ui.name)}</span></summary><div>${ui.devSwitch()}${ui.signOut}</div></details></div>${formula("A1", "Type a day, a topic or a note to go there")}`;
};

export const landing = (ui, note) => `<main class="w-land"><div class="w-fx" aria-hidden="true"><span class="w-ref">B2</span><i>fx</i><span>=LEARN("data engineering")</span></div>
<table class="w-sheet" role="presentation"><tr class="w-cols" aria-hidden="true"><th></th><th>A</th><th>B</th><th>C</th></tr>
<tr class="w-hero"><th aria-hidden="true">1</th><td colspan="3"><h1>Learn data engineering, one cell at a time.</h1><p>Every study day is a cell. Do the work and it fills in. Your sheet follows you to any browser.</p></td></tr>
<tr><th aria-hidden="true">2</th><td class="w-sel w-in" colspan="3">${ui.signIn(note)}</td></tr>
<tr class="w-head"><th aria-hidden="true">3</th><td>Path</td><td>Length</td><td>What it covers</td></tr>
${ui.paths.map((p, i) => `<tr><th aria-hidden="true">${i + 4}</th><td><h2>${ui.esc(p.name)}</h2></td><td><b>${ui.esc(p.len)}</b></td><td>${ui.esc(p.about)}</td></tr>`).join("")}
<tr class="w-last"><th aria-hidden="true">6</th><td colspan="3">${ui.privacy}</td></tr></table></main>`;

export const home = ui => `<main class="w-home"><div class="w-scroll"><table class="w-sheet"><tr class="w-hero"><td><p role="status">Loading your sheet…</p></td></tr></table></div><div class="w-under">${ui.account}</div></main>
<nav class="w-tabs" aria-label="Sheets">${ui.paths.map(p => `<button type="button" data-sheet="${p.id}" aria-pressed="${p === ui.last}">${ui.esc(p.name)}</button>`).join("")}<span></span></nav>`;

const pct = (a, b) => b ? Math.round(a / b * 100) : 0;
export function onHome(ui) {
  const root = document.querySelector(".w-home"), tabs = document.querySelector(".w-tabs"), ref = document.querySelector(".w-ref"), go = document.querySelector("#w-go");
  let open = ui.last.id, all = null, narrow = null;
  function sheet(s) {
    const phone = root.clientWidth < 760, u = s.unit, stages = [];
    for (const x of s.units) { const last = stages[stages.length - 1]; last && last.name === x.topic ? last.units.push(x) : stages.push({ name: x.topic || "", units: [x] }); }
    const lead = phone ? 0 : 2, cells = phone ? 4 : Math.max(...stages.map(g => g.units.length)), cols = lead + cells; let r = 0;
    const row = (html, c = "") => `<tr${c ? ` class="${c}"` : ""}><th scope="row" aria-hidden="true">${++r}</th>${html}</tr>`;
    const bar = g => { const d = g.units.reduce((n, x) => n + x.done, 0), t = g.units.reduce((n, x) => n + x.total, 0), p = pct(d, t); return `<span class="w-bar" style="--p:${p}%"><b>${p}%</b></span>`; };
    const cell = (x, c) => x ? `<td class="w-day ${s.next && x.n === s.next.n ? "now" : x.done === x.total ? "ok" : x.done ? "part" : ""}"><a href="${x.href}" data-ref="${letter(c)}${r + 1}" data-fx="${ui.esc(`${u} ${x.n}: ${x.title}`)}"><b>${hide(u + " ")}${x.n}</b><span>${ui.esc(x.title)}</span>${hide(`${x.done} of ${x.total} done`)}</a></td>` : `<td></td>`;
    const n = s.next, left = n ? n.parts.filter(p => !p.ok).length : 0;
    const top = n ? `<p>${u} ${n.n} of ${s.units.length}</p><h1>${ui.esc(n.title)}</h1><p>${left} ${left === 1 ? "part" : "parts"} left in ${u.toLowerCase()} ${n.n}${n.minutes ? `, this one takes ${n.minutes} min` : ""}</p>` : `<p>${s.units.length} of ${s.units.length} ${u.toLowerCase()}s</p><h1>The sheet is full. You finished the path.</h1>`;
    let html = `<tr class="w-cols" aria-hidden="true"><th></th>${Array.from({ length: cols }, (_, i) => `<th>${letter(i)}</th>`).join("")}</tr>`;
    html += row(`<td colspan="${cols}"><div>${top}</div><a class="w-open" href="${n ? ui.esc(n.href) : "?p=" + s.id}" data-ref="A1" data-fx="${ui.esc(n ? n.title : s.name)}">${n ? s.started ? "Continue" : "Start" : "Look back"}</a></td>`, "w-hero");
    if (!phone) html += row(`<td>Stage</td><td>Done</td><td colspan="${cells}">${u}s</td>`, "w-head");
    for (const g of stages) {
      if (phone) {
        html += row(`<td colspan="3">${ui.esc(g.name)}</td><td>${bar(g)}</td>`, "w-head");
        for (let i = 0; i < g.units.length; i += cells) html += row(Array.from({ length: cells }, (_, c) => cell(g.units[i + c], c)).join(""));
      } else html += row(`<td class="w-stage">${ui.esc(g.name)}</td><td>${bar(g)}</td>${Array.from({ length: cells }, (_, c) => cell(g.units[c], c + lead)).join("")}`);
    }
    root.querySelector(".w-scroll").innerHTML = `<table class="w-sheet${phone ? " phone" : ""}" aria-label="${ui.esc(s.name)}">${html}</table>`;
    const whole = s.units.filter(x => x.done === x.total).length;
    tabs.lastElementChild.textContent = `${whole} of ${s.units.length} ${u.toLowerCase()}s full · ${pct(s.done, s.total)}% done`;
    select(root.querySelector(".w-open"));
  }
  function select(a) {
    root.querySelector(".w-sel")?.classList.remove("w-sel"); a.closest("td").classList.add("w-sel");
    ref.textContent = a.dataset.ref; go.placeholder = `=OPEN("${a.dataset.fx}")`;
  }
  const draw = now => {
    if (now) all = now; const s = all?.[ui.paths.findIndex(p => p.id === open)]; narrow = root.clientWidth < 760;
    tabs.querySelectorAll("button").forEach(b => b.setAttribute("aria-pressed", b.dataset.sheet === open));
    if (s) return sheet(s);
    if (all) root.querySelector(".w-scroll").innerHTML = `<table class="w-sheet"><tr class="w-hero"><td><div><h1>The sheet couldn't load.</h1><p>You can still open the path.</p></div><a class="w-open" href="?p=${open}">Open the path</a></td></tr></table>`;
  };
  root.addEventListener("mouseover", e => { const a = e.target.closest("[data-ref]"); if (a) select(a); });
  root.addEventListener("focusin", e => { const a = e.target.closest("[data-ref]"); if (a) select(a); });
  // The arrow keys move between cells, as in any sheet.
  addEventListener("keydown", e => {
    const way = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
    if (!way || e.altKey || e.ctrlKey || e.metaKey || /^(INPUT|SELECT|TEXTAREA)$/.test(document.activeElement.tagName)) return;
    const from = root.querySelector(".w-sel [data-ref]"); if (!from) return;
    const mid = a => { const b = a.closest("td").getBoundingClientRect(); return [a.dataset.ref === "A1" ? b.left + 200 : b.left + b.width / 2, b.top + b.height / 2]; }, [x, y] = mid(from);
    let best = null, far = Infinity;
    for (const a of root.querySelectorAll("[data-ref]")) { const [u, v] = mid(a), along = (u - x) * way[0] + (v - y) * way[1], off = Math.abs((u - x) * way[1]) + Math.abs((v - y) * way[0]); if (a === from || along < 8 || way[0] && off > 8) continue; const d = along + off * 1.500; if (d < far) { far = d; best = a; } }
    if (best) { e.preventDefault(); best.focus({ preventScroll: true }); best.scrollIntoView({ block: "nearest", inline: "nearest" }); }
  });
  tabs.addEventListener("click", e => { const b = e.target.closest("[data-sheet]"); if (b) { open = b.dataset.sheet; draw(); scrollTo(0, 0); } });
  new ResizeObserver(() => { if (all && narrow !== root.clientWidth < 760) draw(); }).observe(root);
  ui.progress(draw).then(draw).catch(() => { if (!all) draw([]); });
}

// The formula bar: finds days, lessons, words, links and notes, and goes there.
export function onPage(ui) {
  const me = document.querySelector(".w-me"), go = document.querySelector("#w-go"), list = document.querySelector("#w-list");
  let data = null, asked = null, hits = [], at = 0;
  const load = () => asked ??= ui.search().then(d => { data = d; draw(); }).catch(() => { asked = null; list.innerHTML = '<li class="w-note">The list couldn\'t load. Check your connection.</li>'; });
  const jump = q => { const m = q.match(/^(d(?:ay)?|w(?:eek)?)\s*(\d+)$/i); if (!m) return []; const day = /^d/i.test(m[1]), n = +m[2]; return n >= 1 && n <= (day ? 30 : 48) ? [{ title: `${day ? "Day" : "Week"} ${n}`, place: ui.paths[day ? 0 : 1].name, href: day ? `?p=beginner#day-${n}` : `?p=roadmap#week-${n}` }] : []; };
  const close = () => { list.hidden = true; go.setAttribute("aria-expanded", "false"); go.removeAttribute("aria-activedescendant"); };
  function draw() {
    const q = go.value.trim(); if (!q || document.activeElement !== go) return close();
    hits = jump(q); if (data) hits = [...hits, ...ui.find(data.items, { q, match: "all", title: false, src: [], kind: [], topic: "", from: 0, to: 0, tags: [] }).found.slice(0, 8 - hits.length)];
    if (data) hits.push({ title: `Search everywhere for "${q}"`, place: "", href: "?p=search#q=" + encodeURIComponent(q) });
    at = 0; list.hidden = false; go.setAttribute("aria-expanded", "true");
    list.innerHTML = hits.map((h, i) => `<li role="option" id="w-o${i}"><a tabindex="-1" href="${ui.esc(h.href)}"><b>${ui.esc(h.title)}</b><span>${ui.esc(h.place)}</span></a></li>`).join("") + (data ? "" : '<li class="w-note">Loading…</li>'); mark();
  }
  const mark = () => { list.querySelectorAll("[role=option]").forEach((l, i) => { l.setAttribute("aria-selected", i === at); if (i === at) { go.setAttribute("aria-activedescendant", l.id); l.scrollIntoView({ block: "nearest" }); } }); };
  go.addEventListener("focus", () => { load(); draw(); }); go.addEventListener("input", draw); go.addEventListener("blur", () => setTimeout(close, 180));
  go.addEventListener("keydown", e => {
    if (e.key === "Escape") { go.value = ""; close(); go.blur(); }
    if (/^Arrow(Up|Down)$/.test(e.key) && hits.length && !list.hidden) { e.preventDefault(); at = (at + (e.key === "ArrowDown" ? 1 : hits.length - 1)) % hits.length; mark(); }
    if (e.key === "Enter") { e.preventDefault(); const a = go.value.trim() ? list.querySelectorAll("a")[at] : document.querySelector(".w-home .w-sel a"); if (a) { a.click(); go.value = ""; close(); go.blur(); } }
  });
  list.addEventListener("click", () => { go.value = ""; close(); });
  addEventListener("keydown", e => { if ((e.key === "/" && !/^(INPUT|SELECT|TEXTAREA)$/.test(document.activeElement.tagName)) || (e.key.toLowerCase() === "k" && (e.ctrlKey || e.metaKey))) { e.preventDefault(); go.focus(); } if (e.key === "Escape" && me.open) me.open = false; });
  addEventListener("click", e => { if (me.open && !me.contains(e.target)) me.open = false; });
}

// Inside a path: its sections are the sheets, and the day or week is a frozen column of cells beside the page.
export function onPath(ui, path, root, trail) {
  const pane = document.createElement("aside"), ref = document.querySelector(".w-ref"), go = document.querySelector("#w-go"); pane.className = "w-pane"; root.prepend(pane);
  const draw = () => {
    const t = trail(); if (!t) return;
    root.classList.toggle("w-inner", !/^(|#map|#path)$/.test(location.hash));
    const u = t.at?.u ?? (t.next ? t.next.n - 1 : t.all.length - 1), day = t.all[u], k = t.at?.k ?? -1, part = day.parts[k], side = (i, s, d) => t.units[i] ? `<a class="w-step" href="${t.units[i].href}" aria-label="${t.unit} ${i + 1}">${d}</a>` : `<span class="w-step">${d}</span>`;
    pane.setAttribute("aria-label", `${t.unit} ${day.n}`);
    pane.innerHTML = `<div class="w-ph">${side(u - 1, 0, "‹")}<a href="${t.units[u].href}">${t.unit} ${day.n}</a>${side(u + 1, 0, "›")}</div><ol>${day.parts.map((p, i) => `<li class="${p.ok ? "ok" : ""}"><a href="${ui.esc(p.href)}"${i === k ? ' aria-current="step"' : ""}><i aria-hidden="true">${i + 1}</i><span>${ui.esc(p.title)}</span><b>${p.ok ? `✓${hide("done")}` : ""}</b></a></li>`).join("")}</ol>`;
    pane.querySelector("[aria-current]")?.scrollIntoView({ block: "nearest", inline: "center" });
    const tab = root.querySelector("#tabs [aria-current=page]");
    ref.textContent = t.at ? `${t.unit[0]}${day.n}${k >= 0 ? "." + (k + 1) : ""}` : "A1"; go.placeholder = `=OPEN("${part ? part.title : t.at ? `${t.unit} ${day.n}: ${t.units[u].title}` : tab ? tab.textContent : path.name}")`;
  };
  const top = () => { if (scrollY < 200) scrollTo(0, 0); root.querySelector("#tabs [aria-current=page]")?.scrollIntoView({ block: "nearest", inline: "nearest" }); };
  root.addEventListener("click", () => setTimeout(draw, 60));
  addEventListener("hashchange", () => { top(); setTimeout(draw, 0); }); draw(); top();
}
