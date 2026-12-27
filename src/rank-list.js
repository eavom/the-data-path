// How the ranking looks: the whole one on the Learning Board, and the first few on a roadmap's page. src/ranking.js reads and sends it.
import { avatar } from "./avatar.js";
import { size } from "./bytes.js";
import { db, esc } from "./firebase.js";
import { btn, icon } from "./icons.js";
import { kept } from "./progress.js";
import { readRanking } from "./ranking.js";
import { bytesIn, share, ui } from "./shell.js";

const FEW = 5, name = t => esc(t).replace(/([a-z0-9])(?=[A-Z])/g, "$1<wbr>"); // a long name breaks between its words
// r: undefined while it loads, null while the database has no ranking yet, "offline" when it can't be read.
export function rankList(r, bytes, few = false) {
  const head = `<h2>${icon("cup")}Ranking</h2>`, p = ui.my.data.public, own = p.keys?.[p.anon ? 1 : 0], self = place => ({ key: own, bytes, place });
  const row = x => { const me = x.key === own; return `<li class="${me ? "me" : ""}"><b>${x.place}</b>${avatar(me ? p.avatar : x.avatar, 36)}<span>${me ? `${name(p.name)} <small>${p.anon ? "You, anonymous to others" : "You"}</small>` : x.name ? `<a href="?p=reader&name=${encodeURIComponent(x.name)}">${name(x.name)}</a>` : `<span aria-label="Anonymous reader">••••••••</span>`}</span><em>${icon("bytes", 18)}${size(+x.bytes || 0)}</em></li>`; };
  const more = few ? btn("board", "See the whole ranking", 'class="tb"', "?p=board") : btn("edit", "Change username or avatar", 'class="tb"', "?p=settings&tab=profile");
  if (r === undefined) return `${head}<p role="status">Loading the ranking…</p>`;
  if (r === "offline") return `${head}<p>Couldn't load the ranking. Check your connection and reload the page.</p>`;
  if (!r) return `${head}<p>${ui.owner ? "Everyone who signs in appears here after the next Push to Dev. Until then you only see yourself." : "The ranking opens soon. Until then you only see yourself."}</p><ol>${row(self(1))}</ol>${more}`;
  return `${head}<p class="l-big">You're number <b>${r.place}</b> of ${r.count}</p><ol>${r.list.map(row).join("")}${r.list.some(x => x.key === own) ? "" : row(self(r.place))}</ol>${more}`;
}

// The first few and the reader, on the first page of a roadmap: beside what's there when it fits, else after it. Returns a function that asks again.
export function rankOnPath(root) {
  const main = root.querySelector("main"), side = root.querySelector("#side"), box = document.createElement("aside"); if (!main) return () => {};
  box.className = "l-rank rk"; box.setAttribute("aria-label", "Ranking"); (side || main).append(box);
  let asked = false;
  const ask = async () => {
    const bytes = bytesIn(Object.values(kept(ui.user.uid))); let r; asked = true; if (!box.innerHTML) box.innerHTML = rankList(undefined, bytes, true);
    try { await share(); r = await readRanking(db, bytes, FEW); } catch { r = "offline"; }
    box.innerHTML = rankList(r, bytes, true);
  };
  const place = () => {
    const first = /^(|#map|#path|#today)$/.test(location.hash); box.hidden = !first;
    main.classList.toggle("rk-wide", first && !side && main.clientWidth >= 1000); if (first && !asked) ask();
  };
  addEventListener("hashchange", place); new ResizeObserver(place).observe(main); place();
  return () => { if (asked && !box.hidden) ask(); else asked = false; };
}
