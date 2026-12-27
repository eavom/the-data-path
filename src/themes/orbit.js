// Orbit: a whole path is one ring, a segment per day or week. The reader's day is the ring inside it, and the next step sits in the middle.
import { follow, hide, me, pick, stagesOf, wireHome, wireMe } from "./kit.js";

export const header = (ui, here) => `<a class="o-brand" href="./">${mark}DataStreak</a>${ui.nav()}${me(ui)}`;
const mark = '<svg viewBox="0 0 28 28" width="28" height="28" aria-hidden="true" fill="none" stroke-width="5"><path d="M14 3a11 11 0 0 1 11 11" stroke="#ff5470"/><path d="M25 14a11 11 0 0 1-11 11" stroke="#ffb400"/><path d="M14 25A11 11 0 0 1 3 14" stroke="#16b979"/><path d="M3 14A11 11 0 0 1 14 3" stroke="#3d7bff"/></svg>';
const hue = (i, n) => `oklch(var(--l) var(--ch) ${Math.round(20 + i * 330 / n)})`;
// A piece of a ring from turn a to turn b (0 is the top, 1 a full circle).
function arc(r1, r2, a, b) {
  const p = (r, t) => `${(r * Math.sin(t * 2 * Math.PI)).toFixed(2)} ${(-r * Math.cos(t * 2 * Math.PI)).toFixed(2)}`, big = b - a > .5 ? 1 : 0;
  return `M${p(r2, a)}A${r2} ${r2} 0 ${big} 1 ${p(r2, b)}L${p(r1, b)}A${r1} ${r1} 0 ${big} 0 ${p(r1, a)}Z`;
}
// r: inner and outer radius. Gaps are a little wider between stages.
function ring(ui, s, here, r1, r2, label) {
  const stages = stagesOf(s), n = s.units.length, gap = .0022;
  return stages.map((g, i) => g.units.map(u => { const a = (u.n - 1) / n + (u === g.units[0] ? gap * 2.2 : gap), b = u.n / n - (u === g.units[g.units.length - 1] ? gap * 2.2 : gap), part = u.done / u.total;
    return `<a href="${u.href}" data-n="${u.n}" aria-label="${s.unit} ${u.n}: ${ui.esc(u.title)}, ${u.done} of ${u.total} done" style="--c:${hue(i, stages.length)}"${u.n === here ? ' class="now"' : ""}><path d="${arc(r1, r2, a, b)}"/>${part ? `<path class="on" d="${arc(r1, r2, a, a + (b - a) * part)}"/>` : ""}${label ? `<text x="${((r2 + 15) * Math.sin((a + b) * Math.PI)).toFixed(1)}" y="${(-(r2 + 15) * Math.cos((a + b) * Math.PI) + 4.5).toFixed(1)}">${u.n}</text>` : ""}</a>`; }).join("")).join("");
}
const inner = (ui, parts, r1, r2, now) => parts.map((p, i) => { const g = .006; return `<a href="${ui.esc(p.href)}" data-p="${i}" aria-label="${ui.esc(p.title)}${p.ok ? ", done" : ""}" class="${p.ok ? "ok" : ""}${i === now ? " now" : ""}"><path d="${arc(r1, r2, i / parts.length + g, (i + 1) / parts.length - g)}"/></a>`; }).join("");

export const landing = (ui, note) => {
  const fake = { unit: "", units: Array.from({ length: 30 }, (_, i) => ({ n: i + 1, topic: "s" + Math.floor(i / 3.75), title: "", href: "#", done: i < 21 ? 1 : 0, total: 1 })) };
  return `<main class="o-land"><div class="o-say"><h1>One ring. Close it, day by day.</h1><p>Two roadmaps into data engineering. Each day you finish fills a piece of the ring, and the middle always shows what's next.</p>${ui.signIn(note)}</div>
<svg class="o-ring" viewBox="-250 -250 500 500" aria-hidden="true">${ring(ui, fake, 22, 176, 240)}</svg>
<ul>${ui.paths.map(p => `<li><h2>${ui.esc(p.name)}</h2><b>${ui.esc(p.len)}</b><p>${ui.esc(p.about)}</p></li>`).join("")}</ul><p class="o-small">${ui.privacy}</p></main>`;
};
export const home = ui => `<main class="o-home">${pick(ui)}<div class="o-stage"><div class="o-wheel"><svg class="o-ring" viewBox="-280 -280 560 560"></svg><div class="o-mid" aria-live="polite"></div></div><ol class="o-key"></ol></div>${ui.status}</main>`;
export function onHome(ui) {
  const root = document.querySelector(".o-home"), svg = root.querySelector(".o-ring"), mid = root.querySelector(".o-mid"), key = root.querySelector(".o-key"); let rest = "", s = null;
  wireHome(ui, root, (now, path) => {
    s = now; if (!s) { svg.innerHTML = key.innerHTML = ""; mid.innerHTML = `<h1>The ring couldn't load.</h1><a class="o-go" href="?p=${path.id}">${ui.icon("play", 20)}Open the path</a>`; return; }
    const n = s.next, stages = stagesOf(s);
    svg.innerHTML = ring(ui, s, n?.n, 208, 252, true) + (n ? inner(ui, n.parts, 184, 198, n.parts.findIndex(p => p.href === n.href && !p.ok)) : "");
    rest = n ? `<p>${s.unit} ${n.n} of ${s.units.length}</p><h1>${ui.esc(n.title)}</h1><a class="o-go" href="${ui.esc(n.href)}">${ui.icon("play", 20)}${s.started ? "Continue" : "Start"}</a>` : `<h1>The ring is closed.</h1><a class="o-go" href="?p=${s.id}">${ui.icon("play", 20)}Look back</a>`; mid.innerHTML = rest;
    key.innerHTML = stages.map((g, i) => { const d = g.units.reduce((a, u) => a + u.done, 0), t = g.units.reduce((a, u) => a + u.total, 0); return `<li style="--c:${hue(i, stages.length)}"${g.units.some(u => u.n === n?.n) ? ' class="now"' : ""}><a href="${g.units[0].href}" data-n="${g.units[0].n}"><i></i><span>${ui.esc(g.name)}</span><b>${Math.round(d / t * 100)}%</b></a></li>`; }).join("");
  });
  // Pointing at a piece names it in the middle.
  const name = e => { const a = e.target.closest("svg a"); if (!s || !a) return; const u = s.units[a.dataset.n - 1], p = s.next?.parts[a.dataset.p]; mid.innerHTML = u ? `<p>${s.unit} ${u.n}</p><h1>${ui.esc(u.title)}</h1><p>${u.done} of ${u.total} done</p>` : `<p>${s.unit} ${s.next.n}, part ${+a.dataset.p + 1}</p><h1>${ui.esc(p.title)}</h1><p>${p.ok ? "Done" : p.minutes ? p.minutes + " min" : "To do"}</p>`; };
  const back = () => { if (rest) mid.innerHTML = rest; };
  svg.addEventListener("pointerover", e => { if (e.pointerType === "mouse") name(e); }); svg.addEventListener("focusin", name); svg.addEventListener("pointerleave", back); svg.addEventListener("focusout", back);
}
export const onPage = wireMe;
export function onPath(ui, path, root, trail) {
  const side = document.createElement("aside"); side.className = "o-side"; root.prepend(side);
  follow(root, trail, ({ t, n, k, day, stage }) => {
    side.setAttribute("aria-label", `${t.unit} ${n}`);
    side.innerHTML = `<div class="o-mini"><svg class="o-ring" viewBox="-254 -254 508 508">${ring(ui, t, n, 196, 250)}</svg><a href="${t.units[n - 1].href}"><small>${t.unit}</small><b>${n}</b></a></div><p>${ui.esc(stage.name)}</p><ol>${day.parts.map((p, i) => `<li class="${p.ok ? "ok" : ""}"><a href="${ui.esc(p.href)}"${i === k ? ' aria-current="step"' : ""}><i></i><span>${ui.esc(p.title)}${p.ok ? hide(", done") : ""}</span></a></li>`).join("")}</ol>`;
  });
}
