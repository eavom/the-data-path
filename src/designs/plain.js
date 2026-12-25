// The first look of the site. A design is one file here and one in CSS, named by src/design.js and src/design.css.
// header(ui, here): the inside of the bar, with ui.signOut in it. landing(ui, note): with ui.signIn(note) in it.
// home(ui): with ui.account in it. Optional: onPage(ui) once a page's bar is there, onHome(ui),
// onPath(ui, path, root, trail) once a path is on the page; trail() says how far the reader is and where (src/units.js).
const cards = (ui, link) => `<ul class="tdp-paths">${ui.paths.map(p => `<li style="--c:${p.color}"><h2>${link ? `<a href="?p=${p.id}">${ui.esc(p.name)}</a>` : ui.esc(p.name)}</h2><p class="tdp-len">${ui.esc(p.len)}</p><p>${ui.esc(p.about)}</p></li>`).join("")}</ul>`;

export const header = (ui, here) => `<a class="tdp-home" href="./">The Data Path</a>${here ? `<span class="tdp-here">${ui.esc(here)}</span>` : ""}<nav class="tdp-links" aria-label="Site">${[["search", "Search"], ["notes", "Notes"]].map(([p, t]) => `<a class="tdp-link" href="?p=${p}"${ui.page === p ? ' aria-current="page"' : ""}>${t}</a>`).join("")}</nav>${ui.devSwitch()}<span class="tdp-who">${ui.photo()}<span class="tdp-name">${ui.esc(ui.name)}</span></span>${ui.signOut}`;

export const landing = (ui, note) => `<main class="tdp-main"><h1>The Data Path</h1><p class="tdp-lead">Study paths for data engineers. Tick off each step, take the tests and keep notes. Your progress follows you to any browser.</p>
<div class="tdp-in">${ui.signIn(note)}</div>
${cards(ui, false)}
<p class="tdp-small">${ui.privacy}</p></main>`;

export const home = ui => `<main class="tdp-main"><h1>Choose a path</h1><p class="tdp-lead">Each path keeps its own progress. You can follow both.</p><p class="tdp-find"><a href="?p=search">Search</a> <a href="?p=search#adv=1">Advanced search</a></p>${cards(ui, true)}
${ui.account}</main>`;
