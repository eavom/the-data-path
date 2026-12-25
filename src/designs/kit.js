// Pieces that designs share. A design may use any of them, with kit.css for the styles, or none.
export const hide = t => `<span class="x-hide">${t}</span>`;
// A path's days or weeks, grouped by stage: [{ name, units }]
export const stagesOf = s => s.units.reduce((all, u) => { const last = all[all.length - 1]; last && last.name === u.topic ? last.units.push(u) : all.push({ name: u.topic || s.name, units: [u] }); return all; }, []);
export const links = (ui, here) => {
  const link = (href, t, on, c = "") => `<a href="${href}"${c}${on ? ' aria-current="page"' : ""}>${ui.esc(t)}</a>`;
  return `<nav class="x-nav" aria-label="Site">${ui.paths.map(p => link("?p=" + p.id, p.name, here === p.name, ' class="x-wide"')).join("")}${link("?p=search", "Search", ui.page === "search")}${link("?p=notes", "Notes", ui.page === "notes")}</nav>`;
};
export const me = ui => `<details class="x-me"><summary aria-label="${ui.esc(ui.name)}">${ui.photo() || `<b>${ui.esc(ui.name[0])}</b>`}</summary><div><span>${ui.esc(ui.name)}</span>${ui.devSwitch()}${ui.signOut}</div></details>`;
// The buttons that choose a path on the home page; wireHome listens to them.
export const pick = ui => `<div class="x-pick" role="group" aria-label="Path">${ui.paths.map(p => `<button type="button" data-path="${p.id}">${ui.esc(p.name)}</button>`).join("")}</div>`;

export function wireMe() {
  const m = document.querySelector(".x-me");
  addEventListener("click", e => { if (m.open && !m.contains(e.target)) m.open = false; });
  addEventListener("keydown", e => { if (e.key === "Escape" && m.open) { m.open = false; m.querySelector("summary").focus(); } });
}
// Calls draw(summary, path, switched) with the chosen path's progress, again when it's fresher, and with null when it can't be read.
export function wireHome(ui, root, draw) {
  let open = ui.last, all = null;
  const run = switched => { root.querySelectorAll("[data-path]").forEach(b => b.setAttribute("aria-pressed", b.dataset.path === open.id)); if (all) draw(all[ui.paths.indexOf(open)] || null, open, switched); };
  root.addEventListener("click", e => { const b = e.target.closest("[data-path]"); if (b && b.dataset.path !== open.id) { open = ui.paths.find(p => p.id === b.dataset.path); run(true); } });
  const got = now => { all = now; run(false); };
  run(false); ui.progress(got).then(got).catch(() => { if (!all) got([]); });
}
// Inside a path: calls draw with where the reader is, on every move and every tick. n is the day or week, k the part or -1.
export function follow(root, trail, draw) {
  const run = () => {
    const t = trail(); if (!t) return;
    root.classList.toggle("x-inner", !/^(|#map|#path)$/.test(location.hash));
    const u = t.at?.u ?? (t.next ? t.next.n - 1 : t.all.length - 1), k = t.at?.k ?? -1, day = t.all[u], list = t.all.flatMap(d => d.parts.map(p => ({ ...p, n: d.n }))), i = k < 0 ? -1 : list.findIndex(p => p.href === day.parts[k].href);
    const stages = stagesOf(t), s = Math.max(0, stages.findIndex(g => g.units.some(x => x.n === u + 1)));
    draw({ t, n: u + 1, k, day, unit: t.units[u], part: day.parts[k], before: list[i - 1], after: i < 0 ? t.next : list[i + 1], stage: stages[s], s, stages });
  };
  const top = () => { if (scrollY < 260) scrollTo(0, 0); root.ownerDocument.querySelector("#tabs [aria-current=page]")?.scrollIntoView({ block: "nearest", inline: "center" }); };
  root.addEventListener("click", () => setTimeout(run, 60));
  addEventListener("hashchange", () => { top(); setTimeout(run, 0); }); run(); top();
}
