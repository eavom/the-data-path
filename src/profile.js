// The reader's profile: the page after the first sign-in, and "Your profile" in Settings. Both are one form with one Save button.
// Others see the username and the avatar (src/ranking.js). First and last name, gender, email address and mobile number are in
// users/{uid}/me/profile and favourite avatars in me/avatars, which only the reader can read. An address that GitHub gives is shown and not stored again.
import { AVATAR, avatar, randomAvatar } from "./avatar.js";
import { BOOT } from "./env.js";
import { db, esc } from "./firebase.js";
import { btn, icon } from "./icons.js";
import { keptFor } from "./keep.js";
import { claim, freeName, inTurn, isFree, NAME, randomName } from "./ranking.js";
import { now, share, site, SITE, title, ui, wireOut } from "./shell.js";

const GENDERS = [["woman", "Female"], ["man", "Male"], ["other", "Other"], ["none", "Prefer not to say"]], SHOWN = [["woman", "Female"], ["man", "Male"], ["", "All"]];
const LATER = BOOT.local ? "Your other browsers get it after the next Push to Dev." : "Your other browsers will ask you once more.";
const RULE = "3 to 20 letters and numbers. Nobody else can have the same one.", SHOW = 12, MOST = 60;
const text = (id, label, value, more = "", hint = "") => `<p class="pf-f"><label for="pf-${id}">${label}</label><input id="pf-${id}" name="${id}" value="${esc(value || "")}" maxlength="100" aria-describedby="pf-${id}-m" ${more}><span class="pf-m" id="pf-${id}-m">${hint}</span></p>`;

export const nameSection = () => `<section id="st-profile"><h2>${icon("user", 22)}Your profile</h2><div class="pf" id="pf"></div></section>`;

// after(): once everything is saved. first: this is the page after the first sign-in. kept: what was typed before a reload.
export function wireProfile(root, { first = false, after, kept } = {}) {
  const mine = ui.my.data.profile, pub = ui.my.data.public, given = ui.user.email || "", git = ui.user.reloadUserInfo?.screenName; // which GitHub account this is, for someone who has two
  const d = { first: "", last: "", gender: "", mobile: "", email: "", ...mine, name: pub.name, avatar: pub.avatar, own: !!pub.own };
  const typed = () => ["name", "avatar", "first", "last", "gender", "email", "mobile"].map(k => (d[k] || "").trim()).join("\n"); let saved = typed();
  Object.assign(d, kept);
  let who = /^(wo)?man$/.test(d.gender) ? d.gender : "", some = [], look = 0, busy = false;
  const $ = s => root.querySelector(s), tell = (id, t, bad) => { const m = $(`#pf-${id}-m`); m.textContent = t; m.classList.toggle("bad", !!bad); $(`#pf-${id}`)?.setAttribute("aria-invalid", !!bad); };
  const deal = () => { some = Array.from({ length: SHOW - 1 }, () => randomAvatar(who)); };
  // Favourites are kept at once, without Save, and stay in view while the rest is shuffled.
  const favs = () => (ui.my.data.avatars.fav || []).filter(c => AVATAR.test(c));
  const tile = (c, liked) => `<span class="pf-one"><button type="button" data-av="${c}" aria-pressed="${c === d.avatar}" aria-label="${c === d.avatar ? "Your avatar" : "Use this avatar"}">${avatar(c, 72)}</button><button type="button" data-fav="${c}" aria-pressed="${liked}" aria-label="Favourite" title="${liked ? "Remove from favourites" : "Add to favourites"}">${icon("heart", 17)}</button></span>`;
  const pick = focus => {
    const kept = favs(); $(".pf-pick").innerHTML = [d.avatar, ...some].map(c => tile(c, kept.includes(c))).join("");
    $(".pf-favs").innerHTML = kept.map(c => tile(c, true)).join(""); $(".pf-none").hidden = !!kept.length;
    $(".pf-now").innerHTML = avatar(d.avatar, 112); for (const b of root.querySelectorAll("[data-who]")) b.setAttribute("aria-pressed", b.dataset.who === who);
    if (focus) ($(focus) || $("[data-shuffle]")).focus({ preventScroll: true });
  };
  async function like(c, on, box) {
    await ui.my.ready; // another browser's favourites come first
    const had = favs(), full = on && !had.includes(c) && had.length >= MOST;
    if (!full && on !== had.includes(c)) ui.my.set("avatars", { fav: on ? [c, ...had] : had.filter(x => x !== c), at: Date.now() }).catch(() => {});
    pick(box && `${box} [data-fav="${c}"]`); $("#pf-fav-m").textContent = full && box ? `You can keep ${MOST} favourites. Remove one first.` : "";
  }
  root.innerHTML = `<form novalidate><div class="pf-top"><div class="pf-now"></div><div class="pf-f"><label for="pf-name">Username</label><div class="n-row"><input id="pf-name" name="name" value="${esc(d.name || "")}" maxlength="20" autocomplete="off" autocapitalize="off" spellcheck="false" aria-describedby="pf-name-m">${btn("redo", "Random one", 'class="tb" data-random')}</div><span class="pf-m" id="pf-name-m" role="status">${RULE}</span></div></div>
<h3>Avatar</h3><div class="n-row pf-bar"><div class="pf-seg" role="group" aria-label="Which avatars to show">${SHOWN.map(([v, t]) => `<button type="button" data-who="${v}">${t}</button>`).join("")}</div>${btn("redo", "Shuffle", 'class="tb" data-shuffle')}</div><div class="pf-pick" role="group" aria-label="Avatar"></div>
<h4>${icon("heart")}Favourites</h4><p class="pf-none">Press the heart on an avatar to keep it here. One you pick and save is added too.</p><div class="pf-favs" role="group" aria-label="Favourite avatars"></div><span class="pf-m" id="pf-fav-m" role="status"></span>
<h3>About you</h3><p class="pf-only">${icon("lock")}<span>Only you can see these.</span></p>
<div class="pf-two">${text("first", "First name", d.first, 'autocomplete="given-name" required')}${text("last", "Last name", d.last, 'autocomplete="family-name"', "Leave it empty if you don't have one.")}</div>
<fieldset class="pf-f"><legend>Gender</legend>${GENDERS.map(([v, t]) => `<label class="s-box"><input type="radio" name="gender" value="${v}"${v === d.gender ? " checked" : ""}>${t}</label>`).join("")}<span class="pf-m" id="pf-gender-m">Avatars for it are shown first. You can still pick any.</span></fieldset>
<div class="pf-two">${given ? text("email", "Email", given, "readonly", `From your GitHub account${git ? ", " + esc(git) : ""}.`) : text("email", "Email (optional)", d.email, 'type="email" autocomplete="email"', "GitHub didn't share one.")}${text("mobile", "Mobile number (optional)", d.mobile, 'type="tel" autocomplete="tel" inputmode="tel"')}</div>
<div class="n-row">${btn("check", first ? "Save and start" : "Save profile", 'class="tb main big"').replace('type="button"', 'type="submit"')}<span class="pf-m" id="pf-all-m" role="status"></span></div></form>`;
  deal(); pick();
  // The random username they start with was made up without asking whether it's taken.
  if (first && !kept && !pub.keys?.length) isFree(db, d.name).then(is => { if (is === "taken" && $("#pf-name")?.value === d.name) another(); }, () => {});

  let made = first && !pub.keys?.length ? d.name : ""; // the random one that was put in for them
  async function another() {
    const turn = ++look, was = $("#pf-name").value, name = await freeName(db, was).catch(() => randomName());
    if (turn === look && !busy) { $("#pf-name").value = made = name; check(); }
  }
  // Says whether a username is free while it's being typed.
  async function check() {
    const name = $("#pf-name").value.trim(), turn = ++look; d.name = name; $("#pf-name").removeAttribute("aria-invalid");
    if (name === ui.my.data.public.name) return tell("name", RULE);
    if (!NAME.test(name)) return tell("name", name.length < 3 ? RULE : "Use only letters and numbers, 3 to 20 of them.", name.length > 2);
    await new Promise(r => setTimeout(r, 350)); if (turn !== look) return;
    const is = await isFree(db, name).catch(() => null); if (turn !== look || busy) return;
    tell("name", { free: `${name} is free.`, taken: "Someone already has that one. Try another.", later: "It's checked again when everyone can join the ranking." }[is] || RULE, is === "taken");
  }
  async function save() {
    const v = Object.fromEntries(new FormData($("form"))), name = v.name.trim(), bad = [];
    const wrong = (id, t) => { tell(id, t, true); bad.push(id === "gender" ? "[name=gender]" : "#pf-" + id); };
    if (!NAME.test(name)) wrong("name", "Use only letters and numbers, 3 to 20 of them.");
    if (!v.first.trim()) wrong("first", "Write your first name."); else tell("first", "");
    if (!v.gender) wrong("gender", "Pick one. “Prefer not to say” is fine too."); else tell("gender", "");
    if (!given && v.email.trim() && !/^\S+@\S+\.\S+$/.test(v.email.trim())) wrong("email", "This address doesn't look complete.");
    if (v.mobile.trim() && !/^\+?[\d ()-]{7,20}$/.test(v.mobile.trim())) wrong("mobile", "Use only digits, with the country code if you like."); else tell("mobile", "");
    if (bad.length) { tell("all", ""); return $(bad[0]).focus(); }
    // The random one everyone starts with isn't a choice, so it isn't a favourite either.
    busy = true; look++; const chose = d.own && (first || d.avatar !== ui.my.data.public.avatar); tell("all", "Saving…"); const b = $("[type=submit]"); b.disabled = true; let later = false, stop = "";
    try {
      await ui.my.again("public"); // anonymous mode may have changed in another browser
      const at = Date.now(), p = ui.my.data.public, next = { name, avatar: d.avatar, own: d.own, at };
      // The username is what the ranking's key hangs on, so the database has its say first.
      if (name !== p.name || !p.keys?.length) await inTurn(async () => {
        let got = await claim(db, ui.user.uid, { ...ui.my.data.public, ...next });
        // A random username that someone else has by now gives way to another random one.
        for (let i = 0; i < 3 && got.is === "taken" && next.name === made; i++) { next.name = made = await freeName(db); got = await claim(db, ui.user.uid, { ...ui.my.data.public, ...next }); }
        if (got.is === "ok" && next.name !== name) $("#pf-name").value = d.name = next.name;
        if (got.is === "taken") stop = "Someone already has that one. Try another."; else { next.keys = got.keys || []; later = got.is === "later"; }
      });
      if (!stop) await Promise.all([ui.my.set("public", next), ui.my.set("profile", { first: v.first.trim(), last: v.last.trim(), gender: v.gender, email: given ? "" : v.email.trim(), mobile: v.mobile.trim(), done: ui.my.data.profile.done || at, at })]);
    } catch { stop = " "; }
    later ||= ui.my.synced === false; busy = false; b.disabled = false;
    if (stop === " ") return tell("all", "Couldn't save it. Check your connection and try again.", true);
    if (stop) { tell("all", ""); tell("name", stop, true); return $("#pf-name").focus(); }
    tell("name", RULE); tell("all", later ? `Saved in this browser. ${LATER}` : "Saved."); share(); ui.showMe(); saved = typed(); if (chose) await like(d.avatar, true); after?.();
  }
  root.addEventListener("submit", e => { e.preventDefault(); if (!busy) save(); });
  root.addEventListener("input", e => { const { name, value } = e.target; if (name === "name") return void check(); if (name && name !== "gender") d[name] = value; });
  root.addEventListener("change", e => {
    if (e.target.name !== "gender") return;
    d.gender = e.target.value; tell("gender", ""); who = /^(wo)?man$/.test(d.gender) ? d.gender : ""; deal();
    if (!d.own) d.avatar = randomAvatar(who); // one the reader picked stays
    pick();
  });
  root.addEventListener("click", e => {
    const b = e.target.closest("button"); if (!b) return;
    if ("random" in b.dataset) another();
    else if ("shuffle" in b.dataset) { deal(); pick("[data-shuffle]"); }
    else if ("who" in b.dataset) { who = b.dataset.who; deal(); pick(`[data-who="${who}"]`); }
    else if (b.dataset.fav) like(b.dataset.fav, b.getAttribute("aria-pressed") !== "true", b.closest(".pf-favs") ? ".pf-favs" : ".pf-pick");
    else if (b.dataset.av) {
      const was = d.avatar, kept = !!b.closest(".pf-favs"); d.own = true; d.avatar = b.dataset.av; if (d.avatar === was) return;
      some = some.includes(d.avatar) ? some.map(c => c === d.avatar ? was : c) : [was, ...some.slice(0, -1)]; pick(kept ? `.pf-favs [data-av="${d.avatar}"]` : "[data-av]");
    }
  });
  // The database's answer may come while someone is typing; that stays.
  let touched = false; for (const t of ["input", "click"]) root.addEventListener(t, () => { touched = true; });
  return { d, dirty: () => typed() !== saved, untouched: () => !touched && !kept };
}

// Settings: the form, and anonymous mode, which works at once. changed(): something was typed, picked or saved.
export function wireName(root, { kept, changed }) {
  const draw = () => {
    root.innerHTML = '<div></div><div class="pf-anon"></div>'; const form = wireProfile(root.firstElementChild, { kept, after: () => { anon(""); changed(); } }), box = root.lastElementChild;
    const anon = said => {
      const p = ui.my.data.public;
      box.innerHTML = `<label class="u-box"><input type="checkbox" id="u-anon"${p.anon ? " checked" : ""}><span><b>Anonymous mode</b> Others see a mask and dots in place of your avatar and username, everywhere. You still see your own.</span></label><p class="u-seen">Others see you as ${p.anon ? `${avatar("", 28)}<b>••••••••</b>` : `${avatar(p.avatar, 28)}<b>${esc(p.name)}</b>`}</p><p class="pf-m" id="u-msg" role="status">${said}</p>`;
    };
    box.addEventListener("change", async e => {
      const on = e.target.checked; e.target.disabled = true; let said = on ? "You're anonymous now." : "Others can see your username again.";
      try { await ui.my.again("public"); await inTurn(async () => { const got = await claim(db, ui.user.uid, { ...ui.my.data.public, anon: on }); await ui.my.set("public", { anon: on, keys: got.keys || [], at: Date.now() }); if (got.is === "later") said += " It's saved in this browser. " + LATER; }); share(); } catch { said = "Couldn't save it. Check your connection and try again."; }
      anon(said); box.querySelector("#u-anon").focus();
    });
    anon(""); return form;
  };
  const was = JSON.stringify([ui.my.data.public, ui.my.data.profile, ui.my.data.avatars]); let form = draw();
  ui.my.ready.then(() => { if (form.untouched() && was !== JSON.stringify([ui.my.data.public, ui.my.data.profile, ui.my.data.avatars])) form = draw(); });
  for (const t of ["input", "change", "click"]) root.addEventListener(t, changed);
  return { get d() { return form.d; }, dirty: () => form.dirty() };
}

// The page after the first sign-in. Nothing else of the site opens before it's saved. Readers from before this page see it once too.
export function welcome() {
  title("Welcome");
  const main = html => { site.innerHTML = `<main class="tdp-main pf-main"><div class="pf-out"><b>${SITE}</b>${ui.signOut}</div><p id="tdp-msg" class="tdp-msg" role="status" hidden></p>${html}</main>`; wireOut(); };
  if (ui.my.lost) { main(`<h1>Couldn't load your profile</h1><p>Check your connection and reload the page.</p>`); return new Promise(() => {}); }
  main(`<h1>Set up your profile</h1><p class="tdp-lead">Pick how others see you and tell us who you are. You can change all of it later in Settings.</p><p>Others see your username, avatar and Bytes in the ranking and in Squads, and nothing else.</p><div class="pf" id="pf"></div>`);
  return new Promise(done => {
    const { d } = wireProfile(site.querySelector("#pf"), { first: true, kept: keptFor(ui.user.uid)?.view?.profile, after: () => { now.view = null; scrollTo(0, 0); done(); } });
    now.view = () => ({ path: "", profile: d }); // for a reload in between
  });
}
