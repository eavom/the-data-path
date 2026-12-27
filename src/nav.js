// The site's own menu, the same on every page and in every theme: [page, address, icon, words].
import { btn, icon } from "./icons.js";

export const NAV = [["", "./", "roadmaps", "Roadmaps"], ["board", "?p=board", "board", "Learning Board"], ["search", "?p=search", "search", "Search"], ["notes", "?p=notes", "notes", "Notes"], ["issues", "?p=issues", "issues", "Issues"], ["settings", "?p=settings", "settings", "Settings"]];
export const nav = ui => `<nav class="x-nav" aria-label="Site">${btn("menu", "Menu", 'class="tb x-menu" aria-expanded="false" aria-controls="x-list"')}<div class="x-list" id="x-list">${NAV.filter(n => n[0] !== "issues" || ui.owner).map(([p, href, i, t]) => `<a href="${href}"${(ui.page || "") === p ? ' aria-current="page"' : ""}>${icon(i)}<span>${t}</span></a>`).join("")}</div><a class="x-bytes" href="?p=board" title="The Bytes you have earned">${icon("bytes", 22)}<b>0 Bytes</b></a></nav>`;

export function wireNav() {
  const n = document.querySelector(".x-nav"), b = n?.querySelector(".x-menu"); if (!b) return;
  const open = on => { n.classList.toggle("open", on); b.setAttribute("aria-expanded", on); };
  b.addEventListener("click", () => open(!n.classList.contains("open")));
  addEventListener("click", e => { if (!n.contains(e.target)) open(false); });
  addEventListener("keydown", e => { if (e.key === "Escape" && n.classList.contains("open")) { open(false); b.focus(); } });
}
