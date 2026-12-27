// Search across the roadmaps and the reader's own notes. Everything is matched in the browser; nothing typed here is sent anywhere.
import { collection, getDocs } from "firebase/firestore";
import { esc } from "./firebase.js";
import { loadIndexes } from "./content.js";
import { tagButton, tagLabel } from "./notebook.js";
import { btn } from "./icons.js";
import { placeInfo, placeOf } from "./places.js";

const KINDS = [["lesson", "Lessons"], ["practice", "Practice"], ["project", "Projects"], ["question", "Interview questions"], ["word", "Words"], ["resource", "Links and books"], ["other", "Setup, certificates and later topics"], ["note", "My notes"]];
const ONE = { lesson: "Lesson", practice: "Practice", project: "Project", question: "Interview question", word: "Word", resource: "Link or book", other: "More", note: "My note" };
const PAGE = 40;
const fold = s => String(s || "").normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
const wordStart = (text, w) => { for (let i = text.indexOf(w); i >= 0; i = text.indexOf(w, i + 1)) if (!i || !/[\p{L}\p{N}]/u.test(text[i - 1])) return true; return false; };

export async function loadSearch(db, uid, paths) {
  const items = [], topics = {}, notReady = [];
  const mine = c => getDocs(collection(db, "users", uid, c)).then(s => s.docs.map(d => ({ ...d.data(), id: d.id })));
  const [indexes, notes, tags, beginner] = await Promise.all([loadIndexes(db, paths), mine("notes"), mine("keywords"), mine("beginner")]);
  paths.forEach((p, i) => {
    if (!indexes[i]) return notReady.push(p.name);
    topics[p.id] = indexes[i].topics;
    for (const r of indexes[i].items) items.push({ kind: r.k, title: r.t, place: r.p, href: `?p=${p.id}${r.h}`, text: r.x || "", hidden: r.y || "", n: r.n, topic: r.g && p.id + ":" + r.g, src: p.id });
  });
  const tag = Object.fromEntries(tags.map(t => [t.id, t]));
  for (const n of notes) {
    const p = placeOf(n.id), at = p && placeInfo(p.path, p.place), first = n.text.split("\n")[0];
    items.push({ kind: "note", title: n.title || (first.length > 70 ? first.slice(0, 70) + "…" : first), place: at ? at.title : "Notes page", href: at ? at.href : `?p=notes&note=${encodeURIComponent(n.id)}`, text: n.text, hidden: "", src: p ? p.path : "notes", n: at?.n, topic: at?.topic && p.path + ":" + at.topic, tags: n.keywords.map(k => tag[k]).filter(Boolean) });
  }
  for (const d of beginner) for (const t of Object.values(d.story || {})) items.push({ kind: "note", title: "My story", place: "My story", href: "?p=beginner#story", text: t, hidden: "", src: "beginner" });
  for (const r of items) { r.fTitle = fold(r.title); r.fText = fold([r.text, r.hidden, ...(r.tags || []).map(t => t.name)].join("\n")); }
  return { items, topics, notReady, tags: tags.sort((a, b) => a.name.localeCompare(b.name)) };
}

export function find(items, f) {
  const q = fold(f.q).trim(), terms = !q ? [] : f.match === "phrase" ? [q.replace(/\s+/g, " ")] : [...new Set(q.split(/\s+/))];
  const out = [];
  for (const r of items) {
    if (f.src.length && !f.src.includes(r.src)) continue;
    if (f.kind.length && !f.kind.includes(r.kind)) continue;
    if (f.topic && r.topic !== f.topic) continue;
    if ((f.from || f.to) && !(r.n >= (f.from || 1) && r.n <= (f.to || Infinity))) continue;
    if (f.tags.length && !f.tags.every(id => (r.tags || []).some(t => t.id === id))) continue;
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

export function openSearch(db, uid, root, paths) {
  const SOURCES = [...paths.map(p => [p.id, p.name]), ["notes", "Notes page"]];
  const saved = new URLSearchParams(location.hash.slice(1)), many = k => saved.get(k)?.split(",").filter(Boolean) || [];
  let data = null, shown = PAGE, tags = new Set(many("tags"));
  const box = (name, v, label) => `<label class="s-box"><input type="checkbox" name="${name}" value="${v}"${many(name).includes(v) ? " checked" : ""}>${esc(label)}</label>`;
  root.innerHTML = `<main class="tdp-main tdp-nb tdp-search"><h1>Search</h1>
<form id="s-form" role="search"><label for="s-q">Search the roadmaps and your notes</label>
<div class="s-row"><input id="s-q" type="search" autocomplete="off" value="${esc(saved.get("q") || "")}">${btn("search", "Search", 'class="n-main tb"').replace('type="button"', 'type="submit"')}${btn("filter", "Advanced search", 'class="tb" id="s-adv" aria-controls="s-more"')}</div>
<div id="s-more" hidden>
<fieldset><legend>Words</legend>${[["all", "All of the words"], ["any", "Any of the words"], ["phrase", "The exact phrase"]].map(([v, t]) => `<label class="s-box"><input type="radio" name="match" value="${v}"${(saved.get("match") || "all") === v ? " checked" : ""}>${t}</label>`).join("")}<label class="s-box"><input type="checkbox" name="title" value="1"${saved.get("title") ? " checked" : ""}>Titles only</label></fieldset>
<fieldset><legend>Where</legend>${SOURCES.map(([v, t]) => box("src", v, t)).join("")}</fieldset>
<fieldset><legend>Type</legend>${KINDS.map(([v, t]) => box("kind", v, t)).join("")}</fieldset>
<div class="s-row s-two"><div><label for="s-topic">Topic</label><select id="s-topic"><option value="">All topics</option></select></div>
<fieldset><legend>Day or week</legend><div class="s-row"><label for="s-from">From</label><input id="s-from" type="number" min="1" max="48" inputmode="numeric" value="${esc(saved.get("from") || "")}"><label for="s-to">to</label><input id="s-to" type="number" min="1" max="48" inputmode="numeric" value="${esc(saved.get("to") || "")}"></div></fieldset></div>
<div id="s-wordbox" hidden><div class="n-label" id="s-wl">Note tags</div><div id="s-words" class="n-chips" role="group" aria-labelledby="s-wl"></div></div>
${btn("close", "Clear filters", 'class="tb" id="s-clear"')}</div></form>
<p id="s-msg" class="n-mut" role="status">Loading…</p><div id="s-list"></div></main>`;
  const $ = id => root.querySelector("#" + id), form = $("s-form");
  const checked = n => [...form.querySelectorAll(`[name=${n}]:checked`)].map(e => e.value);
  const filters = () => ({ q: $("s-q").value, match: checked("match")[0] || "all", title: checked("title").length > 0, src: checked("src"), kind: checked("kind"), topic: $("s-topic").value, from: +$("s-from").value || 0, to: +$("s-to").value || 0, tags: [...tags] });
  const narrowed = f => f.match !== "all" || f.title || f.src.length || f.kind.length || f.topic || f.from || f.to || f.tags.length;
  const more = on => { $("s-more").hidden = !on; $("s-adv").setAttribute("aria-expanded", on); };

  function drawWords() { $("s-wordbox").hidden = !data.tags.length; $("s-words").innerHTML = data.tags.map(t => tagButton(t, tags.has(t.id), "tag")).join(""); }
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
    $("s-list").innerHTML = found.slice(0, shown).map(r => `<article class="s-hit"><h2><a href="${esc(r.href)}">${mark(r.title, terms)}</a></h2><div class="n-mut">${ONE[r.kind]} · ${esc(r.src === "notes" ? r.place : path[r.src] + " · " + r.place)}</div>${r.tags?.length ? `<div class="n-chips">${r.tags.map(tagLabel).join("")}</div>` : ""}${snippet(r, terms)}</article>`).join("")
      + (found.length > shown ? btn("down", "Show more results", 'class="tb" id="s-next"') : "");
  }

  let timer; const again = () => { shown = PAGE; draw(); };
  form.addEventListener("submit", e => { e.preventDefault(); clearTimeout(timer); again(); });
  form.addEventListener("input", () => { clearTimeout(timer); timer = setTimeout(again, 200); });
  $("s-adv").addEventListener("click", () => more($("s-more").hidden));
  $("s-clear").addEventListener("click", () => {
    form.querySelectorAll("[type=checkbox]").forEach(e => { e.checked = false; }); form.querySelector("[name=match][value=all]").checked = true;
    $("s-topic").value = $("s-from").value = $("s-to").value = ""; tags.clear(); drawWords(); again();
  });
  root.addEventListener("click", e => {
    const w = e.target.closest("[data-nb=tag]");
    if (w) { const id = w.dataset.id; tags.has(id) ? tags.delete(id) : tags.add(id); drawWords(); root.querySelector(`#s-words [data-id="${CSS.escape(id)}"]`)?.focus(); again(); }
    if (e.target.closest("#s-next")) { const at = shown; shown += PAGE; draw(); root.querySelectorAll(".s-hit a")[at]?.focus(); }
  });

  $("s-q").focus();
  loadSearch(db, uid, paths).then(d => {
    data = d; tags = new Set([...tags].filter(id => d.tags.some(t => t.id === id)));
    $("s-topic").insertAdjacentHTML("beforeend", paths.filter(p => d.topics[p.id]).map(p => `<optgroup label="${esc(p.name)}">${d.topics[p.id].map(([id, n]) => `<option value="${esc(p.id + ":" + id)}">${esc(n)}</option>`).join("")}</optgroup>`).join(""));
    $("s-topic").value = saved.get("topic") || ""; if ($("s-topic").selectedIndex < 0) $("s-topic").value = "";
    drawWords(); more(narrowed(filters()) || saved.get("adv") === "1"); draw();
  }).catch(() => { $("s-msg").textContent = "Couldn't load the search. Check your connection and reload the page."; });
}
