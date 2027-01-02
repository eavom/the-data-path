// Notes that others wrote and share with this reader, drawn like the reader's own but without Edit and Delete.
import { avatar } from "./avatar.js";
import { db, esc } from "./firebase.js";
import { linked } from "./notebook.js";
import { withLinks } from "./mention.js";
import { toOf } from "./share.js";
import { person } from "./squads.js";

const when = t => t ? new Date(t).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" }) : "";
export const nameOf = p => p ? p.name : "An anonymous reader";
export async function otherNote(n, mark) {
  const p = await person(db, n.by), e = document.createElement("article"); e.className = "n-note n-other" + (mark ? " tdp-found" : ""); e.dataset.shared = n.id;
  e.innerHTML = `<p class="n-by">${avatar(p?.avatar || "", 30)}<span><b>${p ? `<a href="?p=reader&name=${encodeURIComponent(p.name)}">${esc(p.name)}</a>` : nameOf(p)}</b> <small>${esc(when(n.at?.toMillis?.()))}</small></span></p>${n.title ? `<h3>${esc(n.title)}</h3>` : ""}${n.text ? `<p class="n-text">${withLinks(linked(n.text), toOf(n))}</p>` : ""}`;
  return e;
}
