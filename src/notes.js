// Notes: a reader's own notes for the whole site, each filed under one or more coloured keywords.
import { collection, doc, onSnapshot, setDoc, writeBatch } from "firebase/firestore";
import { esc } from "./firebase.js";

const COLORS = ["Red", "Orange", "Yellow", "Green", "Teal", "Blue", "Purple", "Pink"];
const MAX_KEYWORDS = 20;
const byName = (a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: "base" });
const when = t => new Date(t).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" });

export function openNotes(db, uid, root, wanted) {
  const notesCol = collection(db, "users", uid, "notes"), wordsCol = collection(db, "users", uid, "keywords");
  let notes = [], words = [], loaded = { notes: false, words: false };
  let picked = new Set(), filter = new Set(), search = "", editing = null, saving = false;
  let editWord = null, sure = null, went = false;

  root.innerHTML = `<main class="tdp-main tdp-notes"><h1>Notes</h1>
<p class="tdp-lead">Your own notes, filed under keywords. Other readers can't see them.</p>
<p id="n-load" role="status">Loading your notes…</p>
<div id="n-body" hidden>
<section aria-labelledby="n-kh"><h2 id="n-kh">Keywords</h2>
<form id="k-form" class="n-row"><label for="k-name">New keyword</label><input id="k-name" maxlength="40" autocomplete="off" placeholder="For example, window functions">
<fieldset class="n-colors"><legend>Colour</legend>${COLORS.map((c, i) => `<label class="n-dot" data-c="${i}" title="${c}"><input type="radio" name="k-color" value="${i}" aria-label="${c}"${i === 5 ? " checked" : ""}></label>`).join("")}</fieldset>
<button type="submit" id="k-add">Add keyword</button><button type="button" id="k-cancel" hidden>Cancel</button></form>
<p id="k-msg" class="tdp-msg" role="status" hidden></p><div id="k-list" class="n-chips"></div></section>
<section aria-labelledby="n-fh"><h2 id="n-fh">New note</h2>
<form id="n-form"><label for="n-title">Title</label><input id="n-title" maxlength="200" autocomplete="off">
<label for="n-text">Note</label><textarea id="n-text" rows="6" maxlength="20000"></textarea>
<div id="n-pl" class="n-label">Keywords, at least one</div><div id="n-pick" class="n-chips" role="group" aria-labelledby="n-pl"></div>
<div class="n-row"><button type="submit" id="n-save" class="n-main">Save note</button><button type="button" id="n-cancel" hidden>Cancel</button></div>
<p id="n-msg" class="tdp-msg" role="status" hidden></p></form></section>
<section aria-labelledby="n-lh"><h2 id="n-lh">All notes</h2><label for="n-q">Search</label><input id="n-q" type="search" autocomplete="off">
<div id="n-filter" class="n-chips" role="group" aria-label="Show only notes with these keywords"></div><div id="n-list"></div></section></div></main>`;

  const $ = id => root.querySelector("#" + id);
  const say = (id, t) => { $(id).textContent = t; $(id).hidden = !t; };
  const word = id => words.find(w => w.id === id);
  const label = w => `<span class="n-chip" data-c="${w.color}">${esc(w.name)}</span>`;
  const toggle = (w, on, act) => `<button type="button" class="n-chip" data-c="${w.color}" data-act="${act}" data-id="${esc(w.id)}" aria-pressed="${on}">${on ? "✓ " : ""}${esc(w.name)}</button>`;
  const uses = id => notes.filter(n => n.keywords.includes(id));
  const failed = e => e.code === "permission-denied"
    ? "Couldn't save. The site's privacy rules may need updating by the site owner."
    : "Couldn't save. Check your connection and try again.";

  function drawWords() {
    $("k-list").innerHTML = words.length ? words.map(w => `<span class="n-word">${label(w)}<button type="button" data-act="k-edit" data-id="${esc(w.id)}" aria-label="Edit ${esc(w.name)}">Edit</button><button type="button" data-act="k-del" data-id="${esc(w.id)}" aria-label="Delete ${esc(w.name)}">${sure === "k:" + w.id ? "Click again to delete" : "Delete"}</button></span>`).join("")
      : `<p class="n-mut">No keywords yet. Add one above, then use it on your notes.</p>`;
  }
  function drawPick() {
    picked = new Set([...picked].filter(word));
    $("n-pick").innerHTML = words.length ? words.map(w => toggle(w, picked.has(w.id), "pick")).join("") : `<p class="n-mut">Add a keyword first. Every note needs one.</p>`;
  }
  function drawList() {
    filter = new Set([...filter].filter(id => word(id) && uses(id).length));
    $("n-filter").innerHTML = words.filter(w => uses(w.id).length).map(w => toggle(w, filter.has(w.id), "filter")).join("");
    const q = search.trim().toLowerCase();
    const shown = notes.filter(n => [...filter].every(id => n.keywords.includes(id))
      && (!q || (n.title + "\n" + n.text + "\n" + n.keywords.map(id => word(id)?.name || "").join("\n")).toLowerCase().includes(q)));
    $("n-list").innerHTML = shown.length ? shown.map(n => `<article class="n-note${n.id === wanted ? " tdp-found" : ""}" data-note="${esc(n.id)}"><h3>${esc(n.title || "Untitled note")}</h3><div class="n-chips">${n.keywords.map(word).filter(Boolean).sort(byName).map(label).join("")}</div>${n.text ? `<p class="n-text">${esc(n.text)}</p>` : ""}<div class="n-row"><span class="n-mut">${esc(when(n.updated))}</span><button type="button" data-act="n-edit" data-id="${esc(n.id)}">Edit</button><button type="button" data-act="n-del" data-id="${esc(n.id)}">${sure === "n:" + n.id ? "Click again to delete" : "Delete"}</button></div></article>`).join("")
      : `<p class="n-mut">${notes.length ? "No notes match. Clear the search or a keyword." : "No notes yet."}</p>`;
  }
  // Redrawing replaces the buttons, so put the keyboard focus back on the same one.
  function draw() {
    const a = document.activeElement, at = a && a.dataset && a.dataset.act ? [a.dataset.act, a.dataset.id] : null;
    drawWords(); drawPick(); drawList();
    if (at) [...root.querySelectorAll("[data-act]")].find(b => b.dataset.act === at[0] && b.dataset.id === at[1])?.focus();
  }

  const listen = (col, key, put) => onSnapshot(col, s => {
    put(s.docs.map(d => ({ ...d.data(), id: d.id })));
    if (!s.metadata.fromCache) loaded[key] = true;
    if (loaded.notes && loaded.words) { $("n-load").hidden = true; $("n-body").hidden = false; }
    draw();
    // Coming from a search result: go to that note once.
    if (wanted && !went && !$("n-body").hidden) { went = true; root.querySelector(`[data-note="${CSS.escape(wanted)}"]`)?.scrollIntoView({ block: "center" }); }
  }, () => { $("n-load").hidden = false; $("n-load").textContent = "Couldn't load your notes. Check your connection and reload the page."; });
  listen(notesCol, "notes", v => { notes = v.sort((a, b) => b.updated - a.updated); });
  listen(wordsCol, "words", v => { words = v.sort(byName); });

  const color = () => +root.querySelector("[name=k-color]:checked").value;
  function wordForm(w) {
    editWord = w ? w.id : null;
    $("k-name").value = w ? w.name : "";
    root.querySelector(`[name=k-color][value="${w ? w.color : (color() + 1) % COLORS.length}"]`).checked = true;
    $("k-add").textContent = w ? "Save keyword" : "Add keyword"; $("k-cancel").hidden = !w; say("k-msg", "");
  }
  function noteForm(n) {
    editing = n ? n.id : null; picked = new Set(n ? n.keywords : []);
    $("n-title").value = n ? n.title : ""; $("n-text").value = n ? n.text : "";
    $("n-fh").textContent = n ? "Edit note" : "New note"; $("n-save").textContent = n ? "Save changes" : "Save note"; $("n-cancel").hidden = !n;
    say("n-msg", ""); drawPick();
  }
  const draft = () => {
    const n = notes.find(x => x.id === editing);
    return $("n-title").value !== (n ? n.title : "") || $("n-text").value !== (n ? n.text : "");
  };

  $("k-form").addEventListener("submit", async e => {
    e.preventDefault();
    const name = $("k-name").value.trim().replace(/\s+/g, " ");
    if (!name) return say("k-msg", "Type a keyword first.");
    if (words.some(w => w.id !== editWord && w.name.toLowerCase() === name.toLowerCase())) return say("k-msg", `You already have the keyword "${name}".`);
    const ref = editWord ? doc(wordsCol, editWord) : doc(wordsCol), isNew = !editWord;
    const run = setDoc(ref, { name, color: color() });
    wordForm(null);
    // A keyword made while writing a note is most likely meant for that note.
    if (isNew && draft()) { picked.add(ref.id); drawPick(); }
    try { await run; } catch (err) { say("k-msg", failed(err)); }
  });
  $("k-cancel").addEventListener("click", () => wordForm(null));

  $("n-form").addEventListener("submit", async e => {
    e.preventDefault();
    if (saving) return;
    const title = $("n-title").value.trim(), text = $("n-text").value.trim(), keywords = [...picked].filter(word);
    if (!title && !text) return say("n-msg", "Write a title or a note first.");
    if (!keywords.length) return say("n-msg", "Choose at least one keyword.");
    if (keywords.length > MAX_KEYWORDS) return say("n-msg", `Choose up to ${MAX_KEYWORDS} keywords.`);
    const old = notes.find(n => n.id === editing), now = Date.now();
    saving = true; $("n-save").disabled = true; say("n-msg", "Saving…");
    const slow = setTimeout(() => say("n-msg", "Still saving. Keep this page open and check your connection."), 8000);
    try {
      await setDoc(editing ? doc(notesCol, editing) : doc(notesCol), { title, text, keywords, created: old ? old.created : now, updated: now });
      noteForm(null); say("n-msg", "Saved.");
    } catch (err) { say("n-msg", failed(err)); }
    clearTimeout(slow); saving = false; $("n-save").disabled = false;
  });
  $("n-cancel").addEventListener("click", () => noteForm(null));
  $("k-name").addEventListener("input", () => say("k-msg", ""));
  $("n-q").addEventListener("input", e => { search = e.target.value; drawList(); });

  const flip = (set, id) => { set.has(id) ? set.delete(id) : set.add(id); };
  const confirmed = key => { if (sure === key) { sure = null; return true; } sure = key; draw(); return false; };
  root.addEventListener("click", async e => {
    const b = e.target.closest("[data-act]"); if (!b) return;
    const { act, id } = b.dataset;
    if (!act.endsWith("-del")) sure = null;
    if (act === "pick") flip(picked, id);
    else if (act === "filter") flip(filter, id);
    else if (act === "k-edit") { wordForm(word(id)); draw(); return $("k-name").focus(); }
    else if (act === "n-edit") {
      if (draft()) { $("n-form").scrollIntoView({ block: "center" }); return say("n-msg", "Save or clear this note before you edit another."); }
      noteForm(notes.find(n => n.id === id)); $("n-form").scrollIntoView({ block: "center" }); return $("n-text").focus();
    } else if (act === "k-del") {
      const only = uses(id).filter(n => n.keywords.length === 1).length;
      if (only) return say("k-msg", `"${word(id).name}" is the only keyword on ${only === 1 ? "one note" : only + " notes"}. Give ${only === 1 ? "it" : "them"} another keyword first.`);
      if (!confirmed("k:" + id)) return;
      const batch = writeBatch(db);
      for (const n of uses(id)) { const { id: nid, ...rest } = n; batch.set(doc(notesCol, nid), { ...rest, keywords: n.keywords.filter(k => k !== id) }); }
      batch.delete(doc(wordsCol, id));
      if (editWord === id) wordForm(null);
      say("k-msg", "");
      try { await batch.commit(); } catch (err) { say("k-msg", failed(err)); }
    } else if (act === "n-del") {
      if (!confirmed("n:" + id)) return;
      if (editing === id) noteForm(null);
      const batch = writeBatch(db); batch.delete(doc(notesCol, id));
      try { await batch.commit(); } catch (err) { say("n-msg", failed(err)); }
    }
    draw();
  });

  return { unsaved: () => saving || draft() };
}
