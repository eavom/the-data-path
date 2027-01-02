// Typing @ in a note: a list of Squads and readers to pick from, and a line that says who will be able to read the note.
// Only what was picked, or typed in full, is a mention. An @ inside pasted or quoted text, like a Python decorator, never shares a note.
import { avatar } from "./avatar.js";
import { db, esc } from "./firebase.js";
import { icon } from "./icons.js";
import { placeOf } from "./places.js";
import { says } from "./share.js";
import { ui } from "./shell.js";
import { accountOf, findPeople, mentionable } from "./squads.js";

const AT = /(^|[^A-Za-z0-9@])@([A-Za-z0-9]{0,30})$/;
export const squadHref = id => `?p=squads&s=${encodeURIComponent(id)}`, readerHref = name => `?p=reader&name=${encodeURIComponent(name)}`;
// Names in a row: "Ann, Ben and @team".
export const inWords = list => list.length < 2 ? list.join("") : list.slice(0, -1).join(", ") + " and " + list[list.length - 1];

// d: the note's draft. d.to: everyone picked so far, also those whose name was deleted from the text since.
export function mentionField(area, { id, d, path, changed }) {
  const box = document.createElement("div"), who = document.createElement("p"); d.to ??= [];
  box.className = "mn-list"; box.id = id + "-m"; box.hidden = true; box.setAttribute("role", "listbox"); box.setAttribute("aria-label", "Mention"); who.className = "mn-who"; who.setAttribute("role", "status");
  area.after(box, who); for (const [k, v] of [["role", "combobox"], ["aria-controls", box.id], ["aria-expanded", "false"], ["aria-autocomplete", "list"]]) area.setAttribute(k, v);
  let found = [], at = 0, turn = 0, shut = false;
  const active = () => d.to.filter(t => says(d.text, t.name));
  const typed = () => area.selectionStart === area.selectionEnd && AT.exec(area.value.slice(0, area.selectionStart))?.[2];
  const open = on => { box.hidden = !on; area.setAttribute("aria-expanded", on); if (!on) area.removeAttribute("aria-activedescendant"); };
  function tell() {
    const now = active(), gone = now.filter(t => t.gone), to = now.filter(t => !t.gone);
    const html = (to.length ? `${icon("bell", 16)}<span><b>${esc(inWords(to.map(t => (t.id ? "@" : "") + t.name)))}</b> can read this note and ${to.length > 1 || to[0].id ? "get" : "gets"} a notification.${ui.my.data.public.anon ? " You're anonymous, so they don't see who wrote it." : ""}</span>` : `<span class="n-mut">Only you can read this note. Type @ to share it with someone or a Squad.</span>`)
      + (gone.length ? `<span class="n-mut">${esc(inWords(gone.map(t => t.name)))} can't be mentioned yet. They have to open DataStreak once first.</span>` : "");
    if (who.html !== html) { who.html = html; who.innerHTML = html; }
  }
  function draw() {
    at = Math.min(at, Math.max(0, found.length - 1));
    box.innerHTML = found.map((x, i) => `<button type="button" role="option" id="${id}-m${i}" tabindex="-1" aria-selected="${i === at}" data-i="${i}">${x.id ? `<i>${icon("squad", 18)}</i>` : avatar(x.avatar, 28)}<span><b>@${esc(x.name)}</b><small>${esc(x.about || "")}</small></span></button>`).join("") || `<p class="n-mut">Nobody with that name. Anonymous readers can't be mentioned.</p>`;
    open(true); if (found.length) area.setAttribute("aria-activedescendant", `${id}-m${at}`); else area.removeAttribute("aria-activedescendant");
    box.children[at]?.scrollIntoView({ block: "nearest" });
  }
  async function look() {
    const q = typed(), mine = ++turn; if (q == null || q === false || shut) { if (q == null || q === false) shut = false; return open(false); }
    const low = q.toLowerCase(), self = ui.my.data.public.name?.toLowerCase();
    const squads = (await mentionable(db, ui, path)).filter(s => s.name.toLowerCase().includes(low)); if (mine !== turn) return;
    found = squads; at = 0; draw();
    await new Promise(ok => setTimeout(ok, 150)); if (mine !== turn) return;
    const people = await findPeople(db, q).catch(() => []); if (mine !== turn) return;
    found = [...squads, ...people.filter(r => r.name.toLowerCase() !== self)]; draw();
  }
  function add(x) {
    if (d.to.some(t => x.id ? t.id === x.id : !t.id && t.name.toLowerCase() === x.name.toLowerCase())) return;
    const t = x.id ? { id: x.id, name: x.name } : { uid: "", name: x.name }; d.to.push(t);
    if (!x.id) t.wait = accountOf(db, x.name).then(uid => { t.uid = uid || ""; t.gone = !uid; }, () => { t.gone = true; }).then(() => { delete t.wait; tell(); });
  }
  function pick(x) {
    const end = area.selectionStart, start = end - typed().length; add(x);
    area.setRangeText(x.name + (/^\s/.test(area.value.slice(end)) ? "" : " "), start, end, "end"); if (/^\s/.test(area.value.slice(area.selectionStart))) area.selectionStart = area.selectionEnd = area.selectionEnd + 1;
    d.text = area.value; turn++; open(false); changed(); tell(); area.focus();
  }
  area.addEventListener("input", e => {
    d.text = area.value;
    // A name typed to its end counts too, once the next sign follows it.
    const full = e.inputType === "insertText" && /@([A-Za-z0-9]+)[^A-Za-z0-9]$/.exec(area.value.slice(0, area.selectionStart)); if (full && !box.hidden) { const x = found.find(f => f.name.toLowerCase() === full[1].toLowerCase()); if (x) add(x); }
    tell(); look();
  });
  area.addEventListener("click", look); area.addEventListener("blur", () => { turn++; open(false); });
  area.addEventListener("keydown", e => {
    if (box.hidden || e.isComposing) return;
    if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); shut = true; turn++; open(false); }
    else if (!found.length) return;
    else if (e.key === "Enter" || e.key === "Tab") { e.preventDefault(); pick(found[at]); }
    else if (e.key === "ArrowDown" || e.key === "ArrowUp") { e.preventDefault(); at = (at + (e.key === "ArrowDown" ? 1 : -1) + found.length) % found.length; draw(); }
  });
  box.addEventListener("pointerdown", e => e.preventDefault()); // the text keeps the focus
  box.addEventListener("click", e => { const b = e.target.closest("[data-i]"); if (b) pick(found[b.dataset.i]); });
  tell();
  return { done: async () => { await Promise.all(active().map(t => t.wait)); return active().filter(t => !t.gone).map(({ id, uid, name }) => id ? { id, name } : { uid, name }); } };
}

// A note's text with its mentions as links. html: the text, already safe. to: who it mentions.
export function withLinks(html, to) {
  for (const t of to) html = html.replace(new RegExp(`(^|[^A-Za-z0-9@/=])@(${t.name})(?![A-Za-z0-9])`, "gi"), (all, before, name) => `${before}<a class="mn" href="${esc(t.id ? squadHref(t.id) : readerHref(t.name))}">@${name}</a>`);
  return html;
}
export const pathOfNote = id => id && placeOf(id)?.path;
