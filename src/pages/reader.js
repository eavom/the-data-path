// Another reader's public profile: ?p=reader&name=… It shows what the ranking shows, and nothing for an anonymous reader.
import { avatar } from "../avatar.js";
import { size } from "../bytes.js";
import { db, esc } from "../firebase.js";
import { btn, icon } from "../icons.js";
import { readReader } from "../ranking.js";
import { draw, params, title } from "../shell.js";

export async function readerPage() {
  title("Reader");
  draw('<main class="tdp-main" id="r-root"><p class="tdp-wait" role="status">Loading…</p></main>');
  const root = document.querySelector("#r-root"), back = btn("board", "Learning Board", 'class="tb"', "?p=board"); let r;
  try { r = await readReader(db, params.get("name") || ""); } catch { root.innerHTML = `<h1>Couldn't load this profile</h1><p>Check your connection and reload the page.</p>${back}`; return; }
  if (!r) { root.innerHTML = `<h1>Nobody to see here</h1><p class="tdp-lead">No reader shows this username. They may have changed it or gone anonymous.</p>${back}`; return; }
  title(r.name);
  root.innerHTML = `<div class="r-who">${avatar(r.avatar, 120)}<div><h1>${esc(r.name)}</h1><p>${icon("cup", 24)}Number <b>${r.place}</b> in the ranking</p><p>${icon("bytes", 24)}<b>${size(+r.bytes || 0)}</b></p></div></div>${back}`;
}
