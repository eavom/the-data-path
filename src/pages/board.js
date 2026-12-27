// The Learning Board: the streak, the Bytes, and where the reader is in every roadmap they're enrolled in.
import { avatar } from "../avatar.js";
import { REWARDS, size } from "../bytes.js";
import { db, esc } from "../firebase.js";
import { btn, icon } from "../icons.js";
import { readRanking } from "../ranking.js";
import { bytesIn, draw, share, title, ui } from "../shell.js";
import { calendar, streakOf } from "../streak.js";
import { stagesOf } from "../units.js";

const WEEKS = 18, long = d => new Date(d + "T12:00").toLocaleDateString(undefined, { weekday: "long", day: "numeric", month: "long" });
const pct = (a, b) => b ? Math.round(a / b * 100) : 0;
const KINDS = { step: "lessons", session: "study sessions", practice: "practice sets", test: "tests passed", project: "projects" };

// Every roadmap the reader is in, as one: how far, what they've finished, and the topics they've worked on.
function together(mine) {
  if (!mine.length) return "";
  const done = mine.reduce((n, x) => n + x.done, 0), total = mine.reduce((n, x) => n + x.total, 0), kinds = {};
  for (const x of mine) for (const [k, [d, t]] of Object.entries(x.kinds || {})) { const n = kinds[k] ??= [0, 0]; n[0] += d; n[1] += t; }
  const topics = mine.flatMap(x => stagesOf(x).map(g => ({ x, g, d: g.units.reduce((n, u) => n + u.done, 0), t: g.units.reduce((n, u) => n + u.total, 0) }))).filter(g => g.d);
  return `<section class="l-all"><div class="l-sum"><h2>All your learning</h2><p class="l-big"><b>${pct(done, total)}%</b> of ${mine.length === 1 ? "your roadmap" : `your ${mine.length} roadmaps`}</p>
<div class="l-mix" role="img" aria-label="${mine.map(x => `${esc(x.name)}: ${pct(x.done, x.total)}% done`).join(". ")}">${mine.map(x => `<i style="--c:${x.color};--p:${pct(x.done, x.total)}%;flex:${x.total}"></i>`).join("")}</div>
<ul class="l-key">${mine.map(x => `<li style="--c:${x.color}"><a href="?p=${x.id}">${esc(x.name)}</a> <b>${pct(x.done, x.total)}%</b></li>`).join("")}</ul></div>
<dl class="l-kinds">${Object.entries(KINDS).filter(([k]) => kinds[k]).map(([k, t]) => `<div><dt>${t}</dt><dd><b>${kinds[k][0]}</b> of ${kinds[k][1]}</dd></div>`).join("")}</dl>
<div class="l-know"><h3>What you've learned so far</h3>${topics.length ? `<ul>${topics.map(({ x, g, d, t }) => `<li style="--c:${x.color}"><a href="${(g.units.find(u => u.done < u.total) || g.units[0]).href}" title="${esc(x.name)}">${icon(d === t ? "check" : "clock", 16)}<span>${esc(g.name)}</span>${d === t ? "" : `<b>${pct(d, t)}%</b>`}</a></li>`).join("")}</ul>` : "<p>Finish your first part and its topic appears here.</p>"}</div></section>`;
}
// Everyone by their Bytes. r: undefined while it loads, null while the database has no ranking yet.
function ranking(r, bytes) {
  const head = `<h2>${icon("cup")}Ranking</h2>`, p = ui.my.data.public, own = p.keys?.[p.anon ? 1 : 0], self = place => ({ key: own, bytes, place });
  const row = x => { const me = x.key === own; return `<li class="${me ? "me" : ""}"><b>${x.place}</b>${avatar(me ? p.avatar : x.avatar, 40)}<span>${me ? `${esc(p.name)} <small>${p.anon ? "You, anonymous to others" : "You"}</small>` : x.name ? `<a href="?p=reader&name=${encodeURIComponent(x.name)}">${esc(x.name)}</a>` : `<span aria-label="Anonymous reader">••••••••</span>`}</span><em>${icon("bytes", 20)}${size(+x.bytes || 0)}</em></li>`; };
  const set = btn("edit", "Change username or avatar", 'class="tb"', "?p=settings#t-name");
  if (r === undefined) return `${head}<p role="status">Loading the ranking…</p>`;
  if (r === "offline") return `${head}<p>Couldn't load the ranking. Check your connection and reload the page.</p>`;
  if (!r) return `${head}<p>${ui.owner ? "Everyone who signs in appears here once the new database rules are published, which Push to Dev does. Until then you only see yourself." : "The ranking opens soon. Until then you only see yourself."}</p><ol>${row(self(1))}</ol>${set}`;
  return `${head}<p class="l-big">You're number <b>${r.place}</b> of ${r.count}</p><ol>${r.list.map(row).join("")}${r.list.some(x => x.key === own) ? "" : row(self(r.place))}</ol>${set}`;
}
export function boardPage() {
  title("Learning Board");
  draw('<main class="tdp-main l-main"><h1>Learning Board</h1><div id="l-root"><p class="tdp-wait" role="status">Loading your progress…</p></div></main>');
  const root = document.querySelector("#l-root"); let rank;
  const show = all => {
    const days = new Set([...Object.keys(ui.my.data.days), ...all.flatMap(s => s?.days || [])]), s = streakOf(days), bytes = bytesIn(all);
    const mine = all.map((x, i) => [x, ui.paths[i]]), on = mine.filter(([x, p]) => ui.my.data.enrolled[p.id] || x?.started), off = mine.filter(m => !on.includes(m));
    root.innerHTML = `${together(on.map(([x]) => x).filter(Boolean))}<div class="l-top"><section class="l-streak"><h2>${icon("flame")}Streak</h2><p class="l-big"><b>${s.now}</b> ${s.now === 1 ? "day" : "days"}</p><p>${s.today ? "Today counts already." : s.now ? "Finish one part today to keep it going." : "Finish one part today to start one."}${s.best > s.now ? ` Your longest was ${s.best}.` : ""}</p>
<div class="l-cal" role="img" aria-label="${days.size} study days in all. ${s.now} in a row now.">${calendar(days, WEEKS).map(w => `<span>${w.map(d => `<i class="${d.on ? "on" : s.rest.has(d.day) ? "rest" : ""}" title="${long(d.day)}${d.on ? ": studied" : s.rest.has(d.day) ? ": rest day" : ""}"></i>`).join("")}</span>`).join("")}</div><p class="n-mut">One missed day in seven is a rest day and doesn't end a streak.</p></section>
<section class="l-bytes"><h2>${icon("bytes")}Bytes</h2><p class="l-big"><b>${size(bytes).split(" ")[0]}</b> ${size(bytes).split(" ")[1]}</p><p>You earn Bytes for everything you finish. 1,024 make a KB.</p><details><summary>What earns how much</summary><table>${REWARDS.map(([t, n]) => `<tr><td>${t}</td><td>${size(n)}</td></tr>`).join("")}</table></details></section></div>
<section class="l-rank" id="l-rank" aria-live="polite">${ranking(rank, bytes)}</section>
<h2 class="l-h">Your roadmaps</h2>${on.length ? "" : `<p>You haven't enrolled in one yet. Pick one below to start.</p>`}
${on.map(([x, p]) => !x ? `<section class="rm" style="--c:${p.color}"><div class="rm-head"><h3>${esc(p.name)}</h3></div><div class="rm-body"><p>Couldn't load your progress here.</p>${btn("go", "Open it", 'class="tb"', "?p=" + p.id)}</div></section>` : `<section class="rm l-one" style="--c:${p.color}"><div class="rm-head"><h3>${esc(p.name)}</h3><p>${x.next ? `${x.unit} ${x.next.n} of ${x.units.length}` : "Finished"}</p><div class="rm-bar" role="img" aria-label="${pct(x.done, x.total)}% done">${x.units.map(u => `<i style="--p:${pct(u.done, u.total)}%"></i>`).join("")}</div></div>
<div class="rm-body"><div class="l-facts"><p><b>${pct(x.done, x.total)}%</b> done</p><p><b>${x.done}</b> of ${x.total} parts</p><p><b>${size(x.bytes)}</b> earned</p></div>
${x.next ? `<p class="l-next">Next: <b>${esc(x.next.title)}</b>${x.next.minutes ? ` <span>${x.next.minutes} min</span>` : ""}</p>${btn("play", x.started ? "Continue" : "Start", 'class="tb main"', esc(x.next.href))}` : `<p class="l-next"><b>You finished this roadmap.</b></p>${btn("go", "Look back", 'class="tb"', "?p=" + p.id)}`}
<ol class="l-stages">${stagesOf(x).map(g => { const d = g.units.reduce((n, u) => n + u.done, 0), t = g.units.reduce((n, u) => n + u.total, 0); return `<li class="${d === t ? "ok" : g.units.some(u => u.n === x.next?.n) ? "now" : ""}"><a href="${g.units[0].href}">${icon(d === t ? "check" : "roadmaps", 16)}<span>${esc(g.name)}</span><b>${pct(d, t)}%</b></a></li>`; }).join("")}</ol></div></section>`).join("")}
${off.length ? `<h2 class="l-h">${on.length ? "You could also take" : "Pick a roadmap"}</h2>${off.map(([, p]) => `<section class="rm l-off" style="--c:${p.color}"><div class="rm-head"><h3>${esc(p.name)}</h3><p>${esc(p.len)}</p></div><div class="rm-body"><p>${esc(p.about)}</p>${btn("play", "See it and enroll", 'class="tb"', "?p=" + p.id)}</div></section>`).join("")}` : ""}`;
  };
  // Asked once the fresh progress is there and sent; undefined until then, null when the database can't answer yet.
  const askRank = async all => { try { await share(); rank = await readRanking(db, bytesIn(all)); } catch { rank = "offline"; } show(all); };
  let last = null;
  const got = all => { last = all; show(all); };
  ui.progress(got).then(all => { got(all); if (!all.includes(null)) askRank(all); }).catch(() => { if (!last) root.innerHTML = `<p class="tdp-lead">Couldn't load your progress. Check your connection and reload the page.</p>`; });
  ui.my.watch(() => last && show(last));
}
