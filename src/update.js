// Moves an open page on when there's a newer release.
// Live: readers see that the site is being upgraded, and can't use it for those few seconds. Dev: the new version is offered.
import { doc, onSnapshot } from "firebase/firestore";
import { BOOT, haveRelease, onDev, wait } from "./env.js";

let touched = false, busy = false, held = 0;
for (const e of ["pointerdown", "keydown", "input"]) addEventListener(e, () => { touched = true; }, { capture: true, passive: true });

// Covers the page and stops all use of it. Returns a function that gives the page back.
function cover() {
  const back = document.activeElement, stopped = [...document.body.children].filter(e => !e.inert), el = document.createElement("div");
  for (const e of stopped) e.inert = true;
  el.id = "tdp-up"; el.tabIndex = -1; el.setAttribute("role", "alertdialog"); el.setAttribute("aria-labelledby", "tdp-up-t"); el.setAttribute("aria-describedby", "tdp-up-d");
  el.innerHTML = '<div><h2 id="tdp-up-t">The Data Path is being upgraded</h2><p id="tdp-up-d">This takes a few seconds. Your progress is saved, and a note you\'re writing will still be here.</p><progress aria-label="Upgrading"></progress></div>';
  document.body.append(el); el.focus();
  return () => { el.remove(); for (const e of stopped) e.inert = false; back?.focus?.({ preventScroll: true }); };
}

// settle(): waits for saves and keeps unfinished work for after the reload. False if either didn't work out.
export function watchVersion({ db, settle }) {
  async function upgrade(to) {
    if (busy || to.id === BOOT.id || !(to.at > BOOT.at) || Date.now() < held) return;
    busy = true;
    let uncover;
    try {
      // The new files come first, so that nobody is stopped for a version that can't be had yet.
      if (!(await haveRelease(to.id))) throw new Error("not there yet");
      uncover = cover();
      const [ok] = await Promise.all([settle(), wait(2500)]);
      if (!ok) throw new Error("not saved yet");
      BOOT.remember(to); location.reload();
      await wait(15000); // still here: the browser didn't reload
      throw new Error("still here");
    } catch { uncover?.(); held = Date.now() + 60000; busy = false; }
  }

  function offer() {
    if (document.querySelector("#tdp-new")) return;
    const box = document.createElement("div"); box.id = "tdp-new"; box.setAttribute("role", "status");
    box.innerHTML = '<span>A new Dev version is ready.</span><button type="button">Load it</button><button type="button">Later</button>';
    const [go, later] = box.querySelectorAll("button");
    go.addEventListener("click", async () => {
      go.disabled = true;
      if (await settle()) location.reload();
      else { go.disabled = false; box.querySelector("span").textContent = "Your last change isn't saved yet. Check your connection and try again."; }
    });
    later.addEventListener("click", () => box.remove());
    document.body.append(box);
  }

  let last = Date.now();
  async function check(quiet) {
    last = Date.now();
    try {
      if (!onDev) return upgrade(await (await fetch(BOOT.root + "live.json", { cache: "no-cache" })).json());
      const to = await BOOT.current("dev");
      if (!to || to.id === BOOT.id || !(to.at > BOOT.at)) return;
      if (quiet && !touched && await settle()) location.reload(); else offer();
    } catch { /* offline: the next check tries again */ }
  }
  document.addEventListener("visibilitychange", () => { if (!document.hidden && Date.now() - last > 10000) check(true); });
  setInterval(() => { if (!document.hidden) check(false); }, 60000);
  if (!onDev && db) onSnapshot(doc(db, "site", "live"), s => { const d = s.data(); if (d?.at && !s.metadata.fromCache) upgrade({ id: d.id, at: d.at.toMillis() }); }, () => { /* the rules for it aren't published */ });
}
