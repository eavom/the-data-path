// Dev and Live: which one this is, the owner's switch between them, and Go Live.
import { doc, runTransaction, serverTimestamp } from "firebase/firestore";
import { db } from "./firebase.js";

const OWNER = "23267418"; // numeric GitHub user id, as in firestore.rules, which is what actually protects Go Live
export const BOOT = window.TDP_BOOT, onDev = BOOT.env === "dev";
export const isOwner = user => user.providerData.some(p => p.providerId === "github.com" && p.uid === OWNER);
export const FILES = ["app.js", "site.css", "paths/beginner.enc", "paths/roadmap.enc"];
export const wait = ms => new Promise(r => setTimeout(r, ms));

export async function haveRelease(id) {
  const got = await Promise.all(FILES.map(f => fetch(`${BOOT.root}releases/${id}/${f}`, { signal: AbortSignal.timeout(30000) }).then(async r => { await r.arrayBuffer(); return r.ok; })));
  return got.every(Boolean);
}

export const devSwitch = user => isOwner(user) ? `<button type="button" role="switch" id="tdp-env" aria-checked="${onDev}"><i aria-hidden="true"></i>Dev</button>` : "";
export const devStrip = () => onDev ? `<div id="tdp-dev"><p role="status"><b>You're on Dev.</b> <span>Your progress and notes are the same as on Live.</span></p><div></div></div>` : "";

// The frame stays in view on every Dev page, however far it's scrolled.
if (onDev) {
  const f = document.createElement("div"); f.id = "tdp-frame"; f.innerHTML = "<b>DEV</b>"; document.body.append(f);
  new MutationObserver(() => { if (!document.title.startsWith("Dev · ")) document.title = "Dev · " + document.title; }).observe(document.querySelector("title"), { childList: true });
}

// leave(url): moves to another page once work is saved or kept.
export function wireEnv(leave) {
  document.querySelector("#tdp-env")?.addEventListener("click", e => { const b = e.currentTarget; b.disabled = true; leave(BOOT.root + (onDev ? "" : "dev/") + location.search + location.hash).then(ok => { if (!ok) b.disabled = false; }); });
  const strip = document.querySelector("#tdp-dev"); if (!strip) return;
  const text = strip.querySelector("span"), acts = strip.querySelector("div");
  const show = (t, ...buttons) => { text.textContent = t; acts.replaceChildren(...buttons.map(([label, fn, main]) => { const b = document.createElement("button"); b.type = "button"; b.textContent = label; if (main) b.className = "go"; b.addEventListener("click", fn); return b; })); };
  const openLive = ["Open Live", () => leave(BOOT.root)];
  const ask = () => { show("Everyone on Live will get this version now.", ["Yes, go live", go, true], ["Cancel", start]); acts.firstElementChild.focus(); };
  async function start() {
    const live = await BOOT.current("live");
    if (live?.id === BOOT.id) show("Live has this same version."); else show("This version isn't on Live yet.", ["Go Live", ask, true]);
  }
  async function go() {
    show("Upgrading Live…");
    try {
      if (!(await haveRelease(BOOT.id))) throw new Error("files");
      // A transaction, because a plain write made offline would go through later, unannounced.
      await runTransaction(db, async t => { const ref = doc(db, "site", "live"); await t.get(ref); t.set(ref, { id: BOOT.id, at: serverTimestamp() }); });
    } catch (e) {
      return show(e.code === "permission-denied" ? "Live didn't change. Firebase needs the newest rules first: publish firestore.rules once." : "Live didn't change. Check your connection and try again.", ["Try again", go, true]);
    }
    show("Live now has this version.", openLive);
  }
  start().catch(() => {});
}
