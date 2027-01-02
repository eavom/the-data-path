// A note someone shared, by itself: ?p=note&id=… For notes from the Notes page, and from roadmaps the reader isn't enrolled in.
import { bell } from "../bell.js";
import { btn } from "../icons.js";
import { otherNote } from "../others.js";
import { placeOf } from "../places.js";
import { draw, params, title, ui } from "../shell.js";
import { esc } from "../firebase.js";

export async function sharedPage() {
  title("Note"); draw('<main class="tdp-main tdp-nb" id="sh-root"><p class="tdp-wait" role="status">Loading…</p></main>');
  const root = document.querySelector("#sh-root"), id = params.get("id") || "", n = id && !id.includes("/") && await bell().note(id);
  if (!n) { root.innerHTML = `<h1>This note isn't here</h1><p class="tdp-lead">It was deleted, or it isn't shared with you any more.</p>${btn("roadmaps", "Roadmaps", 'class="tb"', "./")}`; return; }
  const at = placeOf(n.note), p = at && ui.paths.find(x => x.id === at.path);
  root.innerHTML = `<h1>A note for you</h1>${n.where ? `<p class="tdp-lead">Written in ${esc(p ? p.name + ", " : "")}${esc(n.where)}</p>` : ""}<div id="sh-note"></div><div class="n-row">${p ? btn("go", ui.my.data.enrolled[p.id] ? "Open it there" : `See ${esc(p.name)}`, 'class="tb main"', `?p=${p.id}&shared=${encodeURIComponent(id)}#${esc(at.place)}`) : ""}</div>`;
  root.querySelector("#sh-note").append(await otherNote(n));
}
