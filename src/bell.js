// The bell: what happened that concerns the reader, in every theme's bar. Three sources make one list:
// what the site knows by itself (the Squads they're in), their own inbox, and mentions of big Squads (calls/{squad}/notes, written once for all).
// What was seen is users/{uid}/me/bell. src/share.js and src/squads.js write what's read here.
import { collection, limit, onSnapshot, orderBy, query } from "firebase/firestore";
import { avatar } from "./avatar.js";
import { db, esc } from "./firebase.js";
import { btn, icon } from "./icons.js";
import { squadHref } from "./mention.js";
import { nameOf } from "./others.js";
import { placeInfo, placeOf } from "./places.js";
import { readShared } from "./share.js";
import { ui } from "./shell.js";
import { ALL, fixed, given, inKey, link, person, since } from "./squads.js";
import { quotesIn } from "./spots.js";

const INBOX = 20, CALLS = 5;
export const bellButton = `<button type="button" id="tdp-bell" class="x-bell" aria-haspopup="dialog" aria-expanded="false" aria-label="Notifications">${icon("bell", 21)}<b hidden></b></button>`;
const noteOfShared = id => id.slice(id.indexOf("~") + 1);
const ms = t => t?.toMillis?.() ?? 0;
function ago(t) {
  const s = (Date.now() - t) / 1000, f = new Intl.RelativeTimeFormat(undefined, { numeric: "auto" });
  return s < 90 ? "just now" : s < 5400 ? f.format(-Math.round(s / 60), "minute") : s < 129600 ? f.format(-Math.round(s / 3600), "hour") : s < 2592000 ? f.format(-Math.round(s / 86400), "day") : new Date(t).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" });
}

let state;
export function startBell() {
  const uid = ui.user.uid, parts = { inbox: [] }, listeners = new Set(), notes = new Map();
  const tell = () => { count(); for (const fn of listeners) fn(); };
  // A shared note is read once per page. Nothing comes back for one that was deleted or no longer shared.
  const note = id => { if (!notes.has(id)) notes.set(id, readShared(db, id).then(n => { const s = notes.get(id); if (s) s.now = n; return n; }, () => { const s = notes.get(id); if (s) s.now = null; return null; })); return notes.get(id); };
  let set = false; // is it known what the owner changed about Squads?
  state = {
    note, watch: fn => listeners.add(fn),
    // Newest first, one line for each note.
    get list() {
      const from = set ? given(ui).map(s => ({ id: inKey(ui, s), kind: "in", squad: s.id, name: s.name, at: since(ui, s) })) : [], had = new Set();
      return [...Object.values(parts).flat(), ...from].filter(x => x.kind !== "mention" || (!had.has(x.id) && had.add(x.id))).sort((a, b) => b.at - a.at);
    },
    // Ids of those not seen yet. What the site says by itself counts once, however long ago it was.
    get fresh() { const s = ui.my.data.bell; return state.list.filter(x => x.kind === "in" ? !s[x.id] : x.at > (s.seen || 0)); },
    seen() { const f = state.fresh; if (!f.length) return; ui.my.set("bell", { seen: Math.max(ui.my.data.bell.seen || 0, ...f.filter(x => x.kind !== "in").map(x => x.at)), ...Object.fromEntries(f.filter(x => x.kind === "in").map(x => [x.id, 1])), at: Date.now() }); count(); },
    // Notes of others at one place of a roadmap that are here already; the rest are fetched and told about.
    here(path, place) {
      const ids = state.list.filter(x => x.kind === "mention").map(x => x.id).concat(state.extra || []).filter(id => { const p = placeOf(noteOfShared(id)); return p?.path === path && p.place === place; });
      const all = [...new Set(ids)].map(id => { const n = note(id); if (!("now" in n)) n.then(tell); return n.now; });
      return all.filter(Boolean);
    },
  };
  const hear = (key, q, read) => onSnapshot(q, s => { parts[key] = s.docs.map(d => ({ id: d.id, ...read(d.data({ serverTimestamps: "estimate" })) })).filter(x => x.from !== uid && x.at); tell(); }, () => { /* the rules don't know it yet */ });
  const start = () => {
    hear("inbox", query(collection(db, "inbox", uid, "items"), orderBy("at", "desc"), limit(INBOX)), d => ({ ...d, at: ms(d.at) }));
    for (const s of given(ui)) if (s.id === ALL || s.path) { const from = since(ui, s); // not what was said before they came
      hear(s.id, query(collection(db, "calls", s.id, "notes"), orderBy("at", "desc"), limit(CALLS)), d => ({ kind: "mention", via: s.name, from: d.from, at: ms(d.at) > from ? ms(d.at) : 0 })); }
  };
  ui.my.ready.then(() => link(db, ui)).finally(() => { set = true; start(); tell(); });
  ui.my.watch(() => count()); tell(); return state;
}
export const bell = () => state;

function count() {
  const b = document.querySelector("#tdp-bell"); if (!b || !state) return; const n = state.fresh.length, t = b.querySelector("b");
  t.textContent = n > 9 ? "9+" : n; t.hidden = !n; b.setAttribute("aria-label", n ? `Notifications, ${n} new` : "Notifications"); if (!document.querySelector("#tdp-bells")) return; fill();
}

// Where a mention opens: its place in the roadmap, or a page of its own when the reader isn't in that roadmap.
export function sharedHref(id) {
  const p = placeOf(noteOfShared(id)); if (!p || !ui.paths.some(x => x.id === p.path) || !ui.my.data.enrolled[p.path]) return `?p=note&id=${encodeURIComponent(id)}`;
  return placeInfo(p.path, p.place).href.replace("#", `&shared=${encodeURIComponent(id)}#`);
}
const short = t => t.length > 90 ? t.slice(0, 90) + "…" : t;
async function row(x, fresh) {
  const on = fresh.has(x.id) ? ' class="new"' : "", time = x.at > 1e11 ? `<small>${esc(ago(x.at))}</small>` : "", squad = `<a href="${squadHref(x.squad)}">@${esc(fixed(ui, x.squad)?.name || x.name)}</a>`;
  if (x.kind === "in") return `<li${on}><i>${icon("squad")}</i><div><p>You're in ${squad}</p>${time}</div></li>`;
  const p = await person(db, x.from), face = avatar(p?.avatar || "", 36), who = `<b>${esc(nameOf(p))}</b>`;
  if (x.kind === "added") return `<li${on}>${face}<div><p>${who} added you to ${squad}</p>${time}</div></li>`;
  const n = await state.note(x.id); if (!n) return `<li>${face}<div><p>${who} mentioned you in a note that isn't shared any more</p>${time}</div></li>`;
  const you = n.to.includes(ui.user.uid), at = n.squads.map((s, i) => "@" + n.labels[i]), words = n.title || n.text.replace(/“[\s\S]+?”/g, " ").trim() || quotesIn(n.text)[0] || "";
  return `<li${on}>${face}<div><p>${who} <a href="${esc(sharedHref(x.id))}">mentioned ${you ? "you" : esc(x.via ? "@" + x.via : at.filter(t => t !== "@" + ALL).join(", "))} in a note</a></p><p class="bl-t">${esc(short(words))}</p><small>${[n.where && esc(n.where), esc(ago(x.at))].filter(Boolean).join(" · ")}</small></div></li>`;
}
let drawn = 0, fresh;
async function fill() {
  const list = document.querySelector("#tdp-bells ul"), turn = ++drawn; if (!list) return;
  for (const x of state.fresh) fresh.add(x.id);
  const rows = await Promise.all(state.list.map(x => row(x, fresh))); if (turn !== drawn || !list.isConnected) return;
  list.innerHTML = rows.join(""); state.seen();
}
// The button is in the theme's bar, wherever that is; the panel opens beside it.
const button = () => document.querySelector("#tdp-bell"), panel = () => document.querySelector("#tdp-bells");
const shut = back => { panel()?.remove(); button()?.setAttribute("aria-expanded", false); if (back) button()?.focus(); };
let heard = false;
export function wireBell() {
  const b = button(); if (!b) return;
  b.addEventListener("click", () => {
    if (panel()) return shut();
    fresh = new Set(); const e = document.createElement("div"), r = b.getBoundingClientRect(), up = r.top > innerHeight / 2; e.id = "tdp-bells"; e.setAttribute("role", "dialog"); e.setAttribute("aria-label", "Notifications"); e.tabIndex = -1;
    e.innerHTML = `<h2>Notifications</h2><ul><li class="n-mut">Loading…</li></ul>${btn("squad", "Squads", 'class="tb"', "?p=squads")}`;
    document.body.append(e); const w = e.offsetWidth; e.style.left = Math.max(8, Math.min(r.right - w, innerWidth - w - 8)) + "px"; e.style[up ? "bottom" : "top"] = (up ? innerHeight - r.top : r.bottom) + 8 + "px"; e.style.maxHeight = (up ? r.top : innerHeight - r.bottom) - 20 + "px";
    b.setAttribute("aria-expanded", true); e.focus({ preventScroll: true }); fill();
    e.addEventListener("click", x => { const a = x.target.closest("a"); if (a && !(x.ctrlKey || x.metaKey || x.shiftKey)) shut(); });
  });
  count(); if (heard) return; heard = true; // a page may draw its bar more than once
  addEventListener("pointerdown", e => { if (panel() && !panel().contains(e.target) && !button()?.contains(e.target)) shut(); });
  addEventListener("keydown", e => { if (e.key === "Escape" && panel()) shut(panel().contains(document.activeElement)); });
}
