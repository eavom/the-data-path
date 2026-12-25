// Dev and Live: which one this is, the owner's switch between them, and Go Live.
import { doc, runTransaction, serverTimestamp } from "firebase/firestore";
import { db, esc } from "./firebase.js";

const OWNER = "23267418"; // numeric GitHub user id, as in firestore.rules, which is what actually protects Go Live
export const BOOT = window.TDP_BOOT, onDev = BOOT.env === "dev", branch = BOOT.branch || "main";
export const isOwner = user => user.providerData.some(p => p.providerId === "github.com" && p.uid === OWNER);
export const FILES = ["app.js", "site.css", "paths/beginner.enc", "paths/roadmap.enc"];
export const wait = ms => new Promise(r => setTimeout(r, ms));

export async function haveRelease(id) {
  const got = await Promise.all(FILES.map(f => fetch(`${BOOT.root}releases/${id}/${f}`, { signal: AbortSignal.timeout(30000) }).then(async r => { await r.arrayBuffer(); return r.ok; })));
  return got.every(Boolean);
}

export const devSwitch = user => isOwner(user) ? `<button type="button" role="switch" id="tdp-env" aria-checked="${onDev}"><i aria-hidden="true"></i>Dev</button>` : "";
export const devMark = () => onDev ? '<b class="tdp-devmark">DEV</b>' : "";
export const branchPicker = () => onDev ? `<label class="tdp-branch"><span>Branch</span><select id="tdp-branch">${(BOOT.branches || [branch]).map(b => `<option${b === branch ? " selected" : ""}>${esc(b)}</option>`).join("")}</select></label>` : "";
export const devRow = () => onDev ? '<span id="tdp-go"></span><div id="tdp-dev" hidden><p role="status"></p><div></div></div>' : "";

// Colours the header. When it scrolls away, its lowest edge stays in view, and a path's row of tabs carries the mark.
if (onDev) {
  document.documentElement.classList.add("tdp-ondev");
  document.documentElement.style.setProperty("--dev-mark", JSON.stringify("DEV" + (branch === "main" ? "" : " · " + branch.slice(0, 24))));
  new MutationObserver(() => { if (!document.title.startsWith("Dev · ")) document.title = "Dev · " + document.title; }).observe(document.querySelector("title"), { childList: true });
}

// leave(url): moves to another page once work is saved or kept.
export function wireEnv(leave) {
  document.querySelector("#tdp-env")?.addEventListener("click", e => { const b = e.currentTarget; b.disabled = true; leave(BOOT.root + (onDev ? "" : "dev/") + location.search + location.hash).then(ok => { if (!ok) b.disabled = false; }); });
  const bar = document.querySelector(".tdp-bar");
  if (onDev && bar) new ResizeObserver(() => document.documentElement.style.setProperty("--dev-h", bar.offsetHeight + "px")).observe(bar);
  document.querySelector("#tdp-branch")?.addEventListener("change", async e => {
    const s = e.currentTarget, to = s.value; s.disabled = true;
    BOOT.choose(to);
    if (!(await leave(location.href))) { BOOT.choose(branch); s.value = branch; s.disabled = false; }
  });
  const row = document.querySelector("#tdp-dev"), spot = document.querySelector("#tdp-go"); if (!row) return;
  const button = ([label, fn, main]) => { const b = document.createElement("button"); b.type = "button"; b.textContent = label; if (main) b.className = "tdp-do"; b.addEventListener("click", fn); return b; };
  const show = (t, ...buttons) => { row.hidden = false; spot.replaceChildren(); row.firstElementChild.textContent = t; row.lastElementChild.replaceChildren(...buttons.map(button)); };
  const openLive = ["Open Live", () => leave(BOOT.root), true];
  const ask = () => { show(`This puts the branch "${branch}" on Live for everyone.${branch === "main" ? "" : " It isn't the main branch."}`, [`Yes, put ${branch} live`, go, true], ["Cancel", () => start().then(() => spot.querySelector("button")?.focus())]); row.querySelector("button").focus(); };
  async function start() {
    const live = await BOOT.current("live");
    row.hidden = true;
    if (live?.id === BOOT.id) spot.textContent = "Same as Live"; else spot.replaceChildren(button(["Go Live", ask, true]));
  }
  async function go() {
    show(`Upgrading Live to "${branch}"…`);
    try {
      if (!(await haveRelease(BOOT.id))) throw new Error("files");
      // A transaction, because a plain write made offline would go through later, unannounced.
      await runTransaction(db, async t => { const ref = doc(db, "site", "live"); await t.get(ref); t.set(ref, { id: BOOT.id, at: serverTimestamp() }); });
    } catch (e) {
      return show(e.code === "permission-denied" ? "Live didn't change. Firebase needs the newest rules first: publish firestore.rules once." : "Live didn't change. Check your connection and try again.", ["Try again", go, true]);
    }
    show(`Live now shows this version of "${branch}".`, openLive);
  }
  start().catch(() => {});
}
