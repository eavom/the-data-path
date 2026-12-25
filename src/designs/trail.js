// Trail: each path is a walk on a map. Home shows the whole trail and where the reader stands; inside a path, its elevation runs along the top.
const icon = d => `<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${d}</svg>`;
const MAP = icon('<path d="m3 6 6-2.500 6 2.500 6-2.500v14.500l-6 2.500-6-2.500-6 2.500zM9 3.500V18M15 6v14.500"/>'), SEARCH = icon('<circle cx="11" cy="11" r="6.5"/><path d="m16 16 4.5 4.5"/>'), NOTES = icon('<path d="M5 3.5h14v11l-6 6H5z"/><path d="M19 14.5h-6v6"/>'), BOOT = icon('<path d="M12 21V8M12 8l7-1.500V3L12 4.500zM12 14.500 5 13V9.500L12 11z"/>');
const FLAG = '<svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true"><path d="M6 22V2.500" stroke="currentColor" stroke-width="2.500" stroke-linecap="round"/><path d="M7 3.500h13l-3.500 4.250L20 12H7z" fill="currentColor"/></svg>';

export const header = (ui, here) => {
  const link = (href, i, t, on) => `<a href="${href}"${on ? ' aria-current="page"' : ""}>${i}<span>${ui.esc(t)}</span></a>`;
  return `<a class="t-brand" href="./">The Data Path</a><nav class="t-nav" aria-label="Site">${link("./", MAP, "Map", !ui.page)}${link("?p=search", SEARCH, "Search", ui.page === "search")}${link("?p=notes", NOTES, "Notes", ui.page === "notes")}${ui.paths.map(p => `<div class="t-path">${link("?p=" + p.id, BOOT, p.name, here === p.name)}</div>`).join("")}</nav>
<details class="t-me"><summary>${ui.photo()}<span>${ui.esc(ui.name)}</span></summary><div>${ui.devSwitch()}${ui.signOut}</div></details>`;
};

// Height lines of a few made-up hills, always the same ones.
function hills(list) {
  const ring = (x, y, r, s) => { const p = Array.from({ length: 24 }, (_, i) => { const a = i / 24 * 2 * Math.PI, q = r * (1 + .16 * Math.sin(a * 2 + s) + .09 * Math.sin(a * 3 + s * 2.3)); return [x + q * 1.35 * Math.cos(a), y + q * Math.sin(a)]; }); return curve([...p, p[0], p[1]]); };
  return list.map(([x, y, n, s]) => Array.from({ length: n }, (_, i) => `<path d="${ring(x, y, 26 + i * 34, s + i * .13)}"/>`).join("")).join("");
}
// A smooth line through points.
function curve(p) {
  let d = `M${p[0][0].toFixed(1)} ${p[0][1].toFixed(1)}`;
  for (let i = 0; i < p.length - 1; i++) { const a = p[i - 1] || p[i], b = p[i], c = p[i + 1], e = p[i + 2] || c, f = (u, v, w, s) => (u + s * (w - v) / 6).toFixed(1); d += `C${f(b[0], a[0], c[0], 1)} ${f(b[1], a[1], c[1], 1)} ${f(c[0], b[0], e[0], -1)} ${f(c[1], b[1], e[1], -1)} ${c[0].toFixed(1)} ${c[1].toFixed(1)}`; }
  return d;
}

export const landing = (ui, note) => `<main class="t-land"><svg class="t-hills" viewBox="0 0 1400 900" preserveAspectRatio="xMidYMid slice" aria-hidden="true">${hills([[1080, 640, 9, 1], [180, 120, 8, 4], [620, 980, 7, 2.200]])}</svg>
<div class="t-pitch"><h1>Always know where you are, and what's next.</h1><p>Two trails into data engineering, mapped day by day. Mark each step as you pass it, and pick up where you stopped in any browser.</p>${ui.signIn(note)}<p class="t-small">${ui.privacy}</p></div>
<ul class="t-post">${ui.paths.map(p => `<li><h2>${ui.esc(p.name)}</h2><b>${ui.esc(p.len.match(/^\d+ (?:study )?\w+/)[0].replace("study ", ""))}</b><p>${ui.esc(p.about)}</p></li>`).join("")}</ul></main>`;

export const home = ui => `<main class="t-home"><div class="t-switch" role="group" aria-label="Trail">${ui.paths.map(p => `<button type="button" data-trail="${p.id}" aria-pressed="${p === ui.last}">${ui.esc(p.name)}</button>`).join("")}</div>
<div class="t-now" aria-live="polite"></div><div class="t-map"></div>${ui.account}</main>`;

export function onHome(ui) {
  const root = document.querySelector(".t-home"), map = root.querySelector(".t-map"); let open = ui.last.id, all = null, wide = 0;
  function sign(s) {
    const n = s.next, u = s.unit.toLowerCase();
    if (!n) return `<div><p>${s.units.length} of ${s.units.length} ${u}s walked</p><h1>You reached the end of the trail.</h1></div><a class="t-go" href="?p=${s.id}">Look back</a>`;
    const left = n.parts.filter(p => !p.ok).length;
    return `<div><p>${s.unit} ${n.n} of ${s.units.length}${n.topic ? " · " + ui.esc(n.topic) : ""}</p><h1>${ui.esc(n.title)}</h1><p>${left} ${left === 1 ? "stop" : "stops"} left in ${u} ${n.n}${n.minutes ? ` · this one takes ${n.minutes} min` : ""}</p></div><a class="t-go" href="${ui.esc(n.href)}">${s.started ? "Continue" : "Start walking"}</a>`;
  }
  function drawMap(s) {
    const W = map.clientWidth, cell = W < 560 ? 84 : 104, edge = W < 560 ? 44 : 70, cols = Math.max(3, Math.floor((W - edge * 2) / cell) + 1), step = (W - edge * 2) / (cols - 1), gap = W < 560 ? 118 : 132, top = 108;
    const at = s.units.map((_, i) => { const r = Math.floor(i / cols), c = i % cols, x = r % 2 ? cols - 1 - c : c; return [edge + x * step, top + r * gap + Math.sin(i * 1.25) * 15]; });
    // The line swings out past the edge between two rows.
    const line = pts => { const out = []; pts.forEach((p, i) => { out.push(p); if ((i + 1) % cols === 0 && at[i + 1] && i < pts.length - 1) { const right = Math.floor(i / cols) % 2 === 0; out.push([p[0] + (right ? 1 : -1) * edge * .62, (p[1] + pts[i + 1][1]) / 2]); } }); return curve(out); };
    const here = s.next ? s.next.n - 1 : at.length - 1, H = top + (Math.ceil(at.length / cols) - 1) * gap + 90; let last = null;
    const names = s.units.map((u, i) => {
      if (!u.topic || u.topic === last) return ""; last = u.topic;
      const r = Math.floor(i / cols), c = i % cols, back = r % 2; let run = 1; while (c + run < cols && s.units[i + run]?.topic === u.topic) run++;
      // At the end of a row the name runs back over the trail, or it would leave the map.
      const flip = run === 1 && c === cols - 1 && step * 2 < W, end = flip ? !back : back; if (flip) run = 1.8;
      return `<span class="t-stage${end ? " back" : ""}" style="${end ? `right:${W - at[i][0] - 22}px` : `left:${at[i][0] - 22}px`};top:${at[i][1] - (s.next && i === here ? 64 : 30)}px;max-width:${Math.max(run * step - 12, 64)}px">${ui.esc(u.topic)}</span>`;
    }).join("");
    map.style.height = H + "px";
    map.innerHTML = `<svg class="t-hills" viewBox="0 0 ${W} ${H}" aria-hidden="true">${hills([[W * .78, H * .3, 7, 1], [W * .14, H * .78, 8, 3.400], [W * .5, H * 1.05, 5, 5]])}</svg><svg class="t-line" viewBox="0 0 ${W} ${H}" aria-hidden="true"><path d="${line(at)}"/>${here ? `<path class="ok" d="${line(at.slice(0, here + 1))}"/>` : ""}</svg>
<ol>${s.units.map((u, i) => `<li style="left:${at[i][0]}px;top:${at[i][1]}px" class="${s.next && i === here ? "now" : u.done === u.total ? "ok" : u.done ? "part" : ""}"><a href="${u.href}" title="${ui.esc(u.title)}"><span class="t-hide">${s.unit} </span>${u.n}<span class="t-hide">: ${ui.esc(u.title)}. ${u.done} of ${u.total} done.</span></a>${s.next && i === here ? `<i>${FLAG}</i>` : ""}</li>`).join("")}</ol>${names}`;
  }
  const draw = now => {
    if (now) all = now; const s = all?.[ui.paths.findIndex(p => p.id === open)];
    root.dataset.trail = open; root.querySelectorAll("[data-trail]").forEach(b => b.setAttribute("aria-pressed", b.dataset.trail === open));
    if (!s) { if (all) root.querySelector(".t-now").innerHTML = `<div><h1>The map couldn't load.</h1><p>You can still open the path.</p></div><a class="t-go" href="?p=${open}">Open the path</a>`; map.innerHTML = ""; map.style.height = ""; return; }
    root.querySelector(".t-now").innerHTML = sign(s); wide = map.clientWidth; drawMap(s);
  };
  root.addEventListener("click", e => { const b = e.target.closest("[data-trail]"); if (b?.tagName === "BUTTON") { open = b.dataset.trail; draw(); } });
  new ResizeObserver(() => { if (all && map.clientWidth !== wide) draw(); }).observe(map);
  ui.progress(draw).then(draw).catch(() => { if (!all) draw([]); });
}

export function onPage() {
  const me = document.querySelector(".t-me");
  addEventListener("click", e => { if (me.open && !me.contains(e.target)) me.open = false; });
  addEventListener("keydown", e => { if (e.key === "Escape" && me.open) { me.open = false; me.querySelector("summary").focus(); } });
}

// Inside a path: its sections join the side menu, and the trail's elevation runs along the top. A day with more to do climbs a little higher.
export function onPath(ui, path, root, trail) {
  const tabs = root.querySelector("#tabs"), rise = document.createElement("div"); rise.className = "t-rise"; root.prepend(rise);
  document.querySelector(".t-path [aria-current]").after(tabs);
  const draw = () => {
    const t = trail(); if (!t) return;
    root.classList.toggle("t-inner", !/^(|#map|#path)$/.test(location.hash));
    const here = t.at?.u ?? (t.next ? t.next.n - 1 : t.units.length - 1), n = t.units.length, most = Math.max(...t.units.map(u => u.total)), y = (u, i) => 64 - 28 * u.total / most - 7 * Math.sin(i * 1.7) - 4 * Math.sin(i * .6), pts = t.units.map((u, i) => [(i + .5) * 1000 / n, y(u, i)]);
    const done = t.next ? t.next.n - 1 : n, land = curve([[0, pts[0][1] + 8], ...pts, [1000, pts[n - 1][1] + 8]]) + "L1000 72L0 72Z", day = t.all[here], id = "t-clip";
    rise.innerHTML = `<div class="t-prof"><svg viewBox="0 0 1000 72" preserveAspectRatio="none" aria-hidden="true"><clipPath id="${id}"><path d="M0 0H${done * 1000 / n}V72H0Z"/></clipPath><path d="${land}"/><path class="ok" d="${land}" clip-path="url(#${id})"/></svg><ol aria-label="All ${t.unit.toLowerCase()}s">${t.units.map((u, i) => `<li${i === here ? ' class="here"' : ""}><a href="${u.href}" title="${t.unit} ${u.n}: ${ui.esc(u.title)}"><span class="t-hide">${t.unit} ${u.n}</span></a>${i === here ? `<i style="top:${Math.max(1, y(u, i) - 24)}px">${FLAG}</i>` : ""}</li>`).join("")}</ol></div>
<div class="t-stops"><a href="${t.units[here].href}">${t.unit} ${day.n}</a><ol>${day.parts.map((p, k) => `<li class="${p.ok ? "ok" : ""}"><a href="${ui.esc(p.href)}" title="${ui.esc(p.title)}"${t.at?.u === here && t.at.k === k ? ' aria-current="step"' : ""}><span class="t-hide">${ui.esc(p.title)}${p.ok ? ", done" : ""}</span></a></li>`).join("")}</ol><span>${day.parts.filter(p => p.ok).length} of ${day.parts.length} stops</span></div>`;
  };
  const top = () => { if (scrollY < 260) scrollTo(0, 0); tabs.querySelector("[aria-current=page]")?.scrollIntoView({ block: "nearest", inline: "center" }); };
  root.addEventListener("click", () => setTimeout(draw, 60));
  addEventListener("hashchange", () => { top(); setTimeout(draw, 0); }); draw(); top();
}
