// Search across both paths and the reader's own notes. Everything is matched in the browser; nothing typed here is sent anywhere.
import { collection, doc, getDocFromServer, getDocs } from "firebase/firestore";
import { esc } from "./firebase.js";
import { PATHS } from "./paths.js";

const KINDS = [["lesson", "Lessons"], ["practice", "Practice"], ["project", "Projects"], ["question", "Interview questions"], ["word", "Words"], ["resource", "Links and books"], ["other", "Setup, certificates and later topics"], ["note", "My notes"]];
const ONE = { lesson: "Lesson", practice: "Practice", project: "Project", question: "Interview question", word: "Word", resource: "Link or book", other: "More", note: "My note" };
const PAGE = 40;
const SOURCES = [...PATHS.map(p => [p.id, p.name]), ["notes", "Notes page"]];
const fold = s => String(s || "").normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
const wordStart = (text, w) => { for (let i = text.indexOf(w); i >= 0; i = text.indexOf(w, i + 1)) if (!i || !/[\p{L}\p{N}]/u.test(text[i - 1])) return true; return false; };

async function load(db, uid) {
  const items = [], topics = {}, notReady = [], names = {};
  const mine = c => getDocs(collection(db, "users", uid, c)).then(s => s.docs.map(d => ({ id: d.id, ...d.data() })));
  const [pages, notes, keywords, roadmap, beginner] = await Promise.all([
    Promise.all(PATHS.map(p => getDocFromServer(doc(db, "content", p.id)))), mine("notes"), mine("keywords"), mine("roadmap"), mine("beginner")]);
  PATHS.forEach((p, i) => {
    const raw = pages[i].exists() && new DOMParser().parseFromString(pages[i].data().html, "text/html").querySelector("#tdp-index");
    if (!raw) return notReady.push(p.name);
    const index = JSON.parse(raw.textContent);
    topics[p.id] = index.topics;
    for (const r of index.items) { if (r.i) names[r.i] = r.t; items.push({ kind: r.k, title: r.t, place: r.p, href: `?p=${p.id}${r.h}`, text: r.x || "", hidden: r.y || "", n: r.n, topic: r.g && p.id + ":" + r.g, src: p.id }); }
  });
  const word = Object.fromEntries(keywords.map(k => [k.id, k]));
  for (const n of notes) items.push({ kind: "note", title: n.title || "Untitled note", place: "Notes page", href: `?p=notes&note=${encodeURIComponent(n.id)}`, text: n.text, hidden: "", src: "notes", words: n.keywords.map(k => word[k]).filter(Boolean) });
  for (const d of roadmap) if (d.id.startsWith("n_") && (d.t || d.l)) { const id = d.id.slice(2); items.push({ kind: "note", title: names[id] || "Revision note", place: "Revision notes", href: `?p=roadmap&open=${encodeURIComponent(id)}#notes`, text: [d.t, d.l].filter(Boolean).join("\n"), hidden: "", src: "roadmap" }); }
  for (const d of beginner) {
    for (const [day, t] of Object.entries(d.note || {})) items.push({ kind: "note", title: "Note for day " + day, place: "Day " + day, href: "?p=beginner#day-" + day, text: t, hidden: "", n: +day, src: "beginner" });
    for (const t of Object.values(d.story || {})) items.push({ kind: "note", title: "My story", place: "My story", href: "?p=beginner#story", text: t, hidden: "", src: "beginner" });
  }
  for (const r of items) { r.fTitle = fold(r.title); r.fText = fold([r.text, r.hidden, ...(r.words || []).map(w => w.name)].join("\n")); }
  return { items, topics, notReady, keywords: keywords.sort((a, b) => a.name.localeCompare(b.name)) };
}

export function find(items, f) {
  const q = fold(f.q).trim(), terms = !q ? [] : f.match === "phrase" ? [q.replace(/\s+/g, " ")] : [...new Set(q.split(/\s+/))];
  const out = [];
  for (const r of items) {
    if (f.src.length && !f.src.includes(r.src)) continue;
    if (f.kind.length && !f.kind.includes(r.kind)) continue;
    if (f.topic && r.topic !== f.topic) continue;
    if ((f.from || f.to) && !(r.n >= (f.from || 1) && r.n <= (f.to || Infinity))) continue;
    if (f.words.length && !f.words.every(id => (r.words || []).some(w => w.id === id))) continue;
    let score = 0, hits = 0;
    for (const t of terms) {
      const a = r.fTitle.includes(t), b = !f.title && r.fText.includes(t);
      if (a || b) hits++;
      score += (a ? (wordStart(r.fTitle, t) ? 12 : 5) : 0) + (b ? (wordStart(r.fText, t) ? 3 : 1) : 0);
    }
    if (terms.length && (f.match === "any" ? !hits : hits < terms.length)) continue;
    if (q && r.fTitle === q) score += 30; else if (q && r.fTitle.startsWith(q)) score += 8;
    out.push([score + hits * 4, r]);
  }
  return { terms, found: out.sort((a, b) => b[0] - a[0]).map(x => x[1]) };
}

function mark(text, terms) {
  if (!terms.length) return esc(text);
  const re = new RegExp("(" + terms.map(t => t.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).sort((a, b) => b.length - a.length).join("|") + ")", "gi");
  return text.split(re).map((s, i) => i % 2 ? `<mark>${esc(s)}</mark>` : esc(s)).join("");
}
function snippet(r, terms) {
  const text = r.text.replace(/\s+/g, " "), low = text.toLowerCase();
  const at = Math.min(...terms.map(t => low.indexOf(t)).filter(i => i >= 0), Infinity), from = at === Infinity || at < 90 ? 0 : text.indexOf(" ", at - 70) + 1;
  const cut = text.slice(from, from + 210);
  return cut ? `<p>${from ? "… " : ""}${mark(cut, terms)}${from + 210 < text.length ? " …" : ""}</p>` : r.hidden ? `<p class="n-mut">Open it to see the answer.</p>` : "";
}

export function openSearch(db, uid, root) {
  const saved = new URLSearchParams(location.hash.slice(1)), many = k => saved.get(k)?.split(",").filter(Boolean) || [];
  let data = null, shown = PAGE, words = new Set(many("words"));
  const box = (name, v, label) => `<label class="s-box"><input type="checkbox" name="${name}" value="${v}"${many(name).includes(v) ? " checked" : ""}>${esc(label)}</label>`;
  root.innerHTML = `<main class="tdp-main tdp-notes tdp-search"><h1>Search</h1>
<form id="s-form" role="search"><label for="s-q">Search both paths and your notes</label>
<div class="s-row"><input id="s-q" type="search" autocomplete="off" value="${esc(saved.get("q") || "")}"><button type="submit" class="n-main">Search</button><button type="button" id="s-adv" aria-controls="s-more">Advanced search</button></div>
<div id="s-more" hidden>
<fieldset><legend>Words</legend>${[["all", "All of the words"], ["any", "Any of the words"], ["phrase", "The exact phrase"]].map(([v, t]) => `<label class="s-box"><input type="radio" name="match" value="${v}"${(saved.get("match") || "all") === v ? " checked" : ""}>${t}</label>`).join("")}<label class="s-box"><input type="checkbox" name="title" value="1"${saved.get("title") ? " checked" : ""}>Titles only</label></fieldset>
<fieldset><legend>Where</legend>${SOURCES.map(([v, t]) => box("src", v, t)).join("")}</fieldset>
<fieldset><legend>Type</legend>${KINDS.map(([v, t]) => box("kind", v, t)).join("")}</fieldset>
<div class="s-row s-two"><div><label for="s-topic">Topic</label><select id="s-topic"><option value="">All topics</option></select></div>
<fieldset><legend>Day or week</legend><div class="s-row"><label for="s-from">From</label><input id="s-from" type="number" min="1" max="48" inputmode="numeric" value="${esc(saved.get("from") || "")}"><label for="s-to">to</label><input id="s-to" type="number" min="1" max="48" inputmode="numeric" value="${esc(saved.get("to") || "")}"></div></fieldset></div>
<div id="s-wordbox" hidden><div class="n-label" id="s-wl">Note keywords</div><div id="s-words" class="n-chips" role="group" aria-labelledby="s-wl"></div></div>
<button type="button" id="s-clear">Clear filters</button></div></form>
<p id="s-msg" class="n-mut" role="status">Loading…</p><div id="s-list"></div></main>`;
  const $ = id => root.querySelector("#" + id), form = $("s-form");
  const checked = n => [...form.querySelectorAll(`[name=${n}]:checked`)].map(e => e.value);
  const filters = () => ({ q: $("s-q").value, match: checked("match")[0] || "all", title: checked("title").length > 0, src: checked("src"), kind: checked("kind"), topic: $("s-topic").value, from: +$("s-from").value || 0, to: +$("s-to").value || 0, words: [...words] });
  const narrowed = f => f.match !== "all" || f.title || f.src.length || f.kind.length || f.topic || f.from || f.to || f.words.length;
  const more = on => { $("s-more").hidden = !on; $("s-adv").setAttribute("aria-expanded", on); };

  function drawWords() { $("s-wordbox").hidden = !data.keywords.length; $("s-words").innerHTML = data.keywords.map(k => `<button type="button" class="n-chip" data-c="${k.color}" data-word="${esc(k.id)}" aria-pressed="${words.has(k.id)}">${words.has(k.id) ? "✓ " : ""}${esc(k.name)}</button>`).join(""); }
  // Kept after the # so going back to the search restores it, and so it never leaves the browser.
  function remember(f) {
    const p = new URLSearchParams();
    for (const [k, v] of Object.entries(f)) { const s = Array.isArray(v) ? v.join(",") : v === true ? "1" : v ? String(v) : ""; if (s && !(k === "match" && s === "all")) p.set(k, s); }
    history.replaceState(null, "", location.pathname + location.search + (p.size ? "#" + p : ""));
  }
  function draw() {
    if (!data) return;
    const f = filters(); remember(f);
    const gap = data.notReady.length ? ` ${data.notReady.join(" and ")} can't be searched yet.` : "";
    if (!f.q.trim() && !narrowed(f)) { $("s-msg").textContent = "Type a word, such as window function or Airflow." + gap; $("s-list").innerHTML = ""; return; }
    if (f.from && f.to && f.from > f.to) { $("s-msg").textContent = "The first day or week should come before the last one."; $("s-list").innerHTML = ""; return; }
    const { terms, found } = find(data.items, f);
    $("s-msg").textContent = (found.length ? `${found.length} ${found.length === 1 ? "result" : "results"}.` : narrowed(f) ? "Nothing found. Try fewer words or clear a filter." : "Nothing found. Try fewer or different words.") + gap;
    const path = Object.fromEntries(SOURCES);
    $("s-list").innerHTML = found.slice(0, shown).map(r => `<article class="s-hit"><h2><a href="${esc(r.href)}">${mark(r.title, terms)}</a></h2><div class="n-mut">${ONE[r.kind]} · ${esc(r.src === "notes" ? r.place : path[r.src] + " · " + r.place)}</div>${r.words?.length ? `<div class="n-chips">${r.words.map(w => `<span class="n-chip" data-c="${w.color}">${esc(w.name)}</span>`).join("")}</div>` : ""}${snippet(r, terms)}</article>`).join("")
      + (found.length > shown ? `<button type="button" id="s-next">Show more results</button>` : "");
  }

  let timer; const again = () => { shown = PAGE; draw(); };
  form.addEventListener("submit", e => { e.preventDefault(); clearTimeout(timer); again(); });
  form.addEventListener("input", () => { clearTimeout(timer); timer = setTimeout(again, 200); });
  $("s-adv").addEventListener("click", () => more($("s-more").hidden));
  $("s-clear").addEventListener("click", () => {
    form.querySelectorAll("[type=checkbox]").forEach(e => { e.checked = false; }); form.querySelector("[name=match][value=all]").checked = true;
    $("s-topic").value = $("s-from").value = $("s-to").value = ""; words.clear(); drawWords(); again();
  });
  root.addEventListener("click", e => {
    const w = e.target.closest("[data-word]");
    if (w) { const id = w.dataset.word; words.has(id) ? words.delete(id) : words.add(id); drawWords(); root.querySelector(`[data-word="${CSS.escape(id)}"]`)?.focus(); again(); }
    if (e.target.id === "s-next") { const at = shown; shown += PAGE; draw(); root.querySelectorAll(".s-hit a")[at]?.focus(); }
  });

  $("s-q").focus();
  load(db, uid).then(d => {
    data = d; words = new Set([...words].filter(id => d.keywords.some(k => k.id === id)));
    $("s-topic").insertAdjacentHTML("beforeend", PATHS.filter(p => d.topics[p.id]).map(p => `<optgroup label="${esc(p.name)}">${d.topics[p.id].map(([id, n]) => `<option value="${esc(p.id + ":" + id)}">${esc(n)}</option>`).join("")}</optgroup>`).join(""));
    $("s-topic").value = saved.get("topic") || ""; if ($("s-topic").selectedIndex < 0) $("s-topic").value = "";
    drawWords(); more(narrowed(filters()) || saved.get("adv") === "1"); draw();
  }).catch(() => { $("s-msg").textContent = "Couldn't load the search. Check your connection and reload the page."; });
}
