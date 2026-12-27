// Before sign-in, and the notice for anyone but the owner on Dev.
import { signIn, signInError, esc } from "../firebase.js";
import { BOOT } from "../env.js";
import { btn, icon } from "../icons.js";
import { now, say, site, SITE, title, ui } from "../shell.js";

export function landingPage(note) {
  title(); site.innerHTML = now.look.landing(ui, note);
  document.querySelector("#tdp-signin").addEventListener("click", async e => {
    const b = e.currentTarget; b.disabled = now.working = true; say("");
    try { await signIn(); } catch (err) { say(signInError(err)); b.disabled = false; }
    now.working = false;
  });
}

// A short notice, then the same page on Live. Nothing of Dev is drawn first.
export function turnAway(user) {
  const live = BOOT.root + location.search + location.hash, go = () => location.replace(live);
  document.title = "Taking you to " + SITE;
  site.innerHTML = `<main class="tdp-away">${icon("lock", 56)}<div role="alert"><h1>You don't have access to this page</h1><p>We're taking you to ${SITE}.${user ? "" : " If this page is yours, sign in there first."}</p></div><div class="tdp-away-bar" aria-hidden="true"><i></i></div>${btn("go", "Go there now", 'class="tb"', esc(live))}</main>`;
  site.querySelector("a").addEventListener("click", e => { e.preventDefault(); go(); });
  setTimeout(go, 4500);
}
