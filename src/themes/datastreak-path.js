// DataStreak inside a roadmap: a side menu in the roadmap's colour, and the page beside it laid out in cards.
// The roadmap's own page draws itself anew all the time; what is done here only groups what it drew, so its buttons, ids and saved data stay as they are.
import { size } from "../bytes.js";
import { icon } from "../icons.js";
import { follow } from "./kit.js";

const make = (tag, cls, html = "") => { const e = document.createElement(tag); e.className = cls; e.innerHTML = html; return e; };
const cells = (n, of) => `<span class="rm-bar" aria-hidden="true">${Array.from({ length: of }, (_, i) => `<i style="--p:${i < n ? 100 : 0}%"></i>`).join("")}</span>`;

export function onPath(ui, path, root, trail) {
  root.style.setProperty("--c", path.color); root.classList.add("ds-in");
  const doc = root.ownerDocument, view = root.querySelector("#view"), tabs = root.querySelector("#tabs"), wrap = root.querySelector("main"); if (!view || !tabs) return;
  const rail = make("div", "ds-rail"), id = make("div", "ds-id"), day = make("aside", "ds-day");
  rail.append(id, tabs); root.prepend(rail); wrap.append(day); day.setAttribute("aria-label", "In this day");

  const place = () => { root.dataset.view = location.hash.slice(1).replace(/-.*/, "") || tabs.querySelector("a").getAttribute("href").slice(1); };
  const shape = () => {
    const at = doc.activeElement; place(); lay(view, root.dataset.view);
    // Moving a node takes the focus out of it.
    if (at && at !== doc.activeElement && view.contains(at)) at.focus({ preventScroll: true });
  };
  new MutationObserver(shape).observe(view, { childList: true }); shape();
  // The two fields that say by themselves whether they are filled.
  view.addEventListener("input", e => { const q = e.target.closest(".ds-q"); if (q) q.classList.toggle("on", !!e.target.value.trim()); if (e.target.id === "ds-find") sift(view, e.target.value); });

  follow(root, trail, ({ t, n, k, day: d }) => {
    const pct = Math.floor(t.done / t.total * 100), word = path.unit;
    const html = `<h1><a href="${tabs.querySelector("a").getAttribute("href")}">${ui.esc(path.name)}</a></h1><p>${t.next ? `${word} ${t.next.n} of ${t.units.length}` : "All done"}</p>
<div class="ds-cells" aria-hidden="true">${t.units.map(u => `<a tabindex="-1" href="${ui.esc(u.href.replace(/^[^#]*/, ""))}" title="${word} ${u.n}: ${ui.esc(u.title)}"${u.n === t.next?.n ? ' class="is"' : ""} style="--p:${Math.round(u.done / u.total * 100)}%"></a>`).join("")}</div>
<p class="ds-got"><span><b>${pct}%</b> done</span><span><b>${size(t.bytes)}</b></span></p>`;
    if (id.innerHTML !== html) id.innerHTML = html;
    // Beside a step, what else the day holds.
    root.classList.toggle("ds-has-day", k >= 0);
    day.innerHTML = k < 0 ? "" : `<h2>${word} ${n}</h2><ol>${d.parts.map((p, i) => `<li class="${p.ok ? "ok" : ""}"><a href="${ui.esc(p.href.replace(/^[^#]*/, ""))}"${i === k ? ' aria-current="step"' : ""}><i>${p.ok ? icon("check", 14) : ""}</i><span>${ui.esc(p.title)}</span></a></li>`).join("")}</ol>`;
  });
}

// Each heading and what follows it, up to the next one, becomes one section.
function group(box, stop = "") {
  let s = null;
  for (const e of [...box.children]) {
    if (e.tagName === "H3") { s = make("section", "ds-sec"); e.before(s); } else if (stop && e.matches(stop)) s = null;
    s?.append(e);
  }
  for (const x of box.querySelectorAll(":scope>.ds-sec")) if (x.querySelector("#code,#ord")) x.classList.add("ds-work");
}
// A card's first lines, on the card's colour.
function top(card, n, of) {
  const head = make("div", "ds-top"); card.classList.add("ds-block"); card.prepend(head);
  head.append(...[".spine", ".kd", "h4"].map(s => card.querySelector(`:scope>${s}`)).filter(Boolean));
  if (of) head.insertAdjacentHTML("beforeend", cells(n, of));
}
function lay(view, name) {
  if (view.querySelector(":scope [data-laid]") || !view.firstElementChild) return;
  view.firstElementChild.dataset.laid = "";
  for (const a of view.querySelectorAll("a.go:not(:has(svg))")) a.insertAdjacentHTML("afterbegin", icon("go"));
  for (const a of view.querySelectorAll(".step")) group(a, ".end,.pn");
  for (const c of view.querySelectorAll(":scope>.two>div")) group(c);
  if (name === "plan") group(view, ".two,.tw");
  const now = view.querySelector(":scope>.now");
  if (now) { const n = now.querySelector(".kd")?.textContent.match(/\d+/); if (n) now.dataset.n = n[0]; const a = make("div", "ds-pace"); view.querySelector(".pace")?.before(a); a.append(...view.querySelectorAll(":scope>.pace,:scope>.lead")); }
  for (const c of view.querySelectorAll(":scope>.cards>.card")) {
    const m = c.querySelector(":scope>p.mut")?.textContent.match(/^(\d+) of (\d+) parts/) || c.querySelector(":scope>.kd")?.textContent.match(/(\d+)\/(\d+)/);
    if (c.querySelector(":scope>.kd") && c.querySelector(":scope>h4")) top(c, m && +m[1], m && +m[2]);
  }
  for (const b of view.querySelectorAll(".book")) top(b);
  // A date and the session on it stay together.
  for (const d of view.querySelectorAll(".cards>.dl")) { const s = make("div", "ds-slot"), c = d.nextElementSibling; d.before(s); s.append(d, c); }
  for (const l of view.querySelectorAll(".story>label")) { const q = make("div", "ds-q"), m = l.nextElementSibling, t = m.nextElementSibling; l.before(q); q.append(l, m, t); q.classList.toggle("on", !!t.value.trim()); }
  const dl = view.querySelector(":scope>dl");
  if (dl) {
    for (const t of [...dl.querySelectorAll("dt")]) { const w = make("div", ""), d = t.nextElementSibling; t.before(w); w.append(t, d); }
    view.querySelector(".tw").insertAdjacentHTML("beforeend", '<input id="ds-find" type="search" placeholder="Find a word" aria-label="Find a word">');
  }
}
function sift(view, text) { const t = text.trim().toLowerCase(); for (const w of view.querySelectorAll("dl>div")) w.hidden = !w.textContent.toLowerCase().includes(t); }
