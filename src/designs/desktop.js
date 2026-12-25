// Desktop: the site is a small computer. Paths are folders, days are files, and the home page is windows that can be moved and rolled up.
import { follow, hide, me, stagesOf, wireHome, wireMe } from "./kit.js";

const pic = {
  folder: '<path d="M2 8V5h12l3 4h21v24H2z" fill="var(--w)"/><path d="M2 14h36" />',
  file: '<path d="M7 2h18l8 8v26H7z" fill="var(--w)"/><path d="M25 2v8h8M12 17h16M12 23h16M12 29h10"/>',
  done: '<path d="M7 2h18l8 8v26H7z" fill="var(--k)"/><path d="M12 22l6 6 11-13" stroke="var(--w)" stroke-width="4"/>',
  notes: '<path d="M5 5h30v30H5z" fill="var(--w)"/><path d="M5 12h30M11 19h18M11 26h12M12 2v6M20 2v6M28 2v6"/>',
  search: '<circle cx="16" cy="16" r="12" fill="var(--w)"/><path d="M25 25l12 12" stroke-width="5"/>',
};
const icon = k => `<svg viewBox="0 0 40 38" width="40" height="38" aria-hidden="true" fill="none" stroke="var(--k)" stroke-width="2.4">${pic[k]}</svg>`;
const win = (c, title, body, tag = "section") => `<${tag} class="d-win ${c}"><header><button type="button" class="d-roll" aria-label="Roll up" aria-expanded="true"></button><b>${title}</b></header><div class="d-in">${body}</div></${tag}>`;
const face = '<svg viewBox="0 0 26 26" width="26" height="26" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.4"><path d="M3 2h20v17H3zM8 24h10"/><path d="M9 7v3M17 7v3M8.5 13.5c3 2.500 6 2.500 9 0"/></svg>'.replaceAll("2.500", "2.5");

export const header = (ui, here) => { const a = (href, t, on) => `<a href="${href}"${on ? ' aria-current="page"' : ""}>${ui.esc(t)}</a>`;
  return `<a class="d-brand" href="./">${face}<span>The Data Path</span></a><nav class="x-nav" aria-label="Site">${ui.paths.map(p => a("?p=" + p.id, p.name, here === p.name).replace("<a", '<a class="x-wide"')).join("")}${a("?p=search", "Search", ui.page === "search")}${a("?p=notes", "Notes", ui.page === "notes")}</nav>${me(ui)}`; };

const bar = (part, all) => `<div class="d-bar" role="img" aria-label="${part} of ${all} done"><i style="width:${part / all * 100}%"></i></div>`;
export const landing = (ui, note) => `<main class="d-land">${win("d-hello", "Welcome", `${face}<h1>Your study desk is ready.</h1><p>Two folders, one for each path into data engineering. Open today's file, finish it, and pick up where you left it from any computer.</p>${ui.signIn(note)}`)}
${ui.paths.map((p, i) => win("d-p" + i, ui.esc(p.name), `${icon("folder")}<div><b>${ui.esc(p.len)}</b><p>${ui.esc(p.about)}</p></div>`)).join("")}${win("d-fine", "Read me", `<p>${ui.privacy}</p>`)}</main>`;

export const home = ui => `<main class="d-home"><div class="d-icons">${ui.paths.map(p => `<button type="button" data-path="${p.id}">${icon("folder")}<span>${ui.esc(p.name)}</span></button>`).join("")}<a href="?p=notes">${icon("notes")}<span>Notes</span></a><a href="?p=search">${icon("search")}<span>Search</span></a></div>
<div class="d-area">${win("d-folder", "", "")}${win("d-copy", "", "")}${win("d-today", "", "")}</div>${ui.account}</main>`;

// Windows move by their title bar and come to the front when touched.
function windows(area) {
  let z = 5;
  area.addEventListener("click", e => { const b = e.target.closest(".d-roll"); if (!b) return; const shut = b.closest(".d-win").classList.toggle("shut"); b.setAttribute("aria-expanded", !shut); b.setAttribute("aria-label", shut ? "Roll down" : "Roll up"); });
  area.addEventListener("pointerdown", e => {
    const w = e.target.closest(".d-win"); if (!w) return; w.style.zIndex = ++z;
    if (!e.target.closest("header") || e.target.closest("button") || e.button || !matchMedia("(min-width:1001px)").matches) return;
    const [x0, y0] = [w.dx || 0, w.dy || 0], box = w.getBoundingClientRect(); w.setPointerCapture(e.pointerId); e.preventDefault();
    const move = m => { w.dx = x0 + Math.max(80 - box.right, Math.min(innerWidth - 80 - box.left, m.clientX - e.clientX)); w.dy = y0 + Math.max(area.getBoundingClientRect().top - box.top, Math.min(innerHeight - 40 - box.top, m.clientY - e.clientY)); w.style.translate = `${w.dx}px ${w.dy}px`; };
    w.addEventListener("pointermove", move); w.addEventListener("lostpointercapture", () => w.removeEventListener("pointermove", move), { once: true });
  });
}
export function onHome(ui) {
  const root = document.querySelector(".d-home"), area = root.querySelector(".d-area"); windows(area);
  const set = (c, title, body) => { const w = area.querySelector(c); w.hidden = !body; w.querySelector("header b").textContent = title; w.querySelector(".d-in").innerHTML = body; return w; };
  wireHome(ui, root, (s, path, switched) => {
    if (!s) { set(".d-folder", "", ""); set(".d-copy", "", ""); set(".d-today", "Sorry", `<h1>This folder couldn't open.</h1><a class="d-go" href="?p=${path.id}">Open the path</a>`); return; }
    const n = s.next, unit = s.unit.toLowerCase();
    set(".d-today", n ? `${s.unit} ${n.n}` : "Finished", n ? `<p>${ui.esc(n.topic)}</p><h1>${ui.esc(n.title)}</h1><a class="d-go" href="${ui.esc(n.href)}">${s.started ? "Continue" : "Start"}</a><ol>${n.parts.map(p => `<li class="${p.ok ? "ok" : ""}"><a href="${ui.esc(p.href)}"><i></i><span>${ui.esc(p.title)}${p.ok ? hide(", done") : ""}</span></a></li>`).join("")}</ol>` : `<h1>Every file is done.</h1><a class="d-go" href="?p=${s.id}">Look back</a>`);
    set(".d-copy", s.started ? "Moving to Done" : "Ready", `${bar(s.done, s.total)}<p>${s.done} of ${s.total} parts</p>`);
    const f = set(".d-folder", s.name, stagesOf(s).map(g => `<h2>${ui.esc(g.name)}</h2><div class="d-files">${g.units.map(u => `<a href="${u.href}"${u.n === n?.n ? ' class="now"' : ""} aria-label="${s.unit} ${u.n}: ${ui.esc(u.title)}, ${u.done} of ${u.total} done">${icon(u.done === u.total ? "done" : "file")}<span>${s.unit} ${u.n}</span></a>`).join("")}</div>`).join(""));
    const box = f.querySelector(".d-in"), now = box.querySelector(".now"); if (now) box.scrollTop = now.parentElement.offsetTop - 60;
  });
}
export function onPage(ui) { wireMe(); }
export function onPath(ui, path, root, trail) {
  root.classList.add("d-win");
  const title = document.createElement("div"); title.className = "d-title"; title.innerHTML = `<a class="w-close" href="./" aria-label="Close ${ui.esc(path.name)}"></a><b></b>`; root.prepend(title);
  const side = document.createElement("aside"); side.className = "d-day d-win"; root.append(side);
  side.innerHTML = '<header><b></b></header><div class="d-files"></div><p></p>';
  follow(root, trail, ({ t, n, k, day, stage }) => {
    title.querySelector("b").textContent = path.name;
    side.querySelector("b").textContent = `${t.unit} ${n}`;
    side.querySelector("p").innerHTML = `${bar(day.parts.filter(p => p.ok).length, day.parts.length)}<a href="${t.units[n - 1].href}">${ui.esc(stage.name)}</a>`;
    side.querySelector("div").innerHTML = day.parts.map((p, i) => `<a href="${ui.esc(p.href)}"${i === k ? ' aria-current="step"' : ""}>${icon(p.ok ? "done" : "file")}<span>${ui.esc(p.title)}${p.ok ? hide(", done") : ""}</span></a>`).join("");
  });
}
