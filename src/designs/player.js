// Player: the site as a music app. A stage is an album, a day or week is a track, and the play bar takes the reader to the next part from any page.
const hide = t => `<span class="p-hide">${t}</span>`;
const icon = (d, s = 24) => `<svg viewBox="0 0 24 24" width="${s}" height="${s}" aria-hidden="true" fill="currentColor">${d}</svg>`;
const PLAY = '<path d="M6.500 3.800v16.400a1 1 0 0 0 1.530.85l13-8.200a1 1 0 0 0 0-1.700l-13-8.200a1 1 0 0 0-1.530.85z"/>', PREV = '<path d="M5 4h2.800v16H5zM20 4.800v14.400L8.800 12z"/>', NEXT = '<path d="M16.200 4H19v16h-2.800zM4 4.800v14.400L15.200 12z"/>', LIST = '<path d="M3 5h13v2.400H3zM3 10.800h13v2.400H3zM3 16.600h8V19H3zM14.500 14.500 21 18l-6.500 3.500z"/>';

export const header = (ui, here) => {
  const link = (href, t, on, c = "") => `<a href="${href}"${c}${on ? ' aria-current="page"' : ""}>${ui.esc(t)}</a>`;
  return `<a class="p-brand" href="./"><i>${icon(PLAY, 15)}</i>The Data Path</a><nav aria-label="Site">${ui.paths.map(p => link("?p=" + p.id, p.name, here === p.name, ' class="p-wide"')).join("")}${link("?p=search", "Search", ui.page === "search")}${link("?p=notes", "Notes", ui.page === "notes")}</nav>
<details class="p-me"><summary aria-label="${ui.esc(ui.name)}">${ui.photo() || `<b>${ui.esc(ui.name[0])}</b>`}</summary><div><span>${ui.esc(ui.name)}</span>${ui.devSwitch()}${ui.signOut}</div></details>`;
};

// Sleeves: one flat drawing per stage, always the same.
const INKS = [["#f5005a", "#ffd9e6", "#1a0b12"], ["#0a4dff", "#ffd400", "#f4f1ea"], ["#00a37a", "#c8ffe9", "#07251d"], ["#ff8a00", "#331400", "#fff1dc"], ["#16161a", "#ff4b2b", "#f2f0ea"], ["#ffd400", "#d6002a", "#141414"], ["#7ad3ff", "#0c2340", "#ffffff"], ["#d6002a", "#ffb3c0", "#fff6ee"], ["#dcd6c8", "#0a4dff", "#16161a"], ["#0d3b3e", "#f7c548", "#e9fff9"]];
const ART = [
  (b, c) => `<circle cx="50" cy="50" r="38" fill="${b}"/><circle cx="50" cy="50" r="24" fill="${c}"/><circle cx="50" cy="50" r="9" fill="${b}"/>`,
  (b, c) => `<path d="M0 100V60h20V40h20V20h20V0h40v100z" fill="${b}"/><circle cx="24" cy="22" r="12" fill="${c}"/>`,
  (b, c) => `<path d="M0 0a50 50 0 0 0 50 50V0zM50 50a50 50 0 0 0 50 50V50zM50 0h50a50 50 0 0 1-50 50zM0 50h50a50 50 0 0 1-50 50z" fill="${b}"/><circle cx="50" cy="50" r="10" fill="${c}"/>`,
  (b, c) => [12, 28, 44, 60, 76].map((x, i) => `<rect x="${x}" y="${[44, 20, 58, 10, 34][i]}" width="11" height="${[34, 68, 22, 80, 48][i]}" rx="5.500" fill="${i === 3 ? c : b}"/>`).join(""),
  (b, c) => `<path d="M50 6 94 94H6z" fill="${b}"/><path d="M50 42 74 90H26z" fill="${c}"/>`,
  (b, c) => Array.from({ length: 25 }, (_, i) => `<circle cx="${14 + i % 5 * 18}" cy="${14 + Math.floor(i / 5) * 18}" r="${3 + (i * 7) % 6}" fill="${i % 6 ? b : c}"/>`).join(""),
  (b, c) => `<path d="M0 70q25-26 50 0t50 0v30H0z" fill="${b}"/><circle cx="68" cy="34" r="18" fill="${c}"/>`,
  (b, c) => `<path d="M8 8h40v40H8zM52 52h40v40H52z" fill="${b}"/><circle cx="72" cy="28" r="20" fill="${c}"/><circle cx="28" cy="72" r="20" fill="${c}"/>`,
  (b, c) => [40, 30, 20, 10].map((r, i) => `<path d="M${50 - r} 92V${54}a${r} ${r} 0 0 1 ${r * 2} 0v38z" fill="${i % 2 ? c : b}"/>`).join(""),
  (b, c) => `<path d="M0 0h100L0 100z" fill="${b}"/><circle cx="50" cy="50" r="22" fill="${c}"/>`,
];
const sleeve = (i, road) => { const k = (i + (road ? 4 : 0)) % 10, [a, b, c] = INKS[k]; return `<svg class="p-art" viewBox="0 0 100 100" aria-hidden="true"><path d="M0 0h100v100H0z" fill="${a}"/>${ART[(i * 3 + (road ? 1 : 0)) % 10](b, c)}</svg>`; };
const albumsOf = s => s.units.reduce((all, u) => { const last = all[all.length - 1]; last && last.name === u.topic ? last.units.push(u) : all.push({ name: u.topic || s.name, units: [u] }); return all; }, []);
const albumAt = (s, n) => { const all = albumsOf(s), i = Math.max(0, all.findIndex(a => a.units.some(u => u.n === n))); return [all[i], i]; };
const meter = (done, total) => `<span class="p-meter" style="--p:${total ? done / total * 100 : 0}%"></span>`;

export const landing = (ui, note) => `<main class="p-land"><div><h1>Press play on data engineering.</h1><p>Two playlists of daily lessons. Pick up at the exact part where you stopped, in any browser.</p>${ui.signIn(note)}</div>
<div class="p-wall" aria-hidden="true">${Array.from({ length: 16 }, (_, i) => `<i>${sleeve(i % 10, i > 7)}</i>`).join("")}</div>
<ul>${ui.paths.map(p => `<li><h2>${ui.esc(p.name)}</h2><b>${ui.esc(p.len)}</b><p>${ui.esc(p.about)}</p></li>`).join("")}</ul><p class="p-small">${ui.privacy}</p></main>`;

export const home = ui => `<main class="p-home"><div class="p-lists" role="group" aria-label="Playlist">${ui.paths.map(p => `<button type="button" data-list="${p.id}">${ui.esc(p.name)}</button>`).join("")}</div><div class="p-flow"></div><section class="p-album" aria-live="polite"></section>${ui.account}</main>`;

export function onHome(ui) {
  const root = document.querySelector(".p-home"), flow = root.querySelector(".p-flow"), album = root.querySelector(".p-album"); let open = ui.last.id, at = null, moved = false, all = null;
  const now = () => all?.[ui.paths.findIndex(p => p.id === open)];
  function place() {
    const s = now(), a = albumsOf(s)[at], u = s.unit.toLowerCase(), done = a.units.reduce((n, x) => n + x.done, 0), total = a.units.reduce((n, x) => n + x.total, 0);
    flow.querySelectorAll("button").forEach((b, i) => { b.style.setProperty("--d", i - at); b.style.setProperty("--a", Math.abs(i - at)); b.style.setProperty("--s", Math.sign(i - at)); b.setAttribute("aria-pressed", i === at); });
    album.innerHTML = `<h1>${ui.esc(a.name)}</h1><p>${a.units.length} ${u}${a.units.length > 1 ? "s" : ""} · ${total ? Math.round(done / total * 100) : 0}% done</p><ol>${a.units.map(x => `<li${x.n === s.next?.n ? ' class="now"' : x.done === x.total ? ' class="ok"' : ""}><a href="${x.href}"><b>${hide(s.unit + " ")}${x.n}</b><span>${ui.esc(x.title)}</span>${meter(x.done, x.total)}<small>${x.done === x.total ? "Done" : `${x.done} of ${x.total}`}</small></a></li>`).join("")}</ol>`;
  }
  const draw = fresh => {
    if (fresh) all = fresh; const s = now();
    root.querySelectorAll("[data-list]").forEach(b => b.setAttribute("aria-pressed", b.dataset.list === open));
    if (!s) { if (all) { flow.innerHTML = ""; album.innerHTML = `<h1>The playlist couldn't load.</h1><p><a href="?p=${open}">Open the path</a></p>`; } return; }
    const list = albumsOf(s); if (!moved) at = s.next ? albumAt(s, s.next.n)[1] : list.length - 1;
    flow.innerHTML = list.map((a, i) => `<button type="button" data-album="${i}">${sleeve(i, open === "roadmap")}${hide(ui.esc(a.name))}</button>`).join(""); place(); playbar(ui, s, null);
  };
  const move = to => { const n = flow.children.length; if (!n) return; moved = true; at = Math.max(0, Math.min(n - 1, to)); place(); };
  root.addEventListener("click", e => { const l = e.target.closest("[data-list]"), a = e.target.closest("[data-album]"); if (l) { open = l.dataset.list; moved = false; draw(); } if (a) move(+a.dataset.album); });
  addEventListener("keydown", e => { const w = { ArrowLeft: -1, ArrowRight: 1 }[e.key]; if (!w || e.altKey || e.ctrlKey || e.metaKey || /^(INPUT|SELECT|TEXTAREA)$/.test(document.activeElement.tagName)) return; e.preventDefault(); move(at + w); if (flow.contains(document.activeElement)) flow.children[at].focus({ preventScroll: true }); });
  let x0 = null; flow.addEventListener("touchstart", e => { x0 = e.touches[0].clientX; }, { passive: true });
  flow.addEventListener("touchend", e => { const d = e.changedTouches[0].clientX - x0; if (Math.abs(d) > 36) move(at + (d < 0 ? 1 : -1)); }, { passive: true });
  ui.progress(draw).then(draw).catch(() => { if (!all) draw([]); });
}

// The play bar. s: a path's progress; here: the part that's open, as { list, i }, or null where nothing is playing.
function playbar(ui, s, here) {
  let el = document.querySelector(".p-bar"); if (!el) { el = document.createElement("section"); el.className = "p-bar"; el.setAttribute("aria-label", "Play bar"); document.body.append(el); }
  document.documentElement.classList.add("p-playing");
  const n = s.next, part = here ? here.list[here.i] : n; if (!part) { el.innerHTML = `<p class="p-what"><b>You finished ${ui.esc(s.name)}.</b></p>`; return; }
  const list = here ? here.list : n.parts.map(p => ({ ...p, n: n.n })), i = here ? here.i : list.findIndex(p => !p.ok), [a, k] = albumAt(s, part.n), day = list.filter(p => p.n === part.n), same = here && n && part.href === n.href;
  const step = (p, d, t) => p ? `<a class="p-step" href="${ui.esc(p.href)}" aria-label="${t}: ${ui.esc(p.title)}" title="${ui.esc(p.title)}">${icon(d)}</a>` : `<span class="p-step">${icon(d)}</span>`;
  const was = el.querySelector("details")?.open;
  el.innerHTML = `<div class="p-line" style="--p:${s.done / s.total * 100}%"></div><a class="p-what" href="${ui.esc(part.href)}">${sleeve(k, s.id === "roadmap")}<span><small>${here ? "" : s.started ? "Up next · " : "Start here · "}${s.unit} ${part.n} · ${ui.esc(a.name)}</small><b>${ui.esc(part.title)}</b></span></a>
<div class="p-keys">${step(list[i - 1], PREV, "Previous")}${n ? `<a class="p-play${same ? " on" : ""}" href="${ui.esc(n.href)}" aria-label="${s.started ? "Continue" : "Start"}: ${ui.esc(n.title)}" title="${same ? "This is your next part" : ui.esc(n.title)}">${same ? '<i></i><i></i><i></i>' : icon(PLAY, 28)}</a>` : ""}${step(list[i + 1], NEXT, "Next")}</div>
<details class="p-queue"${was ? " open" : ""}><summary><span class="p-dots" aria-hidden="true">${day.map(p => `<i class="${p.ok ? "ok" : ""}${p === list[i] ? " at" : ""}"></i>`).join("")}</span>${day.filter(p => p.ok).length} of ${day.length}${icon(LIST, 22)}${hide("parts done. Show the queue")}</summary><div><h2>${s.unit} ${part.n}</h2><ol>${day.map(p => `<li class="${p.ok ? "ok" : ""}"><a href="${ui.esc(p.href)}"${p === list[i] ? ' aria-current="step"' : ""}><span>${ui.esc(p.title)}</span><small>${p.ok ? "Done" : p.minutes ? p.minutes + " min" : ""}</small></a></li>`).join("")}</ol></div></details>`;
}

export function onPage(ui) {
  const me = document.querySelector(".p-me");
  const shut = e => { for (const d of [me, document.querySelector(".p-queue")]) if (d?.open && (!e || !d.contains(e.target) || e.target.closest(".p-queue a"))) d.open = false; };
  addEventListener("click", shut); addEventListener("keydown", e => { if (e.key === "Escape") shut(); });
  if (ui.page === "notes" || ui.page === "search") { const draw = all => { const s = all[ui.paths.indexOf(ui.last)]; if (s) playbar(ui, s, null); }; ui.progress(draw).then(draw).catch(() => {}); }
}

// Inside a path: the album's sleeve heads the page, and the bar plays the part that's open.
export function onPath(ui, path, root, trail) {
  const head = document.createElement("div"); head.className = "p-head"; root.prepend(head);
  const draw = () => {
    const t = trail(); if (!t) return;
    root.classList.toggle("p-inner", !/^(|#map|#path)$/.test(location.hash));
    const list = t.all.flatMap(u => u.parts.map(p => ({ ...p, n: u.n }))), i = t.at && t.at.k >= 0 ? list.findIndex(p => p.href === t.all[t.at.u].parts[t.at.k].href) : -1, n = t.at ? t.at.u + 1 : t.next ? t.next.n : t.all.length, [a, k] = albumAt(t, n);
    head.innerHTML = `${sleeve(k, path.id === "roadmap")}<div><p>${t.unit} ${n} of ${t.units.length}</p><h2><a href="${t.units[n - 1].href}">${ui.esc(a.name)}</a></h2></div>`;
    playbar(ui, t, i < 0 ? null : { list, i });
  };
  const top = () => { if (scrollY < 260) scrollTo(0, 0); root.querySelector("#tabs [aria-current=page]")?.scrollIntoView({ block: "nearest", inline: "center" }); };
  root.addEventListener("click", () => setTimeout(draw, 60));
  addEventListener("hashchange", () => { top(); setTimeout(draw, 0); }); draw(); top();
}
