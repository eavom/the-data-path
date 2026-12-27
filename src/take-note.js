// Select words in a roadmap and right-click (or use the button that appears on a phone): take a note on them without leaving the place.
import { btn, icon } from "./icons.js";
import { esc } from "./firebase.js";
import { mountEditor } from "./notebook.js";
import { placeHere, placeInfo } from "./places.js";

export function takeNotes(nb, root, path) {
  let menu;
  const shut = () => { menu?.remove(); menu = null; };
  const words = () => { const s = getSelection(), t = s.toString().trim(); return t && !s.isCollapsed && root.contains(s.anchorNode) && !s.anchorNode.parentElement?.closest("textarea,input,.tdp-nb") ? t : ""; };
  function show(x, y, text) {
    shut(); menu = document.createElement("div"); menu.id = "tdp-menu"; menu.setAttribute("role", "menu");
    menu.innerHTML = [["note", "notes", "Take note"], ["copy", "copy", "Copy"], ["search", "search", "Search for this"]].map(([act, i, t]) => `<button type="button" role="menuitem" data-m="${act}">${icon(i)}<span>${t}</span></button>`).join("");
    document.body.append(menu);
    const r = menu.getBoundingClientRect(); menu.style.left = Math.max(8, Math.min(x, innerWidth - r.width - 8)) + "px"; menu.style.top = Math.max(8, Math.min(y, innerHeight - r.height - 8)) + "px";
    menu.addEventListener("click", e => {
      const act = e.target.closest("[data-m]")?.dataset.m; if (!act) return;
      shut();
      if (act === "note") noteOn(nb, path, text); else if (act === "copy") navigator.clipboard?.writeText(text).catch(() => {}); else location.href = "?p=search#q=" + encodeURIComponent(text.slice(0, 80));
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
      const b = document.createElement("button"); b.id = "tdp-take"; b.type = "button"; b.className = "tb main"; b.innerHTML = icon("notes") + "<span>Take note</span>";
      b.addEventListener("pointerdown", e => e.preventDefault()); b.addEventListener("click", () => { b.remove(); noteOn(nb, path, t); }); document.body.append(b);
    }, 350); });
  }
}

export function noteOn(nb, path, text) {
  const place = placeHere(path), box = document.createElement("dialog"), back = document.activeElement;
  box.id = "tdp-take-box"; box.setAttribute("aria-label", "New note");
  box.innerHTML = `<div class="tn-top"><div><b>New note</b><p>${esc(placeInfo(path, place).title)}</p></div>${btn("close", "Close", 'class="tb" data-close')}</div><div class="tdp-nb"></div>`;
  document.body.append(box);
  const key = `pick:${path}~${place}`, close = () => { box.close(); box.remove(); back?.focus?.({ preventScroll: true }); };
  const quote = text.length > 1500 ? text.slice(0, 1500) + "…" : text, d = nb.drafts.get(key);
  if (!d?.dirty) nb.drafts.set(key, { title: "", text: `“${quote}”\n\n`, tags: new Set(), name: "", dirty: false });
  else d.text = d.text.trimEnd() + `\n\n“${quote}”\n\n`;
  const ed = mountEditor(nb, box.querySelector(".tdp-nb"), { key, where: { path, place }, cancel: true, onDone: close });
  box.querySelector("[data-close]").addEventListener("click", close); // an unfinished note stays, and comes back with the next one here
  box.addEventListener("cancel", e => { e.preventDefault(); if (!box.querySelector(".tg-open")) close(); });
  box.showModal(); ed.focus();
}
