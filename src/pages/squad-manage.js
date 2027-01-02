// The owner's page for every Squad: ?p=squads&manage=1. Changing one happens on its own page (squads.js), with the forms from here.
import { esc, db } from "../firebase.js";
import { btn, icon } from "../icons.js";
import { squadHref } from "../mention.js";
import { title, ui } from "../shell.js";
import { ALL, allFixed, CREATOR, edit, made, nameTaken, person, sizeOf, SQUAD_NAME } from "../squads.js";

const people = n => n == null ? "" : n === 1 ? "1 person" : `${n} people`;
export async function managePage(root, later) {
  title("Manage Squads"); const fixed = allFixed(ui), list = await made(db), sizes = await Promise.all(fixed.map(s => s.id === CREATOR ? null : sizeOf(db, s.id))), by = await Promise.all((list || []).map(s => person(db, s.by)));
  const line = (s, say) => `<li data-name="${esc(s.name.toLowerCase())}"><a href="${squadHref(s.id)}"><i>${icon("squad", 22)}</i><span><b>@${esc(s.name)}</b><small>${esc(say)}</small></span></a>${list ? btn("edit", "Manage", `class="tb" aria-label="Manage @${esc(s.name)}"`, squadHref(s.id)) : ""}</li>`;
  const some = (head, from) => `<h2>${head}</h2><ul class="sq-list sq-manage">${from.map(s => line(s, [s.about, people(sizes[fixed.indexOf(s)])].filter(Boolean).join(" · "))).join("")}</ul>`;
  root.innerHTML = `<h1>Manage Squads</h1><p class="tdp-lead">Rename any Squad, change its description, and add or remove people. Only you see this page.</p>${list ? "" : later()}
${some("Default Squads", fixed.filter(s => s.id === ALL || s.id === CREATOR))}${some("Roadmap Squads", fixed.filter(s => s.path))}
<h2>Made by readers</h2>${list?.length ? `${list.length > 8 ? `<form class="sq-form" id="sq-find"><label for="sq-q">Find a Squad</label><input id="sq-q" type="search" autocomplete="off"></form>` : ""}<ul class="sq-list sq-manage" id="sq-made">${list.map((s, i) => line(s, `${people(s.members.length)}, made by ${s.by === ui.user.uid ? "you" : by[i]?.name || "an anonymous reader"}`)).join("")}</ul>` : `<p>${list ? "Nobody has made a Squad yet." : "You'll see them here after the next Push to Dev."}</p>`}
<div class="n-row sq-end">${btn("back", "All Squads", 'class="tb"', "?p=squads")}</div>`;
  root.querySelector("#sq-find")?.addEventListener("submit", e => e.preventDefault());
  root.querySelector("#sq-q")?.addEventListener("input", e => { const q = e.target.value.trim().replace(/^@/, "").toLowerCase(); for (const li of root.querySelectorAll("#sq-made li")) li.hidden = !li.dataset.name.includes(q); });
}

// Name and description, for the owner and for who made the Squad. saved: called after a change.
export const detailsForm = s => `<form class="sq-form sq-edit" id="sq-edit"><label for="sq-ename">Name</label><input id="sq-ename" maxlength="30" autocomplete="off" autocapitalize="off" spellcheck="false" value="${esc(s.name)}"><label for="sq-about">Description</label><input id="sq-about" maxlength="160" autocomplete="off" value="${esc(s.about || "")}"><div class="n-row">${btn("check", "Save", 'class="tb main"').replace('type="button"', 'type="submit"')}</div><p class="pf-m" id="sq-emsg" role="status"></p></form>`;
export function wireDetails(root, s, saved) {
  const $ = q => root.querySelector(q), say = t => { $("#sq-emsg").textContent = t; }, b = $("#sq-edit button");
  $("#sq-edit").addEventListener("submit", async e => {
    e.preventDefault(); const name = $("#sq-ename").value.trim().replace(/^@/, ""), about = $("#sq-about").value.trim();
    if (!SQUAD_NAME.test(name)) return say("Use only letters and numbers in the name, 3 to 30 of them.");
    if (name === s.name && about === (s.about || "")) return say("Nothing to save yet.");
    b.disabled = true; say("Saving…");
    try {
      if (name.toLowerCase() !== s.name.toLowerCase() && await nameTaken(db, ui, name, s)) { b.disabled = false; return say(`@${name} is taken by another Squad or a reader.`); }
      await edit(db, s.id, name, about); await saved();
    } catch { b.disabled = false; say("Couldn't save it. Check your connection and try again."); }
  });
}
