// The reader's notes and tags, and the pieces of page that write and show them. Used inside the paths and on the Notes page.
// Tags are stored as "keywords", their first name, because firestore.rules checks those field names.
// Buttons use data-nb: the paths listen for data-act and other names on the whole document.
import { collection, doc, onSnapshot, setDoc, writeBatch } from "firebase/firestore";
import { esc } from "./firebase.js";
import { keptFor, unpackDrafts } from "./keep.js";
import { btn, icon } from "./icons.js";
import { inWords, mentionField, pathOfNote, withLinks } from "./mention.js";
import { placeInfo, placeOf } from "./places.js";
import { ownShared, shareNote, tooMany, toOf, unshare } from "./share.js";
import { toast } from "./toast.js";
import { tagField } from "./tag-field.js";

export const COLORS = ["Red", "Orange", "Yellow", "Green", "Teal", "Blue", "Purple", "Pink"];
const MAX_TAGS = 20;
const ICON = '<svg viewBox="0 0 16 16" width="13" height="13" aria-hidden="true"><path fill="currentColor" d="M8.6 1H2.5A1.5 1.5 0 0 0 1 2.5v6.1c0 .4.16.78.44 1.06l4.9 4.9a1.5 1.5 0 0 0 2.12 0l6.1-6.1a1.5 1.5 0 0 0 0-2.12l-4.9-4.9A1.5 1.5 0 0 0 8.6 1ZM4.5 5.75a1.25 1.25 0 1 1 0-2.5 1.25 1.25 0 0 1 0 2.5Z"/></svg>';
export const tagLabel = t => `<span class="n-chip" data-c="${t.color}">${ICON}${esc(t.name)}</span>`;
export const tagButton = (t, on, act) => `<button type="button" class="n-chip" data-c="${t.color}" data-nb="${act}" data-id="${esc(t.id)}" aria-pressed="${on}">${ICON}${esc(t.name)}${on ? " ✓" : ""}</button>`;
export const colorDots = (name, at) => `<fieldset class="n-colors"><legend>Tag colour</legend>${COLORS.map((c, i) => `<label class="n-dot" data-c="${i}" title="${c}"><input type="radio" name="${name}" value="${i}" aria-label="${c}"${i === at ? " checked" : ""}></label>`).join("")}</fieldset>`;
const byName = (a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: "base" });
const when = t => new Date(t).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" });
export const linked = text => text.split(/(https:\/\/[^\s<>"]+[^\s<>".,;:!?)\]])/g).map((s, i) => i % 2 ? `<a href="${esc(s)}" target="_blank" rel="noopener">${esc(s)}</a>` : esc(s)).join("");
export const failed = e => e.code === "permission-denied" ? "Couldn't save. Reload the page and try again." : "Couldn't save. Check your connection and try again.";

export function openNotebook(db, uid) {
  const notesCol = collection(db, "users", uid, "notes"), tagsCol = collection(db, "users", uid, "keywords");
  const seen = { notes: false, tags: false }, listeners = new Set(), drafts = unpackDrafts(keptFor(uid)?.drafts || []);
  let busy = 0;
  const nb = {
    notes: [], tags: [], shared: new Map(), ready: false, broken: false, drafts,
    tag: id => nb.tags.find(t => t.id === id),
    at: (path, place) => nb.notes.filter(n => { const p = placeOf(n.id); return p && p.path === path && p.place === place; }),
    // Calls fn now and after every change, until it returns false.
    watch(fn) { if (fn() !== false) listeners.add(fn); },
    saving: () => busy > 0,
    unsaved: () => busy > 0 || [...drafts.values()].some(d => d.dirty),
    findTag: name => nb.tags.find(t => t.name.toLowerCase() === name.toLowerCase()),
    saveTag(id, name, color) {
      const ref = id ? doc(tagsCol, id) : doc(tagsCol);
      return { id: ref.id, done: work(setDoc(ref, { name, color })) };
    },
    async deleteTag(id) {
      const b = writeBatch(db);
      for (const n of nb.notes.filter(n => n.keywords.includes(id))) { const { id: at, ...rest } = n; b.set(doc(notesCol, at), { ...rest, keywords: n.keywords.filter(k => k !== id) }); }
      b.delete(doc(tagsCol, id)); return work(b.commit());
    },
    saveNote(id, where, { title, text, tags }) {
      const old = id && nb.notes.find(n => n.id === id), now = Date.now();
      const at = id || (where ? `${where.path}~${where.place}~` : "") + doc(notesCol).id + (where?.spot ? "~" + where.spot : ""); // the paragraph, see src/spots.js
      return work(setDoc(doc(notesCol, at), { title, text, keywords: tags, created: old ? old.created : now, updated: now })).then(() => at);
    },
    // Gives the note to who it mentions, and takes it back from who it no longer does.
    share(id, note) { return work(shareNote(db, uid, id, note, nb.shared.get(id))); },
    deleteNote(id) { drafts.delete(id); const old = nb.shared.get(id); if (old) unshare(db, uid, id, old).catch(() => {}); const b = writeBatch(db); b.delete(doc(notesCol, id)); return work(b.commit()); },
  };
  const work = p => { busy++; return p.finally(() => { busy--; }); };
  const tell = () => { for (const fn of [...listeners]) if (fn() === false) listeners.delete(fn); };
  const listen = (col, key, put) => onSnapshot(col, s => {
    put(s.docs.map(d => ({ ...d.data(), id: d.id })));
    if (!s.metadata.fromCache) seen[key] = true;
    nb.ready = seen.notes && seen.tags; tidy(); tell();
  }, () => { nb.broken = true; tell(); });
  listen(notesCol, "notes", v => { nb.notes = v.sort((a, b) => b.updated - a.updated); });
  listen(tagsCol, "tags", v => { nb.tags = v.sort(byName); });
  // A note deleted in an older version of the site leaves its shared copy behind. Ones from the last minutes may only be ahead of the list of notes.
  let sure = false;
  const tidy = () => { if (sure && seen.notes) for (const [id, s] of nb.shared) if (!nb.notes.some(n => n.id === id) && Date.now() - (s.at?.toMillis() ?? Infinity) > 300000) { nb.shared.delete(id); unshare(db, uid, id, s).catch(() => {}); } };
  ownShared(db, uid, (all, known) => { nb.shared = all; sure = known; tidy(); tell(); });
  return nb;
}

let serial = 0;
// One note being written. Its text is kept in nb.drafts, so closing a panel or moving to another place doesn't lose it.
export function mountEditor(nb, root, { key, where, note, onDone, cancel }) {
  const n = ++serial, d = nb.drafts.get(key) || { title: note?.title || "", text: note?.text || "", tags: new Set(note?.keywords), name: "", dirty: false };
  d.to ??= note ? toOf(nb.shared.get(note.id)) : []; d.spot ??= where?.spot;
  nb.drafts.set(key, d);
  root.innerHTML = `<form class="n-form"><label for="ni${n}">Title <span class="n-opt">(optional)</span></label><input id="ni${n}" data-f="title" maxlength="200" autocomplete="off" value="${esc(d.title)}">
<label for="nt${n}">Note</label><textarea id="nt${n}" data-f="text" rows="5" maxlength="20000">${esc(d.text)}</textarea>
<label for="ng${n}">Tags <span class="n-opt">(at least one)</span></label><div class="tg-field"></div>
<div class="n-row">${btn("check", note ? "Save changes" : "Save note", 'class="n-main tb" data-nb="save"').replace('type="button"', 'type="submit"')}${cancel ? btn("close", "Cancel", 'class="tb" data-nb="cancel"') : ""}</div><p class="n-msg" role="status" hidden></p></form>`;
  const form = root.firstElementChild, $ = s => form.querySelector(s), say = t => { const m = $(".n-msg"); m.textContent = t; m.hidden = !t; };
  const dirty = () => { d.dirty = d.title !== (note?.title || "") || d.text !== (note?.text || "") || !!d.name.trim(); };
  const field = tagField(nb, $(".tg-field"), { id: "ng" + n, d, say, changed: () => { dirty(); say(""); } });
  const mention = mentionField($("[data-f=text]"), { id: "nt" + n, d, path: where?.path || pathOfNote(note?.id), changed: () => { dirty(); say(""); } });
  function draw() {
    if (!form.isConnected) return false;
    if (nb.ready) for (const id of d.tags) if (!nb.tag(id) && !d.fresh?.has(id)) d.tags.delete(id);
    field.draw();
  }
  form.addEventListener("input", e => { const f = e.target.dataset.f; if (f) { d[f] = e.target.value; dirty(); say(""); } });
  form.addEventListener("click", e => { if (e.target.closest("[data-nb=cancel]")) { nb.drafts.delete(key); onDone(false); } });
  form.addEventListener("submit", async e => {
    e.preventDefault();
    if (d.saving) return;
    const title = d.title.trim(), text = d.text.trim();
    if (!title && !text) return say("Write something first.");
    if (d.name.trim()) field.take(); // a name typed but not chosen is meant for this note
    const tags = [...d.tags];
    if (!tags.length) return say("Choose or add at least one tag.");
    if (tags.length > MAX_TAGS) return say(`Choose up to ${MAX_TAGS} tags.`);
    d.saving = true; $(".n-main").disabled = true; say("Saving…");
    const slow = setTimeout(() => say("Still saving. Keep this page open and check your connection."), 8000);
    try {
      const to = await mention.done(), many = tooMany(to); if (many) throw { many };
      const id = await nb.saveNote(note?.id, where && { ...where, spot: d.spot }, { title, text, tags }); let told = "";
      if (to.length || nb.shared.has(id)) {
        const p = placeOf(id), had = toOf(nb.shared.get(id)).map(t => t.id || t.uid);
        const is = await nb.share(id, { title, text, to, where: p ? placeInfo(p.path, p.place).title : "" }).catch(() => "failed"), fresh = to.filter(t => !had.includes(t.id || t.uid));
        told = is === "ok" ? fresh.length ? "Saved. They get a notification." : "" : is === "later" ? "Your note is saved. Mentions don't work yet, so nobody was told." : "Your note is saved, but sharing it didn't work. Edit it and save again.";
      }
      nb.drafts.delete(key); onDone(true); if (told) toast(told);
    }
    catch (err) { say(err.many || failed(err)); }
    clearTimeout(slow); d.saving = false; if ($(".n-main")) $(".n-main").disabled = false;
  });
  nb.watch(draw);
  return { focus: () => { const t = $("[data-f=text]"); t.focus(); t.setSelectionRange(t.value.length, t.value.length); } };
}

// A list of notes, each edited in place. Rows are kept between redraws, so a change elsewhere doesn't disturb one being edited.
export function mountList(nb, root, { get, empty, showPlace, mark }) {
  const rows = new Map(); let sure = null;
  function row(n) {
    const p = showPlace && placeOf(n.id), info = p && placeInfo(p.path, p.place), to = toOf(nb.shared.get(n.id));
    return `${n.title ? `<h3>${esc(n.title)}</h3>` : ""}${n.text ? `<p class="n-text">${withLinks(linked(n.text), to)}</p>` : ""}${to.length ? `<p class="n-from">${icon("bell", 14)} Shared with ${esc(inWords(to.map(t => (t.id ? "@" : "") + t.name)))}</p>` : ""}<div class="n-chips">${n.keywords.map(nb.tag).filter(Boolean).sort(byName).map(tagLabel).join("")}</div>${info ? `<p class="n-from">From <a href="${esc(info.href)}">${esc(info.title)}</a></p>` : ""}<div class="n-row"><span class="n-mut">${esc(when(n.updated))}</span>${btn("edit", "Edit", `class="n-plain" data-nb="edit" data-id="${esc(n.id)}"`)}${btn("trash", sure === n.id ? "Click again to delete" : "Delete", `class="n-plain" data-nb="del" data-id="${esc(n.id)}"`)}</div>`;
  }
  function draw() {
    if (!root.isConnected) return false;
    const notes = get(), a = root.contains(document.activeElement) && document.activeElement.dataset.nb ? document.activeElement.dataset : null, at = a && [a.nb, a.id];
    for (const [id, el] of rows) if (!notes.some(n => n.id === id) && !el.editing) { el.remove(); rows.delete(id); }
    notes.forEach(n => {
      let el = rows.get(n.id);
      if (!el) { el = document.createElement("article"); el.className = "n-note" + (n.id === mark ? " tdp-found" : ""); el.dataset.note = n.id; rows.set(n.id, el); if (nb.drafts.get(n.id)?.dirty) queueMicrotask(() => edit(n)); }
      if (!el.editing) { const html = row(n); if (el.html !== html) { el.html = html; el.innerHTML = html; } }
    });
    const order = notes.map(n => rows.get(n.id));
    order.forEach((el, i) => { if (root.children[i] !== el && !(el.editing && el.isConnected)) root.insertBefore(el, root.children[i] || null); });
    root.querySelector(":scope>.n-empty")?.remove();
    if (!rows.size && empty) root.insertAdjacentHTML("beforeend", `<p class="n-mut n-empty">${esc(empty())}</p>`);
    if (at) [...root.querySelectorAll(`[data-nb="${at[0]}"]`)].find(b => b.dataset.id === at[1])?.focus();
  }
  function edit(n) {
    const el = rows.get(n.id); if (!el || el.editing) return;
    el.editing = true; el.html = "";
    const back = () => { el.editing = false; draw(); el.querySelector("[data-nb=edit]")?.focus(); };
    return mountEditor(nb, el, { key: n.id, note: n, cancel: true, onDone: back });
  }
  root.addEventListener("click", e => {
    const b = e.target.closest("[data-nb=edit],[data-nb=del]"); if (!b) return;
    const id = b.dataset.id, n = nb.notes.find(x => x.id === id); if (!n) return;
    if (b.dataset.nb === "edit") { sure = null; edit(n)?.focus(); return; }
    if (sure !== id) { sure = id; return draw(); }
    sure = null; nb.deleteNote(id).catch(err => { b.closest("article")?.insertAdjacentHTML("beforeend", `<p class="n-msg" role="status">${esc(failed(err))}</p>`); });
  });
  nb.watch(draw);
  return { draw };
}

// The notes of one place in a path: what's there, and a way to add more.
export function mountPlace(nb, root, path, place) {
  const where = { path, place }, key = `new:${path}~${place}`;
  root.className = "tdp-nb"; root.innerHTML = `<div class="n-list"></div><div class="n-add"></div>`;
  const [list, add] = root.children;
  const button = focus => {
    add.innerHTML = btn("plus", "Add a note", 'class="n-main tb" data-nb="new"');
    if (focus) add.firstElementChild.focus();
  };
  const write = focus => { const ed = mountEditor(nb, add, { key, where, cancel: true, onDone: () => button(true) }); if (focus) ed.focus(); };
  add.addEventListener("click", e => { if (e.target.closest("[data-nb=new]")) write(true); });
  mountList(nb, list, { get: () => nb.at(path, place).sort((a, b) => a.created - b.created) });
  if (nb.drafts.has(key) || !nb.at(path, place).length) write(false); else button(false);
}
