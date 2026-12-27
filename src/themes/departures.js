// Departures: an airport. The home page is a departures board of days with a boarding pass for the next one, which also tops every page of a path.
import { follow, hide, me, stagesOf, wireHome, wireMe } from "./kit.js";

export const header = (ui, here) => `<a class="f-brand" href="./">${plane}DataStreak</a>${ui.nav()}${me(ui)}`;
const plane = '<svg viewBox="0 0 24 24" width="26" height="26" aria-hidden="true"><path fill="currentColor" d="M22 14.5v-2l-8-5.2V3.5a2 2 0 0 0-4 0v3.8l-8 5.2v2L10 12v5l-2.5 2v2l4.5-1.2 4.5 1.2v-2L14 17v-5z" transform="rotate(45 12 12)"/></svg>';
// A letter per flap. The flaps are for the eye; the whole word is there for screen readers.
const flaps = (ui, t) => `${hide(ui.esc(t))}<span class="f-flaps" aria-hidden="true">${t.split(" ").map((w, j, all) => `<span>${[...w].map((c, i) => `<i style="--i:${all.slice(0, j).join(" ").length + i}">${ui.esc(c)}</i>`).join("")}</span>`).join("<i> </i>")}</span>`;
const bars = seed => `<svg class="f-code" viewBox="0 0 120 40" preserveAspectRatio="none" aria-hidden="true"><path d="${Array.from({ length: 34 }, (_, i) => `M${i * 3.55} 0h${1 + (seed * 7 + i * i * 3) % 5 * .42}v40h-${1 + (seed * 7 + i * i * 3) % 5 * .42}z`).join("")}" fill="currentColor"/></svg>`;
const cell = (k, v) => `<div><dt>${k}</dt><dd>${v}</dd></div>`;

export const landing = (ui, note) => `<main class="f-land"><div class="f-say"><h1>${flaps(ui, "NOW BOARDING")}</h1><p>Two routes into data engineering. One departure a day, and your seat is kept until you're ready.</p>${ui.signIn(note)}</div>
<ul>${ui.paths.map((p, i) => `<li class="f-pass"><div class="f-main"><h2>${ui.esc(p.name)}</h2><p>${ui.esc(p.about)}</p></div><div class="f-stub"><b>${ui.esc(p.len.split(",")[0])}</b>${bars(i + 3)}</div></li>`).join("")}</ul><p class="f-small">${ui.privacy}</p></main>`;

export const home = ui => `<main class="f-home"><div class="f-board"><div class="f-sign">${plane.replaceAll("26", "44")}<h2>Departures</h2><time></time></div><div class="f-gates" role="group" aria-label="Path">${ui.paths.map((p, i) => `<button type="button" data-path="${p.id}"><b aria-hidden="true">${"AB"[i]}</b>${ui.esc(p.name)}</button>`).join("")}</div><div class="f-rows"></div></div><div class="f-next" aria-live="polite"></div>${ui.status}</main>`;
export function onHome(ui) {
  const root = document.querySelector(".f-home"), rows = root.querySelector(".f-rows"), next = root.querySelector(".f-next"), clock = root.querySelector("time");
  const tell = () => { clock.textContent = new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }); }; tell(); setInterval(tell, 10000);
  wireHome(ui, root, (s, path, switched) => {
    if (!s) { rows.innerHTML = ""; next.innerHTML = `<div class="f-pass"><div class="f-main"><h1>The board couldn't load.</h1><a class="f-go" href="?p=${path.id}">${ui.icon("play", 20)}Open the path</a></div></div>`; return; }
    const n = s.next, at = n?.n ?? s.units.length + 1;
    const status = u => u.done === u.total ? ["Landed", "ok"] : u.n === at ? ["Boarding", "now"] : u.done ? [`${u.done} of ${u.total}`, "part"] : ["On time", ""];
    rows.innerHTML = `<div class="f-head" aria-hidden="true"><span>${s.unit}</span><span>Destination</span><span>Status</span></div>${stagesOf(s).map(g => g.units.map(u => { const [t, c] = status(u); return `<a class="${c}" href="${u.href}"><b>${String(u.n).padStart(2, "0")}</b>${u.n === at ? `<strong>${flaps(ui, u.title)}</strong>` : `<strong>${ui.esc(u.title)}</strong>`}<em>${t}</em></a>`; }).join("")).join("")}`;
    const now = rows.querySelector(".now"); if (now) rows.scrollTop = now.offsetTop - 150;
    const doneNow = n?.parts.filter(p => p.ok).length;
    next.innerHTML = n ? `<div class="f-pass"><div class="f-main"><p>Boarding pass</p><h1>${ui.esc(n.title)}</h1><dl>${cell(s.unit, n.n)}${cell("Part", `${Math.min(n.parts.length, n.parts.findIndex(p => p.href === n.href) + 1 || doneNow + 1)} of ${n.parts.length}`)}${n.minutes ? cell("Time", n.minutes + " min") : ""}</dl></div><div class="f-stub"><a class="f-go" href="${ui.esc(n.href)}">${ui.icon("play", 20)}${s.started ? "Continue" : "Start"}</a>${bars(n.n)}</div></div><ol>${n.parts.map(p => `<li class="${p.ok ? "ok" : ""}${p.href === n.href ? " at" : ""}"><a href="${ui.esc(p.href)}"><span>${ui.esc(p.title)}</span><em>${p.ok ? "Done" : p.minutes ? p.minutes + " min" : ""}</em></a></li>`).join("")}</ol>` : `<div class="f-pass"><div class="f-main"><h1>You've arrived.</h1><a class="f-go" href="?p=${s.id}">${ui.icon("play", 20)}Look back</a></div></div>`;
  });
}
export const onPage = wireMe;
export function onPath(ui, path, root, trail) {
  const pass = document.createElement("nav"); pass.className = "f-top"; root.prepend(pass);
  follow(root, trail, ({ t, n, k, day, part, stage }) => {
    const todo = part || day.parts.find(p => !p.ok);
    pass.setAttribute("aria-label", `${t.unit} ${n}`);
    pass.innerHTML = `<div class="f-pass"><a class="f-main" href="${t.units[n - 1].href}"><span class="f-num">${t.unit} <b>${n}</b></span><span class="f-to"><b>${ui.esc(todo?.title || day.title || "")}</b>${ui.esc(stage.name)}</span></a><div class="f-stub"><ol>${day.parts.map((p, i) => `<li><a href="${ui.esc(p.href)}" title="${ui.esc(p.title)}" class="${p.ok ? "ok" : ""}"${i === k ? ' aria-current="step"' : ""}>${i + 1}${hide(` ${ui.esc(p.title)}${p.ok ? ", done" : ""}`)}</a></li>`).join("")}</ol></div></div>`;
  });
}
