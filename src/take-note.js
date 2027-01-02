// Select words in a roadmap and right-click (or use the button that appears on a phone): take a note on them without leaving the place.
import { btn, icon } from "./icons.js";
import { esc } from "./firebase.js";
import { mountEditor, mountList } from "./notebook.js";
import { otherNote } from "./others.js";
import { placeHere, placeInfo } from "./places.js";
import { quote, spotHere } from "./spots.js";

export function takeNotes(nb, root, path) {
  let menu;
  const shut = () => { menu?.remove(); menu = null; };
  const words = () => { const s = getSelection(), t = s.toString().trim(); return t && !s.isCollapsed && root.contains(s.anchorNode) && !s.anchorNode.parentElement?.closest("textarea,input,.tdp-nb") ? t : ""; };
  function show(x, y, text) {
    const spot = spotHere(root, text); shut(); menu = document.createElement("div"); menu.id = "tdp-menu"; menu.setAttribute("role", "menu");
    menu.innerHTML = [["note", "notes", "Take note"], ["copy", "copy", "Copy"], ["search", "search", "Search for this"]].map(([act, i, t]) => `<button type="button" role="menuitem" data-m="${act}">${icon(i)}<span>${t}</span></button>`).join("");
    document.body.append(menu);
    const r = menu.getBoundingClientRect(); menu.style.left = Math.max(8, Math.min(x, innerWidth - r.width - 8)) + "px"; menu.style.top = Math.max(8, Math.min(y, innerHeight - r.height - 8)) + "px";
    menu.addEventListener("click", e => {
      const act = e.target.closest("[data-m]")?.dataset.m; if (!act) return;
      shut();
      if (act === "note") noteOn(nb, path, text, spot); else if (act === "copy") navigator.clipboard?.writeText(text).catch(() => {}); else location.href = "?p=search#q=" + encodeURIComponent(text.slice(0, 80));
    });
    menu.addEventListener("keydown", e => {
      const all = [...menu.children], i = all.indexOf(document.activeElement);
      if (e.key === "ArrowDown" || e.key === "ArrowUp") { e.preventDefault(); all[(i + (e.key === "ArrowDown" ? 1 : -1) + all.length) % all.length].focus(); }
    });
    menu.firstElementChild.focus({ preventScroll: true });
  }
  root.addEventListener("contextmenu", e => { const t = words(); if (!t || e.target.closest("input,textarea")) return; e.preventDefault(); show(e.clientX, e.clientY, t); });
  addEventListener("pointerdown", e => { if (menu && !menu.contains(e.target)) shut(); });
  addEventListener("keydown", e => { if (e.key === "Escape") shut(); });
  addEventListener("scroll", shut, { passive: true });
  // A finger has no right button, and the phone's own menu can't be added to.
  if (matchMedia("(pointer:coarse)").matches) {
    let timer;
    document.addEventListener("selectionchange", () => { clearTimeout(timer); timer = setTimeout(() => {
      const t = words(); document.querySelector("#tdp-take")?.remove(); if (!t) return;
      const spot = spotHere(root, t), b = document.createElement("button"); b.id = "tdp-take"; b.type = "button"; b.className = "tb main"; b.innerHTML = icon("notes") + "<span>Take note</span>";
      b.addEventListener("pointerdown", e => e.preventDefault()); b.addEventListener("click", () => { b.remove(); noteOn(nb, path, t, spot); }); document.body.append(b);
    }, 350); });
  }
}

function noteBox(path, place, name) {
  const box = document.createElement("dialog"), back = document.activeElement;
  box.id = "tdp-take-box"; box.setAttribute("aria-label", name);
  box.innerHTML = `<div class="tn-top"><div><b>${name}</b><p>${esc(placeInfo(path, place).title)}</p></div>${btn("close", "Close", 'class="tb" data-close')}</div><div class="tdp-nb"></div>`;
  document.body.append(box);
  const close = () => { box.close(); box.remove(); back?.focus?.({ preventScroll: true }); };
  box.querySelector("[data-close]").addEventListener("click", close); // an unfinished note stays, and comes back with the next one here
  box.addEventListener("cancel", e => { e.preventDefault(); if (!box.querySelector(".tg-open,.mn-list:not([hidden])")) close(); });
  box.showModal(); return { body: box.querySelector(".tdp-nb"), close };
}
// spot: the sum of the paragraph it's about (src/spots.js).
export function noteOn(nb, path, text, spot) {
  const place = placeHere(path), { body, close } = noteBox(path, place, "New note"), key = `pick:${path}~${place}`, d = nb.drafts.get(key);
  if (!d?.dirty) nb.drafts.set(key, { title: "", text: `${quote(text)}\n\n`, tags: new Set(), name: "", dirty: false });
  else d.text = d.text.trimEnd() + `\n\n${quote(text)}\n\n`;
  mountEditor(nb, body, { key, where: { path, place, spot }, cancel: true, onDone: close }).focus();
}
// The notes on one paragraph: the reader's own, which can be changed here, and the ones others shared. nb may be given notes of either kind.
export function notesOn(nb, path, notes, text, spot) {
  const place = placeHere(path), { body, close } = noteBox(path, place, notes.length === 1 ? "1 note here" : `${notes.length} notes here`), own = new Set(notes.filter(n => !n.by).map(n => n.id));
  body.innerHTML = `<div data-others></div><div data-own></div>${text ? btn("plus", "Add another note here", 'class="n-main tb" data-more') : ""}`;
  for (const n of notes.filter(n => n.by)) otherNote(n).then(e => body.querySelector("[data-others]")?.append(e));
  mountList(nb, body.querySelector("[data-own]"), { get: () => nb.notes.filter(n => own.has(n.id)).sort((a, b) => a.created - b.created) });
  body.querySelector("[data-more]")?.addEventListener("click", () => { close(); noteOn(nb, path, text, spot); });
}
