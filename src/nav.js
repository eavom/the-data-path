// The site's own menu, the same on every page and in every theme: [page, address, icon, words].
import { bellButton } from "./bell.js";
import { btn, icon } from "./icons.js";

export const NAV = [["", "./", "roadmaps", "Roadmaps"], ["board", "?p=board", "board", "Learning Board"], ["practice", "?p=practice", "code", "Practice"], ["search", "?p=search", "search", "Search"], ["notes", "?p=notes", "notes", "Notes"], ["issues", "?p=issues", "issues", "Issues"]];
// own: what a theme puts in its bar by itself, "search", "bytes" or "bell". Inside a roadmap, Roadmaps is the open one.
const openPage = ui => ui.paths.some(p => p.id === ui.page) ? "" : ui.page || "";
export const nav = (ui, own = []) => `<nav class="x-nav" aria-label="Site">${btn("menu", "Menu", 'class="tb x-menu" aria-expanded="false" aria-controls="x-list"')}<div class="x-list" id="x-list">${NAV.filter(n => (n[0] !== "issues" || ui.owner) && !own.includes(n[0])).map(([p, href, i, t]) => `<a href="${href}"${openPage(ui) === p ? ' aria-current="page"' : ""}>${icon(i)}<span>${t}</span></a>`).join("")}</div>${own.includes("bytes") ? "" : `<a class="x-bytes" href="?p=board" title="The Bytes you have earned">${icon("bytes", 22)}<b>0 Bytes</b></a>`}${own.includes("bell") ? "" : bellButton}</nav>`;

// The tabs of Settings: [tab, icon, words]. The menu that opens from the avatar lists the same ones.
const SETTINGS = [["profile", "user", "Your profile"], ["theme", "theme", "Theme"], ["data", "lock", "Your data"], ["roadmaps", "eye", "Who sees each roadmap"]];
export const tabs = ui => SETTINGS.filter(s => s[0] !== "roadmaps" || ui.owner);
export const tabHref = id => `?p=settings&tab=${id}`;
export const tabLinks = ui => tabs(ui).map(([id, i, t]) => `<a href="${tabHref(id)}" data-tab="${id}">${icon(i)}<span>${t}</span></a>`).join("");
export const settingsNav = ui => `<nav class="x-set" aria-label="Settings"><a href="?p=squads" data-squads>${icon("squad")}<span>Squads</span></a><a href="?p=settings">${icon("settings")}<span>Settings</span></a>${tabLinks(ui)}</nav>`;

export function wireNav() {
  document.querySelector(".x-set")?.addEventListener("click", e => { if (e.target.closest("a")) e.target.closest("details").open = false; });
  const n = document.querySelector(".x-nav"), b = n?.querySelector(".x-menu"); if (!b) return;
  const open = on => { n.classList.toggle("open", on); b.setAttribute("aria-expanded", on); };
  b.addEventListener("click", () => open(!n.classList.contains("open")));
  addEventListener("click", e => { if (!n.contains(e.target)) open(false); });
  addEventListener("keydown", e => { if (e.key === "Escape" && n.classList.contains("open")) { open(false); b.focus(); } });
}
