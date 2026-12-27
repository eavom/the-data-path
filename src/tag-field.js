// The tag box of a note: chosen tags sit in it, typing finds or makes one, and the pencil beside a tag changes its name or colour.
import { esc } from "./firebase.js";
import { icon } from "./icons.js";
import { COLORS, failed, tagLabel } from "./notebook.js";

const dots = (name, at) => `<span class="n-colors" role="radiogroup" aria-label="Colour">${COLORS.map((c, i) => `<label class="n-dot" data-c="${i}" title="${c}"><input type="radio" name="${name}" value="${i}" aria-label="${c}"${i === at ? " checked" : ""}></label>`).join("")}</span>`;

// d: the note's draft, with d.tags (chosen ids) and d.name (what's typed so far).
export function tagField(nb, root, { id, d, say, changed }) {
  root.classList.add("tg-box");
  root.innerHTML = `<div class="tg-in"><span class="tg-on"></span><input id="${id}" data-f="name" maxlength="40" autocomplete="off" role="combobox" aria-expanded="false" aria-controls="${id}-l" aria-autocomplete="list" placeholder="Find or create a tag" value="${esc(d.name)}"></div><div class="tg-list" id="${id}-l" role="listbox" aria-label="Tags" hidden></div>`;
  const input = root.querySelector("input"), on = root.querySelector(".tg-on"), list = root.querySelector(".tg-list");
  let editing = null, color = null, at = 0;
  const typed = () => input.value.trim().replace(/\s+/g, " "), next = () => color ?? nb.tags.length % COLORS.length;
  const isOpen = () => !list.hidden, open = v => { list.hidden = !v; root.classList.toggle("tg-open", v); input.setAttribute("aria-expanded", v); if (!v) editing = null; };
  const options = () => [...list.querySelectorAll("[role=option]")];
  function draw() {
    on.innerHTML = [...d.tags].map(t => nb.tag(t)).filter(Boolean).map(t => `<button type="button" class="n-chip" data-c="${t.color}" data-off="${esc(t.id)}" aria-label="Remove ${esc(t.name)}">${tagLabel(t).replace(/^<span[^>]*>|<\/span>$/g, "")}${icon("close", 12)}</button>`).join("");
    if (!isOpen() || editing) return;
    const q = typed().toLowerCase(), found = nb.tags.filter(t => t.name.toLowerCase().includes(q)), make = q && !nb.findTag(typed());
    list.innerHTML = found.map(t => `<div class="tg-row"><button type="button" role="option" aria-selected="${d.tags.has(t.id)}" data-tag="${esc(t.id)}" tabindex="-1">${tagLabel(t)}${d.tags.has(t.id) ? icon("check", 16) : ""}</button><button type="button" class="tg-pen" data-pen="${esc(t.id)}" aria-label="Edit ${esc(t.name)}">${icon("edit", 16)}</button></div>`).join("")
      + (make ? `<div class="tg-make"><button type="button" role="option" aria-selected="false" data-make tabindex="-1">${icon("plus", 16)}Create ${tagLabel({ name: typed(), color: next() })}</button>${dots(id + "-c", next())}</div>` : "") || `<p class="n-mut">No tags yet. Type a name to make your first one.</p>`;
    at = Math.min(at, Math.max(0, options().length - 1)); options().forEach((o, i) => o.classList.toggle("at", i === at));
  }
  const show = () => { open(true); draw(); };
  const typedOver = () => { d.name = input.value = ""; color = null; at = 0; changed(); draw(); };
  function choose(tag) { d.tags.has(tag) ? d.tags.delete(tag) : d.tags.add(tag); d.touched = true; typedOver(); }
  // Uses what's typed: the tag of that name, or a new one.
  function take() {
    const name = typed(); if (!name) return;
    const old = nb.findTag(name);
    if (old) d.tags.add(old.id);
    else {
      const t = nb.saveTag(null, name, next());
      t.done.catch(e => { d.tags.delete(t.id); say(failed(e)); draw(); });
      (d.fresh ??= new Set()).add(t.id); d.tags.add(t.id);
    }
    typedOver();
  }
  function edit(tag) {
    const t = nb.tag(tag); if (!t) return; editing = tag;
    list.innerHTML = `<div class="tg-edit"><input maxlength="40" aria-label="Name of the tag" value="${esc(t.name)}">${dots(id + "-e", t.color)}<div class="n-row"><button type="button" class="tb" data-keep>${icon("check")}<span>Save tag</span></button><button type="button" class="tb" data-back>${icon("back")}<span>Back</span></button></div></div>`;
    list.querySelector("input").focus();
  }
  function keep() {
    const name = list.querySelector(".tg-edit input").value.trim().replace(/\s+/g, " "), same = nb.findTag(name);
    if (!name) return say("Type a name for the tag.");
    if (same && same.id !== editing) return say(`You already have the tag "${same.name}".`);
    nb.saveTag(editing, name, +list.querySelector("[type=radio]:checked").value).done.catch(e => say(failed(e)));
    editing = null; say(""); input.focus(); draw();
  }
  input.addEventListener("focus", show); input.addEventListener("click", show);
  input.addEventListener("input", () => { at = 0; editing = null; open(true); queueMicrotask(draw); });
  root.addEventListener("keydown", e => {
    if (e.key === "Escape" && isOpen()) { e.preventDefault(); e.stopPropagation(); if (editing) { editing = null; input.focus(); draw(); } else open(false); return; }
    if (editing) { if (e.key === "Enter") { e.preventDefault(); e.target.closest("[data-back]") ? (editing = null, draw()) : keep(); } return; }
    if (e.key === "Tab" && !e.shiftKey && isOpen() && e.target === input) return open(false);
    if (e.target !== input) return;
    const all = options();
    if (e.key === "Enter" && !e.isComposing) { e.preventDefault(); if (all[at] && isOpen()) all[at].click(); else take(); }
    else if (e.key === "ArrowDown" || e.key === "ArrowUp") { e.preventDefault(); if (!isOpen()) return show(); at = (at + (e.key === "ArrowDown" ? 1 : -1) + all.length) % (all.length || 1); all.forEach((o, i) => o.classList.toggle("at", i === at)); all[at]?.scrollIntoView({ block: "nearest" }); }
    else if (e.key === "Backspace" && !input.value && d.tags.size) { d.tags.delete([...d.tags].pop()); changed(); draw(); }
  });
  root.addEventListener("change", e => { if (e.target.name === id + "-c") { color = +e.target.value; draw(); } });
  root.addEventListener("click", e => {
    const b = e.target.closest("button"); if (!b) return;
    if (b.dataset.off) { d.tags.delete(b.dataset.off); changed(); draw(); input.focus(); }
    else if (b.dataset.tag) { choose(b.dataset.tag); input.focus(); }
    else if (b.dataset.pen) edit(b.dataset.pen);
    else if ("make" in b.dataset) { take(); input.focus(); }
    else if ("keep" in b.dataset) keep();
    else if ("back" in b.dataset) { editing = null; draw(); input.focus(); }
  });
  // The list takes room, so closing it moves what's below. It closes once a click elsewhere is done, never while it's under way.
  const away = e => { if (!root.isConnected) return document.removeEventListener("click", away); if (!e.composedPath().includes(root)) open(false); };
  document.addEventListener("click", away);
  draw();
  return { draw, take };
}
