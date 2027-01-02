// Squads: the ones the reader is in, making one, and with &s=… who is in one and, for who runs it, changing it. &manage=1 is the owner's list (squad-manage.js). src/squads.js reads and writes them.
import { avatar } from "../avatar.js";
import { db, esc } from "../firebase.js";
import { btn, icon, relabel } from "../icons.js";
import { readerHref, squadHref } from "../mention.js";
import { draw, params, title, ui } from "../shell.js";
import { canManage, isOut, loadSetup } from "../squad-setup.js";
import { accountOf, addTo, ALL, CREATOR, disband, findPeople, fixed, given, isIn, link, make, members, mine, MOST, nameTaken, ofPath, removed, removeFrom, SQUAD_NAME } from "../squads.js";
import { detailsForm, managePage, wireDetails } from "./squad-manage.js";

const people = n => n === 1 ? "1 person" : `${n} people`;
const later = () => `<p class="note">${icon("lock")}<span>${ui.owner ? "The database doesn't know Squads yet. They work after the next Push to Dev, and until then you see what's there already." : "Squads open soon."}</span></p>`;
export function squadsPage() { const id = params.get("s"); title("Squads"); draw('<main class="tdp-main sq-main" id="sq"><p class="tdp-wait" role="status">Loading…</p></main>'); const root = document.querySelector("#sq"); loadSetup(db).then(() => id ? one(root, id) : ui.owner && params.get("manage") ? managePage(root, later) : all(root)).catch(() => { root.innerHTML = `<h1>Couldn't load this</h1><p>Check your connection and reload the page.</p>`; }); }

async function all(root) {
  const own = await mine(db, ui.user.uid), on = given(ui), made = (own || []).filter(s => s.id !== CREATOR || !ui.owner), rest = [...(ui.owner || made.some(s => s.id === CREATOR) ? [] : [fixed(ui, CREATOR)]), ...ui.paths.map(ofPath).filter(s => !on.some(o => o.id === s.id) && !isOut(s.id, ui.user.uid))];
  const line = (s, say) => `<li><a href="${s.path && !on.includes(s) ? "?p=" + s.path : squadHref(s.id)}"><i>${icon("squad", 22)}</i><span><b>@${esc(s.name)}</b><small>${esc(say)}</small></span></a></li>`;
  root.innerHTML = `<h1>Squads</h1><p class="tdp-lead">Mention a Squad in a note with @ and its name. Everyone in it can read that note and gets a notification.</p>${ui.owner ? `<div class="n-row">${btn("edit", "Manage Squads", 'class="tb main"', "?p=squads&manage=1")}</div>` : ""}${own ? "" : later()}
<h2>You're in these</h2><ul class="sq-list">${on.map(s => line(s, s.about)).join("")}${made.map(s => line(s, s.id === CREATOR ? s.about : `${people(s.members.length)}${s.by === ui.user.uid ? ", made by you" : ""}`)).join("")}</ul>
${rest.length ? `<h2>Others</h2><ul class="sq-list">${rest.map(s => line(s, s.path ? `${s.about}. Enroll to join.` : s.about)).join("")}</ul>` : ""}
<h2>Make a Squad</h2><form class="sq-form" id="sq-new"><label for="sq-name">Name</label><div class="n-row"><input id="sq-name" maxlength="30" autocomplete="off" autocapitalize="off" spellcheck="false" aria-describedby="sq-msg"${own ? "" : " disabled"}>${btn("plus", "Make it", `class="tb main"${own ? "" : " disabled"}`).replace('type="button"', 'type="submit"')}</div><p class="pf-m" id="sq-msg" role="status">3 to 30 letters and numbers. Only people you add can mention it. They and the site's owner can see it.</p></form>`;
  root.querySelector("#sq-new").addEventListener("submit", async e => {
    e.preventDefault(); const name = root.querySelector("#sq-name").value.trim().replace(/^@/, ""), say = t => { root.querySelector("#sq-msg").textContent = t; }, b = root.querySelector("#sq-new button");
    if (!SQUAD_NAME.test(name)) return say("Use only letters and numbers, 3 to 30 of them.");
    b.disabled = true; say("Making it…");
    try { if (await nameTaken(db, ui, name)) { b.disabled = false; return say(`There's already a Squad or a reader called @${name}.`); } location.href = squadHref(await make(db, ui.user.uid, name)); } catch { b.disabled = false; say("Couldn't make it. Check your connection and try again."); }
  });
}

const dot = t => t && !/[.!?]$/.test(t) ? t + "." : t;
async function one(root, id, done) {
  const set = fixed(ui, id), self = ui.user.uid, pub = ui.my.data.public, mineKey = pub.keys?.[pub.anon ? 1 : 0], boss = ui.owner;
  const back = (boss ? btn("edit", "Manage Squads", 'class="tb"', "?p=squads&manage=1") : "") + btn("back", "All Squads", 'class="tb"', "?p=squads");
  await link(db, ui); // so that a new member finds themselves here
  const inIt = given(ui).some(s => s.id === id), away = set && id !== CREATOR && !inIt && !boss;
  let got = away ? null : await members(db, id);
  if ((!got && !set) || (away && !(set.path && !ui.my.data.enrolled[set.path]))) { root.innerHTML = `<h1>This Squad isn't here</h1><p class="tdp-lead">It was deleted, or you aren't in it.</p>${back}`; return; }
  if (away) { root.innerHTML = `<h1>@${esc(set.name)}</h1><p class="tdp-lead">${esc(dot(set.about))} Enroll to join it and see who's in it.</p>${btn("go", "See the roadmap", 'class="tb main"', "?p=" + set.path)}`; return; }
  const old = !got; if (old) got = { list: inIt ? [{ uid: self }] : [], count: 1, more: null };
  // s: the document of a Squad with its own list of members. squad: what it's called, for every kind.
  const s = got.squad, squad = { ...s, ...set, id }, owns = s && !set && s.by === self, runs = !old && (boss ? canManage() : owns), into = inIt || !!s?.members.includes(self); title("@" + squad.name);
  const gone = runs && set && !s ? await removed(db, id) : [];
  const off = (m, me) => !runs || (s && m.uid === s.by) || (me && !s) || (!m.uid && !m.name) ? "" : btn(me ? "out" : "close", me ? "Leave" : "Remove", `class="tb" data-off="${esc(m.uid || "")}" data-who="${esc(m.name || "")}"${me ? "" : ` aria-label="Remove ${esc(m.name || "anonymous reader")}"`}`);
  const row = (m, end = off) => { const me = m.uid === self || (mineKey && m.key === mineKey), x = me ? pub : m, shown = me || m.name;
    return `<li>${avatar(shown ? x.avatar : "", 40)}<span>${me ? `<b>${esc(pub.name)}</b> <strong>you</strong>${pub.anon ? "<small>Anonymous to others</small>" : ""}` : m.name ? `<a href="${readerHref(m.name)}">${esc(m.name)}</a>` : `<span aria-label="Anonymous reader">••••••••</span>`}${s && !set && m.uid === s.by ? "<small>Made this Squad</small>" : ""}</span>${end(m, me)}</li>`; };
  const lead = dot(squad.about) + (set ? (id === ALL && !boss ? ` Only @${fixed(ui, CREATOR).name} can mention it.` : "") + (set.path ? " It can be mentioned in notes written in that roadmap." : "") : into ? " Only the people in it can mention it. They and the site's owner can see it." : " You aren't in this Squad, so you can't mention it or read notes shared with it.");
  const hint = set?.path ? "They don't have to be enrolled, but they must be able to see the roadmap." : id === ALL ? "Everyone who signs up is in it, so this is only for people you removed." : "";
  root.innerHTML = `<h1 class="sq-name">@${esc(squad.name)}</h1><p class="tdp-lead">${esc(lead.trim())}</p>${old || (boss && !runs) ? later() : ""}
${runs ? `<h2>Name and description</h2>${detailsForm(squad)}<h2>Add someone</h2><form class="sq-form" id="sq-add"><label for="sq-who">Username</label><div class="n-row"><input id="sq-who" maxlength="21" autocomplete="off" autocapitalize="off" spellcheck="false" list="sq-some"${hint ? ' aria-describedby="sq-hint"' : ""}><datalist id="sq-some"></datalist>${btn("plus", "Add", 'class="tb main"').replace('type="button"', 'type="submit"')}</div>${hint ? `<p class="pf-m" id="sq-hint">${hint}</p>` : ""}</form>` : ""}
<h2 id="sq-count">${old ? "Members" : people(got.count)}</h2><p class="pf-m" id="sq-msg" role="status"></p><ul class="sq-people" id="sq-in">${got.list.map(m => row(m)).join("")}</ul><div class="n-row">${got.more ? btn("down", "Show more", 'class="tb" data-more') : ""}</div>
${gone.length ? `<h2>Removed by you</h2><p>They don't come back by signing in or enrolling, only when you add them.</p><ul class="sq-people" id="sq-out">${gone.map(m => row(m, m => btn("plus", "Add back", `class="tb" data-on="${esc(m.uid)}"`))).join("")}</ul>` : ""}
<div class="n-row sq-end">${back}${owns || (runs && !set) ? btn("trash", "Delete this Squad", 'class="tb danger" data-end') : s?.members.includes(self) && s.by !== self ? btn("out", "Leave this Squad", 'class="tb danger" data-end') : ""}</div>`;
  const $ = q => root.querySelector(q), say = t => { $("#sq-msg").textContent = t; }, again = t => one(root, id, t);
  if (done) say(done);
  let sure = false;
  root.onclick = async e => {
    const b = e.target.closest("button"); if (!b || b.type === "submit") return;
    try {
      if ("more" in b.dataset) { b.disabled = true; got = await members(db, id, got.more); $("#sq-in").insertAdjacentHTML("beforeend", got.list.map(m => row(m)).join("")); b.disabled = false; if (!got.more) b.remove(); }
      else if ("off" in b.dataset) {
        const name = b.dataset.who; b.disabled = true; const who = b.dataset.off || await accountOf(db, name);
        if (!who) { b.disabled = false; return say(`${name} hasn't opened DataStreak since Squads came, so they can't be removed yet.`); }
        await removeFrom(db, squad, who); await again(`Removed ${name || "them"}.`);
      }
      else if (b.dataset.on) { b.disabled = true; await addTo(db, self, squad, b.dataset.on); await again("Added back. They get a notification."); }
      else if ("end" in b.dataset) {
        if (!sure) { sure = true; return relabel(b, runs ? "Click again to delete it" : "Click again to leave"); }
        b.disabled = true; await (runs ? disband(db, id) : removeFrom(db, squad, self)); location.href = runs && !owns ? "?p=squads&manage=1" : "?p=squads";
      }
    } catch { b.disabled = false; say("That didn't work. Check your connection and try again."); }
  };
  if (!runs) return;
  wireDetails(root, squad, () => again("Saved."));
  let turn = 0;
  $("#sq-who").addEventListener("input", async e => { const q = e.target.value.trim().replace(/^@/, ""), t = ++turn; if (!q) return; const some = await findPeople(db, q).catch(() => []); if (t === turn) $("#sq-some").innerHTML = some.map(r => `<option value="${esc(r.name)}"></option>`).join(""); });
  $("#sq-add").addEventListener("submit", async e => {
    e.preventDefault(); const q = $("#sq-who").value.trim().replace(/^@/, ""), b = $("#sq-add button"); if (!q) return say("Write a username.");
    if (!/^[A-Za-z0-9]{3,20}$/.test(q)) return say("That isn't a username.");
    if (s && s.members.length >= MOST) return say(`A Squad holds up to ${MOST} people.`);
    b.disabled = true; say("Adding…");
    try {
      const who = await accountOf(db, q); b.disabled = false;
      if (!who) return say(`Nobody shows the username ${q}. They may be anonymous, or haven't opened DataStreak since Squads came.`);
      if (await isIn(db, id, who)) return say("They're in this Squad already.");
      await addTo(db, self, squad, who); await again(`Added ${q}. They get a notification.`); $("#sq-who").focus();
    } catch { b.disabled = false; say("Couldn't add them. Check your connection and try again."); }
  });
}
