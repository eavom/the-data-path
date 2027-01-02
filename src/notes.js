// The Notes page: every note from every place, and the tags they're filed under.
import { esc } from "./firebase.js";
import { loadIndexes } from "./content.js";
import { btn, relabel } from "./icons.js";
import { placeInfo, placeOf } from "./places.js";
import { COLORS, colorDots, failed, mountEditor, mountList, tagButton, tagLabel } from "./notebook.js";

export function openNotes(db, nb, root, params, paths) {
  let filter = new Set(), search = "", editTag = null, sure = null, went = false;
  const wanted = params.get("note");
  root.innerHTML = `<main class="tdp-main tdp-nb"><h1>Notes</h1><p class="tdp-lead">Everything you've written, here and inside the roadmaps. Only you can see a note, unless you mention someone in it.</p>
<p id="n-load" role="status">Loading your notes…</p><div id="n-body" hidden>
<section aria-labelledby="n-fh"><h2 id="n-fh">New note</h2><div id="n-new"></div><p id="n-ok" class="n-msg" role="status" hidden></p></section>
<section aria-labelledby="n-lh"><h2 id="n-lh">All notes</h2><div class="n-row n-tools"><div><label for="n-q">Search</label><input id="n-q" type="search" autocomplete="off"></div><div><label for="n-where">Written in</label><select id="n-where"><option value="">Anywhere</option>${paths.map(p => `<option value="${p.id}">${esc(p.name)}</option>`).join("")}<option value="none">This page</option></select></div></div>
<div id="n-filter" class="n-chips" role="group" aria-label="Show only notes with these tags"></div><div id="n-list"></div></section>
<section aria-labelledby="n-th"><h2 id="n-th">Tags</h2><form id="t-form"><label for="t-name">New tag</label><div class="n-row n-new"><input id="t-name" maxlength="40" autocomplete="off" placeholder="For example, window functions">${colorDots("t-color", 5)}${btn("plus", "Add tag", 'class="tb" id="t-add"').replace('type="button"', 'type="submit"')}${btn("close", "Cancel", 'class="tb" id="t-cancel" hidden')}</div></form>
<p id="t-msg" class="n-msg" role="status" hidden></p><div id="t-list" class="n-chips"></div></section></div></main>`;
  const $ = id => root.querySelector("#" + id), say = (id, t) => { $(id).textContent = t; $(id).hidden = !t; };
  const uses = id => nb.notes.filter(n => n.keywords.includes(id));
  if (params.get("where")) $("n-where").value = params.get("where");

  const writeNew = () => mountEditor(nb, $("n-new"), { key: "new:", onDone: () => { writeNew(); say("n-ok", "Saved."); setTimeout(() => say("n-ok", ""), 4000); } });
  const shown = () => {
    const q = search.trim().toLowerCase(), where = $("n-where").value;
    return nb.notes.filter(n => { const p = placeOf(n.id);
      return (!where || (where === "none" ? !p : p?.path === where)) && [...filter].every(id => n.keywords.includes(id))
        && (!q || [n.title, n.text, p ? placeInfo(p.path, p.place).title : "", ...n.keywords.map(id => nb.tag(id)?.name || "")].join("\n").toLowerCase().includes(q)); });
  };
  const list = mountList(nb, $("n-list"), { get: shown, showPlace: true, mark: wanted, empty: () => nb.notes.length ? "No notes match. Clear the search or a tag." : "No notes yet." });

  function draw() {
    if (nb.broken) { $("n-load").hidden = false; $("n-load").textContent = "Couldn't load your notes. Check your connection and reload the page."; return; }
    if (!nb.ready) return;
    $("n-load").hidden = true; $("n-body").hidden = false;
    filter = new Set([...filter].filter(id => nb.tag(id) && uses(id).length));
    const a = document.activeElement?.dataset || {}, at = [a.nb, a.id];
    $("n-filter").innerHTML = nb.tags.filter(t => uses(t.id).length).map(t => tagButton(t, filter.has(t.id), "filter")).join("");
    $("t-list").innerHTML = nb.tags.map(t => `<span class="n-word">${tagLabel(t)}${btn("edit", "Edit", `class="n-plain" data-nb="t-edit" data-id="${esc(t.id)}" aria-label="Edit ${esc(t.name)}"`)}${btn("trash", sure === t.id ? "Click again to delete" : "Delete", `class="n-plain" data-nb="t-del" data-id="${esc(t.id)}" aria-label="Delete ${esc(t.name)}"`)}</span>`).join("") || `<p class="n-mut">No tags yet.</p>`;
    list.draw();
    if (at[0] && ["filter", "t-edit", "t-del"].includes(at[0])) [...root.querySelectorAll(`[data-nb="${at[0]}"]`)].find(b => b.dataset.id === at[1])?.focus();
    // Coming from a search result: go to that note once.
    if (wanted && !went) { went = true; root.querySelector(`[data-note="${CSS.escape(wanted)}"]`)?.scrollIntoView({ block: "center" }); }
  }
  function tagForm(t) {
    editTag = t ? t.id : null; $("t-name").value = t ? t.name : "";
    const dots = [...root.querySelectorAll("[name=t-color]")], now = dots.findIndex(d => d.checked);
    dots[t ? t.color : (now + 1) % COLORS.length].checked = true;
    relabel($("t-add"), t ? "Save tag" : "Add tag", t ? "check" : "plus"); $("t-cancel").hidden = !t; say("t-msg", "");
  }
  $("t-form").addEventListener("submit", e => {
    e.preventDefault();
    const name = $("t-name").value.trim().replace(/\s+/g, " "), same = nb.findTag(name);
    if (!name) return say("t-msg", "Type a name for the tag.");
    if (same && same.id !== editTag) return say("t-msg", `You already have the tag "${same.name}".`);
    nb.saveTag(editTag, name, +root.querySelector("[name=t-color]:checked").value).done.catch(err => say("t-msg", failed(err)));
    tagForm(null);
  });
  $("t-name").addEventListener("input", () => say("t-msg", ""));
  $("t-cancel").addEventListener("click", () => tagForm(null));
  $("n-q").addEventListener("input", e => { search = e.target.value; list.draw(); });
  $("n-where").addEventListener("change", () => list.draw());
  root.addEventListener("click", e => {
    const b = e.target.closest("[data-nb]"); if (!b) return;
    const { nb: act, id } = b.dataset;
    if (act === "filter") { filter.has(id) ? filter.delete(id) : filter.add(id); draw(); }
    else if (act === "t-edit") { sure = null; tagForm(nb.tag(id)); draw(); $("t-name").focus(); }
    else if (act === "t-del") {
      const only = uses(id).filter(n => n.keywords.length === 1).length;
      if (only) return say("t-msg", `"${nb.tag(id).name}" is the only tag on ${only === 1 ? "one note" : only + " notes"}. Give ${only === 1 ? "it" : "them"} another tag first.`);
      if (sure !== id) { sure = id; return draw(); }
      sure = null; if (editTag === id) tagForm(null); say("t-msg", "");
      nb.deleteTag(id).catch(err => say("t-msg", failed(err)));
    }
  });
  let started = false;
  nb.watch(() => { if (nb.ready && !started) { started = true; writeNew(); } draw(); });
  // Place names come from the paths themselves; the notes don't wait for them.
  loadIndexes(db, paths).then(() => list.draw()).catch(() => {});
}
