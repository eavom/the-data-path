// Arcade: a path is one long level. A stage is a world, a day is a platform with a coin per part, and the hero stands where the reader is.
import { follow, hide, me, pick, stagesOf, wireHome, wireMe } from "./kit.js";

// Pictures drawn as text: a letter is a colour, a dot is empty.
const ink = { k: "#17142a", w: "#fff", r: "#ff4d5e", o: "#ff9d2e", y: "#ffd93b", d: "#c98a00", b: "#3b6cff", l: "#8fb0ff", g: "#22b85a", t: "#7ce08a" };
function art(rows, size, c = "") {
  const w = rows[0].length; let out = "";
  rows.forEach((row, y) => { for (let x = 0; x < w;) { const ch = row[x]; let n = 1; while (row[x + n] === ch) n++; if (ch !== ".") out += `<path fill="${ink[ch]}" d="M${x} ${y}h${n}v1h-${n}z"/>`; x += n; } });
  return `<svg class="${c}" viewBox="0 0 ${w} ${rows.length}" width="${w * size}" height="${rows.length * size}" shape-rendering="crispEdges" aria-hidden="true">${out}</svg>`;
}
const hero = ["....kk......", "...kyyk.....", "....kk......", ".kkkkkkkkkk.", "kbbbbbbbbbbk", "kbwwwwwwwwbk", "kbwkwwwwkwbk", "kbwkwwwwkwbk", "kbwwwwwwwwbk", "kbbbbbbbbbbk", ".krrrrrrrrk.", ".krrrrrrrrk.", ".kkkk..kkkk.", ".koo k.koo k".replace(/ /g, "")].map(r => r.padEnd(12, "."));
const coin = ["..kkkk..", ".kyyyyk.", "kyywdyyk", "kyywdyyk", "kyywdyyk", "kyywdyyk", ".kyyyyk.", "..kkkk.."];
const flag = ["kk........", "krrrrr....", "krrrrrrr..", "krrrrrrrr.", "krrrrrrr..", "krrrrr....", ...Array(12).fill("kk........")];
const cloud = ["......wwww......", "...wwwwwwww.....", ".wwwwwwwwwwwww..", "wwwwwwwwwwwwwwww"];
const Hero = s => art(hero, s, "g-hero"), Coin = s => art(coin, s, "g-coin");

const rise = n => [0, 1, 2, 1, 0, 2, 3, 1][n % 8];
// The level: one column per day. at is the day the hero stands on.
const level = (ui, s, at) => stagesOf(s).map((g, w) => g.units.map((u, i) => `<a class="g-col${u.n === at ? " now" : ""}${u.done === u.total ? " ok" : ""}" style="--h:${rise(u.n)}" href="${u.href}" aria-label="${s.unit} ${u.n}: ${ui.esc(u.title)}, ${u.done} of ${u.total} done">${i ? "" : `<span class="g-world" style="--n:${g.units.length}">World ${w + 1}<b>${ui.esc(g.name)}</b></span>`}${i === g.units.length - 1 && u.n !== at ? art(flag, 4, "g-flag") : ""}<span class="g-coins">${Array.from({ length: u.total - u.done }, () => Coin(2)).join("")}</span>${u.n === at ? Hero(5) : ""}<span class="g-land"><b>${u.n}</b></span></a>`).join("")).join("");
const sky = `<div class="g-sky" aria-hidden="true">${[[6, 9], [34, 20], [61, 7], [84, 17]].map(([x, y]) => `<i style="left:${x}%;top:${y}%">${art(cloud, 7)}</i>`).join("")}</div>`;

export const header = (ui, here) => `<a class="g-brand" href="./">${art(hero, 2.5)}DataStreak</a>${ui.nav()}${me(ui)}`;

export const landing = (ui, note) => {
  const names = ["SQL", "Python", "Spark"], fake = { unit: "Level", units: Array.from({ length: 24 }, (_, i) => ({ n: i + 1, topic: names[Math.floor(i / 5)] || "The cloud", title: "", href: "#", done: i < 3 ? 4 : 0, total: 4 })) };
  return `<main class="g-landing"><div class="g-stage">${sky}<div class="g-title"><h1>DataStreak</h1><p>Every study day is a level. Collect its coins and move on.</p>${ui.signIn(note)}</div><div class="g-level" aria-hidden="true" inert>${level(ui, fake, 4)}</div></div>
<div class="g-under"><ul>${ui.paths.map((p, i) => `<li class="g-box"><h2>${ui.esc(p.name)}</h2><b>${ui.esc(p.len)}</b><p>${ui.esc(p.about)}</p></li>`).join("")}</ul><p class="g-small">${ui.privacy}</p></div></main>`;
};

export const home = ui => `<main class="g-home"><div class="g-stage">${sky}<div class="g-hud">${pick(ui)}<p class="g-score"></p></div><div class="g-level" tabindex="0" role="region" aria-label="All levels"></div></div><div class="g-under"><div class="g-box g-talk" aria-live="polite"></div>${ui.status}</div></main>`;
export function onHome(ui) {
  const root = document.querySelector(".g-home"), map = root.querySelector(".g-level"), talk = root.querySelector(".g-talk"), score = root.querySelector(".g-score"); let was = "";
  wireHome(ui, root, (s, path) => {
    if (!s) { map.innerHTML = score.innerHTML = ""; talk.innerHTML = `<div><h1>The level couldn't load.</h1><a class="g-go" href="?p=${path.id}">${ui.icon("play", 20)}Open the path</a></div>`; return; }
    const n = s.next, stages = stagesOf(s), w = n ? stages.findIndex(g => g.units.some(u => u.n === n.n)) : 0;
    map.innerHTML = level(ui, s, n?.n);
    score.innerHTML = `${Coin(3)}<b>${s.done}</b> of ${s.total}${hide(" coins")}`;
    talk.innerHTML = n ? `<div><p>World ${w + 1}, ${s.unit.toLowerCase()} ${n.n}</p><h1>${ui.esc(n.title)}</h1><a class="g-go" href="${ui.esc(n.href)}">${ui.icon("play", 20)}${s.started ? "Continue" : "Start"}</a></div><ol>${n.parts.map(p => `<li class="${p.ok ? "ok" : ""}${p.href === n.href ? " at" : ""}"><a href="${ui.esc(p.href)}">${Coin(2.5)}<span>${ui.esc(p.title)}${p.ok ? hide(", collected") : ""}</span></a></li>`).join("")}</ol>` : `<div><h1>You win. Every coin is yours.</h1><a class="g-go" href="?p=${s.id}">Play again</a></div>`;
    const now = map.querySelector(".now"), key = s.id + n?.n; if (now && key !== was) { was = key; map.scrollLeft = now.offsetLeft - map.clientWidth * .36; }
  });
  // A mouse wheel walks along the level.
  map.addEventListener("wheel", e => { if (Math.abs(e.deltaY) <= Math.abs(e.deltaX)) return; const to = map.scrollLeft + e.deltaY; if (to < 0 || to > map.scrollWidth - map.clientWidth) return; e.preventDefault(); map.scrollLeft = to; }, { passive: false });
}
export const onPage = wireMe;
export function onPath(ui, path, root, trail) {
  const run = document.createElement("nav"); run.className = "g-run"; root.prepend(run);
  follow(root, trail, ({ t, n, k, day, s }) => {
    const at = k >= 0 ? k : Math.max(0, day.parts.findIndex(p => !p.ok));
    run.setAttribute("aria-label", `${t.unit} ${n}`);
    run.innerHTML = `<a class="g-day" href="${t.units[n - 1].href}">World ${s + 1}<b>${t.unit} ${n}</b></a><ol>${day.parts.map((p, i) => `<li><a href="${ui.esc(p.href)}" title="${ui.esc(p.title)}" class="${p.ok ? "ok" : ""}"${i === k ? ' aria-current="step"' : ""}>${i === at ? Hero(4) : p.ok ? "" : Coin(3)}<span><b>${i + 1}</b><em>${ui.esc(p.title)}</em>${p.ok ? hide(", done") : ""}</span></a></li>`).join("")}</ol>`;
  });
}
