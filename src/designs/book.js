// Book: an open book on a desk. The left page is what to do now, the right page lists a stage's days or weeks, and coloured tabs down the edge turn to any part.
const hide = t => `<span class="b-hide">${t}</span>`;
export const header = (ui, here) => {
  const link = (href, t, on, c = "") => `<a href="${href}"${c}${on ? ' aria-current="page"' : ""}>${ui.esc(t)}</a>`;
  return `<a class="b-brand" href="./">The Data Path</a><nav aria-label="Site">${ui.paths.map(p => link("?p=" + p.id, p.name, here === p.name, ' class="b-wide"')).join("")}${link("?p=search", "Search", ui.page === "search")}${link("?p=notes", "Notes", ui.page === "notes")}</nav>
<details class="b-me"><summary aria-label="${ui.esc(ui.name)}">${ui.photo() || `<b>${ui.esc(ui.name[0])}</b>`}</summary><div><span>${ui.esc(ui.name)}</span>${ui.devSwitch()}${ui.signOut}</div></details>`;
};
const chapters = s => s.units.reduce((all, u) => { const last = all[all.length - 1]; last && last.name === u.topic ? last.units.push(u) : all.push({ name: u.topic || s.name, units: [u] }); return all; }, []);

export const landing = (ui, note) => `<main class="b-land"><div class="b-book"><section class="b-page"><h1>The Data Path</h1><p class="b-big">A study book for data engineers that remembers your page.</p><p>Read a little every day, practise in the margins, and take a short test. Open it in any browser and it falls open where you stopped.</p>${ui.signIn(note)}</section>
<section class="b-page"><h2>Contents</h2>${ui.paths.map(p => `<div class="b-part"><h3>${ui.esc(p.name)}</h3><b>${ui.esc(p.len)}</b><p>${ui.esc(p.about)}</p></div>`).join("")}<p class="b-small">${ui.privacy}</p></section></div></main>`;

export const home = ui => `<main class="b-home"><div class="b-book"><section class="b-page b-left"><div class="b-pick" role="group" aria-label="Book">${ui.paths.map(p => `<button type="button" data-book="${p.id}">${ui.esc(p.name)}</button>`).join("")}</div><div class="b-now"></div></section><section class="b-page b-right" aria-live="polite"></section><nav class="b-tabs" aria-label="Chapters"></nav></div><div class="b-under">${ui.account}</div></main>`;

export function onHome(ui) {
  const root = document.querySelector(".b-home"), book = root.querySelector(".b-book"), now = root.querySelector(".b-now"), right = root.querySelector(".b-right"), tabs = root.querySelector(".b-tabs"); let open = ui.last.id, at = 0, moved = false, all = null;
  const summary = () => all?.[ui.paths.findIndex(p => p.id === open)];
  function page() {
    const s = summary(), g = chapters(s)[at];
    tabs.querySelectorAll("button").forEach((b, i) => b.setAttribute("aria-pressed", i === at));
    right.innerHTML = `<h2>${ui.esc(g.name)}</h2><ol class="b-list">${g.units.map(u => `<li class="${u.n === s.next?.n ? "now" : u.done === u.total ? "ok" : ""}"><a href="${u.href}"><b>${hide(s.unit + " ")}${u.n}</b><span>${ui.esc(u.title)}</span><i></i><small>${u.done === u.total ? "Done" : u.done ? `${u.done} of ${u.total}` : `${u.total} parts`}</small></a></li>`).join("")}</ol><p class="b-foot">${at + 1}</p>`;
  }
  const draw = fresh => {
    if (fresh) all = fresh; const s = summary();
    root.querySelectorAll("[data-book]").forEach(b => b.setAttribute("aria-pressed", b.dataset.book === open));
    if (!s) { if (all) { now.innerHTML = `<h1>The book couldn't load.</h1><a class="b-go" href="?p=${open}">Open the path</a>`; right.innerHTML = tabs.innerHTML = ""; } return; }
    const list = chapters(s), n = s.next; if (!moved) at = n ? Math.max(0, list.findIndex(g => g.units.some(u => u.n === n.n))) : list.length - 1;
    now.innerHTML = n ? `<p class="b-where">${s.unit} ${n.n}</p><h1>${ui.esc(n.title)}</h1><a class="b-go" href="${ui.esc(n.href)}">${s.started ? "Continue reading" : "Start reading"}</a><ol class="b-parts">${n.parts.map(p => `<li class="${p.ok ? "ok" : p.href === n.href ? "now" : ""}"><a href="${ui.esc(p.href)}">${ui.esc(p.title)}${p.ok ? hide(", done") : ""}</a></li>`).join("")}</ol>` : `<h1>You read it cover to cover.</h1><a class="b-go" href="?p=${s.id}">Look back</a>`;
    tabs.innerHTML = list.map((g, i) => `<button type="button" data-tab="${i}" style="--i:${i}" class="t${i % 6}">${ui.esc(g.name)}</button>`).join(""); page();
  };
  // A leaf turns over the page that changes.
  function turn(back) {
    if (matchMedia("(prefers-reduced-motion:reduce),(max-width:900px)").matches) return;
    book.querySelector(".b-leaf")?.remove(); const leaf = document.createElement("div"); leaf.className = "b-leaf" + (back ? " back" : ""); leaf.setAttribute("aria-hidden", "true"); book.append(leaf); leaf.addEventListener("animationend", () => leaf.remove());
  }
  root.addEventListener("click", e => {
    const b = e.target.closest("[data-book]"), t = e.target.closest("[data-tab]");
    if (b && b.dataset.book !== open) { open = b.dataset.book; moved = false; draw(); turn(false); }
    if (t && +t.dataset.tab !== at) { const back = +t.dataset.tab < at; at = +t.dataset.tab; moved = true; turn(back); page(); if (innerWidth <= 900) right.scrollIntoView({ block: "nearest" }); }
  });
  ui.progress(draw).then(draw).catch(() => { if (!all) draw([]); });
}
export function onPage() {
  const me = document.querySelector(".b-me");
  addEventListener("click", e => { if (me.open && !me.contains(e.target)) me.open = false; });
  addEventListener("keydown", e => { if (e.key === "Escape" && me.open) { me.open = false; me.querySelector("summary").focus(); } });
}

// Inside a path: one long page. Its sections are the edge tabs, and the day's contents are written in the margin.
export function onPath(ui, path, root, trail) {
  const margin = document.createElement("aside"), wide = matchMedia("(min-width:1101px)"); margin.className = "b-margin"; root.prepend(margin);
  [...root.querySelectorAll("#tabs a")].forEach((a, i) => a.classList.add("t" + i % 6));
  const draw = () => {
    const t = trail(); if (!t) return;
    root.classList.toggle("b-inner", !/^(|#map|#path)$/.test(location.hash));
    const u = t.at?.u ?? (t.next ? t.next.n - 1 : t.all.length - 1), k = t.at?.k ?? -1, day = t.all[u], was = margin.querySelector("details")?.open, to = (i, d) => t.units[i] ? `<a href="${t.units[i].href}">${d < 0 ? "‹ " : ""}${t.unit} ${i + 1}${d > 0 ? " ›" : ""}</a>` : "<span></span>";
    margin.setAttribute("aria-label", `${t.unit} ${day.n}`);
    margin.innerHTML = `<details${wide.matches || was ? " open" : ""}><summary>${t.unit} ${day.n}<small>${day.parts.filter(p => p.ok).length} of ${day.parts.length} done</small></summary><ol class="b-parts">${day.parts.map((p, i) => `<li class="${p.ok ? "ok" : ""}"><a href="${ui.esc(p.href)}"${i === k ? ' aria-current="step"' : ""}>${ui.esc(p.title)}${p.ok ? hide(", done") : ""}</a></li>`).join("")}</ol><p>${to(u - 1, -1)}${to(u + 1, 1)}</p></details>`;
  };
  const top = () => { if (scrollY < 200) scrollTo(0, 0); root.querySelector("#tabs [aria-current=page]")?.scrollIntoView({ block: "nearest", inline: "center" }); };
  wide.addEventListener("change", draw);
  root.addEventListener("click", e => { if (!margin.contains(e.target)) setTimeout(draw, 60); });
  addEventListener("hashchange", () => { if (!wide.matches && margin.firstChild) margin.firstChild.open = false; top(); setTimeout(draw, 0); }); draw(); top();
}
