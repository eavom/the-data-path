// Chat: each path is a conversation. The reader answers with ready-made replies; inside a path the replies are the way back, the day and the way on.
import { follow, hide, me, stagesOf, wireHome, wireMe } from "./kit.js";

const face = (i, w = 44) => `<svg class="c-face c${i}" viewBox="0 0 44 44" width="${w}" height="${w}" aria-hidden="true">${i ? '<rect width="44" height="44" rx="13"/><path d="M11 19h7M26 19h7" stroke-width="4"/><path d="M15 29h14"/>' : '<circle cx="22" cy="22" r="22"/><path d="M15 16v4M29 16v4" stroke-width="4"/><path d="M13 26c4 7 14 7 18 0"/>'}</svg>`;
const look = d => `<svg class="c-face c2" viewBox="0 0 44 44" width="44" height="44" aria-hidden="true"><circle cx="22" cy="22" r="22"/>${d}</svg>`;
const lens = '<circle cx="20" cy="20" r="8"/><path d="M26 26l6 6"/>', pen = '<path d="M13 31l2-7 13-13 5 5-13 13z"/>';

export const header = (ui, here) => { const at = ui.paths.findIndex(p => p.name === here);
  return `<a class="c-brand" href="./">${at < 0 ? face(0, 34) : face(at, 34)}<span>${at < 0 ? "The Data Path" : ui.esc(here)}</span></a><nav class="x-nav" aria-label="Site">${[["./", "Chats", !ui.page], ["?p=search", "Search", ui.page === "search"], ["?p=notes", "Notes", ui.page === "notes"]].map(([h, t, on]) => `<a href="${h}"${on ? ' aria-current="page"' : ""}>${t}</a>`).join("")}</nav>${me(ui)}`; };

const them = (t, c = "") => `<div class="c-msg ${c}">${t}</div>`, mine = t => `<div class="c-msg me">${t}</div>`;
export const landing = (ui, note) => `<main class="c-land"><div class="c-say"><h1>Learn data engineering, one message at a time.</h1>${ui.signIn(note)}<p class="c-small">${ui.privacy}</p></div>
<div class="c-talk">${ui.paths.map((p, i) => `<div class="c-turn">${face(i)}<div>${them(`<b>${ui.esc(p.name)}</b><small>${ui.esc(p.len)}</small>${ui.esc(p.about)}`)}</div></div>${i ? "" : mine("And if I already work in data?")}`).join("")}${mine("What do I do today?")}<div class="c-turn">${face(0)}<div>${them("I'll tell you every time you open the site. Sign in and we start.")}</div></div></div></main>`;

export const home = ui => `<main class="c-home"><div class="c-list">${ui.paths.map((p, i) => `<button type="button" data-path="${p.id}">${face(i)}<span><b>${ui.esc(p.name)}</b><small data-say="${p.id}"></small></span></button>`).join("")}<a href="?p=search">${look(lens)}<span><b>Search</b><small>Both paths and your notes</small></span></a><a href="?p=notes">${look(pen)}<span><b>Notes</b><small>Everything you wrote</small></span></a>${ui.account}</div>
<div class="c-room"><div class="c-log" aria-live="polite"></div><div class="c-foot"><div class="c-chips"></div><form><input type="search" aria-label="Search both paths and your notes" placeholder="Search for anything, such as joins"><button type="submit" aria-label="Search"><svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 20V4M5 11l7-7 7 7"/></svg></button></form></div></div></main>`;

export function onHome(ui) {
  const root = document.querySelector(".c-home"), log = root.querySelector(".c-log"), chips = root.querySelector(".c-chips"), form = root.querySelector("form"), esc = ui.esc;
  form.addEventListener("submit", e => { e.preventDefault(); const q = form.querySelector("input").value.trim(); if (q) location.href = "?p=search#q=" + encodeURIComponent(q); });
  let s, i = 0, asked = [], talking = false;
  const list = parts => `<ul>${parts.map(([t, href, c, note]) => `<li class="${c}"><a href="${esc(href)}"><i></i><span>${esc(t)}</span><small>${note}</small></a></li>`).join("")}</ul>`;
  // What the reader can ask, and the answers, all from their saved progress.
  const talk = {
    "What's left today?": () => { const left = s.next.parts.filter(p => !p.ok), min = left.reduce((a, p) => a + (p.minutes || 0), 0); return them(`${left.length} ${left.length === 1 ? "part" : "parts"}${min ? `, about ${min} minutes` : ""}.`) + them(list(left.map(p => [p.title, p.href, "", p.minutes ? p.minutes + " min" : ""])), "wide"); },
    "How far am I?": () => { const full = s.units.filter(u => u.done === u.total).length; return them(`You finished ${full} of ${s.units.length} ${s.unit.toLowerCase()}s. That is ${Math.round(s.done / s.total * 100)}% of the path.`) + them(`<div class="c-bars">${stagesOf(s).map(g => { const d = g.units.reduce((a, u) => a + u.done, 0), t = g.units.reduce((a, u) => a + u.total, 0); return `<p><span>${esc(g.name)}</span><small>${Math.round(d / t * 100)}%</small><i style="--w:${d / t * 100}%"></i></p>`; }).join("")}</div>`, "wide"); },
    "What comes after?": () => them(`The next three ${s.unit.toLowerCase()}s:`) + them(list(s.units.slice(s.next.n, s.next.n + 3).map(u => [u.title, u.href, "", `${s.unit} ${u.n}`])), "wide"),
    "Show every day": () => them("Here they are. Pick any one.") + them(`<div class="c-all">${stagesOf(s).map(g => `<h2>${esc(g.name)}</h2><div>${g.units.map(u => `<a href="${u.href}" class="${u.done === u.total ? "ok" : ""}"${u.n === s.next?.n ? ' aria-current="step"' : ""} aria-label="${s.unit} ${u.n}: ${esc(u.title)}" title="${esc(u.title)}">${u.n}</a>`).join("")}</div>`).join("")}</div>`, "wide"),
  };
  const turn = html => `<div class="c-turn">${face(i)}<div>${html}</div></div>`;
  const label = q => q === "Show every day" ? `Show every ${s.unit.toLowerCase()}` : q;
  const offer = () => { chips.innerHTML = s ? Object.keys(talk).filter(q => !asked.includes(q) && (s.next || !/today|after/.test(q)) && !(q === "What comes after?" && s.next.n >= s.units.length)).map(q => `<button type="button" data-q="${q}">${label(q)}</button>`).join("") : ""; };
  const hello = () => { const h = new Date().getHours(), n = s?.next; const hi = `${h < 12 ? "Good morning" : h < 18 ? "Good afternoon" : "Good evening"}, ${esc(ui.name.split(" ")[0])}.`;
    if (!s) return them("Your progress couldn't load, but the path is open.") + them(`<a class="c-go" href="?p=${ui.paths[i].id}">Open the path</a>`);
    if (!n) return them(hi) + them("You finished everything here. Well done.") + them(`<a class="c-go" href="?p=${s.id}">Look back</a>`);
    return them(`${hi} ${s.started ? `You're on ${s.unit.toLowerCase()} ${n.n} of ${s.units.length}.` : "Ready to start?"}`) + them(`<p>${esc(n.topic)}${n.minutes ? `, ${n.minutes} min` : ""}</p><h1>${esc(n.title)}</h1><a class="c-go" href="${esc(n.href)}">${s.started ? "Continue" : "Start"}</a>`, "next"); };
  chips.addEventListener("click", e => {
    const q = e.target.closest("[data-q]")?.dataset.q; if (!q || talking) return; talking = true; asked.push(q); const was = i;
    log.insertAdjacentHTML("beforeend", mine(esc(label(q))) + turn(them("<i></i><i></i><i></i>", "typing"))); offer();
    const last = log.lastElementChild; last.previousElementSibling.scrollIntoView({ block: "nearest" }); last.scrollIntoView({ block: "nearest" });
    setTimeout(() => { talking = false; if (was !== i || !last.isConnected) return; last.lastElementChild.innerHTML = talk[q](); last.previousElementSibling.scrollIntoView({ block: "start", behavior: matchMedia("(prefers-reduced-motion:reduce)").matches ? "auto" : "smooth" }); }, 550);
  });
  wireHome(ui, root, (now, path, switched) => {
    s = now; i = ui.paths.indexOf(path); if (switched) { asked = []; log.innerHTML = ""; }
    if (log.children.length > 1) { log.firstElementChild.lastElementChild.innerHTML = hello(); return; } // a conversation under way stays
    log.innerHTML = turn(hello()); offer();
  });
  const say = all => all.forEach(x => { const el = x && root.querySelector(`[data-say="${x.id}"]`); if (el) el.textContent = x.next ? x.next.title : "All done"; });
  ui.progress(say).then(say).catch(() => {});
}
export const onPage = wireMe;
export function onPath(ui, path, root, trail) {
  root.style.setProperty("--face", `var(--f${ui.paths.indexOf(path)})`);
  const foot = document.createElement("nav"); foot.className = "c-foot c-dock"; foot.setAttribute("aria-label", "Go on"); root.append(foot);
  addEventListener("click", e => { const d = foot.querySelector("details"); if (d?.open && (!d.contains(e.target) || e.target.closest("a"))) d.open = false; });
  addEventListener("keydown", e => { const d = foot.querySelector("details"); if (e.key === "Escape" && d?.open) { d.open = false; d.querySelector("summary").focus(); } });
  follow(root, trail, ({ t, n, k, day, before, after }) => {
    const open = foot.querySelector("details")?.open, done = day.parts.filter(p => p.ok).length;
    foot.innerHTML = `${before ? `<a href="${ui.esc(before.href)}">Back</a>` : ""}<details${open ? " open" : ""}><summary>${t.unit} ${n}<small>${done} of ${day.parts.length}</small></summary><ul>${day.parts.map((p, i) => `<li class="${p.ok ? "ok" : ""}"><a href="${ui.esc(p.href)}"${i === k ? ' aria-current="step"' : ""}><i></i><span>${ui.esc(p.title)}${p.ok ? hide(", done") : ""}</span></a></li>`).join("")}</ul></details>${after ? `<a class="c-on" href="${ui.esc(after.href)}"><small>${k < 0 ? (t.started ? "Continue" : "Start") : "Next"}</small><b>${ui.esc(after.title)}</b></a>` : ""}`;
  });
}
