// Dev and Live: which one this is, the owner's switch between them, and Go Live.
import { doc, runTransaction, serverTimestamp } from "firebase/firestore";
import { cfgFast, db, repoToken } from "./firebase.js";
import { envPill } from "./pill.js";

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

if (onDev) {
  new MutationObserver(() => { if (!document.title.startsWith("Dev · ")) document.title = "Dev · " + document.title; }).observe(document.querySelector("title"), { childList: true });
}

// Asks GitHub to merge a branch into main: .github/workflows/merge-branch.yml does it when this ref appears, and publishes main to Dev.
const REPO = "https://api.github.com/repos/eavom/the-data-path";
async function merge(user, tell) {
  const token = await repoToken(user); // GitHub's own window, asked for on the click
  const api = async (path, body) => {
    const r = await fetch(REPO + path, { method: body ? "POST" : "GET", cache: "no-store", headers: { Authorization: "Bearer " + token, Accept: "application/vnd.github+json" }, body: body && JSON.stringify(body) });
    if (!r.ok) throw Object.assign(new Error("GitHub " + r.status), { status: r.status });
    return r.json();
  };
  tell(`Putting "${branch}" into main. This takes a minute or two.`);
  const was = (await BOOT.main())?.at || 0, ref = "merge-into-main/" + branch, { object } = await api("/git/ref/heads/" + branch);
  await api("/git/refs", { ref: "refs/heads/" + ref, sha: object.sha }).catch(e => { if (e.status !== 422) throw e; /* already being merged */ });
  for (let i = 0; i < 50; i++) {
    await wait(cfgFast ? 200 : 8000);
    if (((await BOOT.main().catch(() => null))?.at || 0) > was) return;
    const run = (await api(`/actions/runs?per_page=1&head_sha=${object.sha}&branch=${encodeURIComponent(ref)}`).catch(() => null))?.workflow_runs?.[0];
    if (run?.conclusion && run.conclusion !== "success") throw new Error("not merged");
  }
  throw new Error("slow");
}

// leave(url): moves to another page once work is saved or kept.
export function wireEnv(user, leave) {
  let side;
  if (onDev) { const t = document.createElement("template"); t.innerHTML = devSwitch(user); side = t.content.firstElementChild; }
  (side || document.querySelector("#tdp-env"))?.addEventListener("click", e => { const b = e.currentTarget; b.disabled = true; leave(BOOT.root + (onDev ? "" : "dev/") + location.search + location.hash).then(ok => { if (!ok) b.disabled = false; }); });
  if (!onDev) return;
  const pill = envPill("Dev", side), { pick } = pill;
  const goTo = async (to, stay) => { BOOT.choose(to); if (await leave(location.href)) return; BOOT.choose(branch); stay(); };
  pill.branches(BOOT.branches || [branch], branch);
  pick.addEventListener("change", () => { pick.disabled = true; goTo(pick.value, () => { pick.value = branch; pick.disabled = false; }); });

  const show = (kind, t, ...buttons) => pill.show(branch, kind, t, buttons);
  const ask = (t, yes, fn) => { pill.busy = true; show("new", t, [yes, fn, true], ["Cancel", () => start().then(pill.focus)]); pill.focus(); };

  // main goes to Live. Any other branch can only go to main.
  const askLive = () => ask("This puts Dev's main on Live for everyone.", "Yes, go live", goLive);
  const askMain = () => ask(`This puts "${branch}" into Dev's main. Live doesn't change. The first time, GitHub asks you to let this site write to your public repositories.`, "Yes, push to main", goMain);
  async function start() {
    const same = branch === "main" ? (await BOOT.current("live"))?.id === BOOT.id : (await BOOT.main())?.id === BOOT.id;
    pill.busy = false;
    if (same) show("", branch === "main" ? "Live shows this version too." : "main has this version too.");
    else if (branch === "main") show("new", ["main", "not on Live yet"], ["Go Live →", askLive, true]);
    else show("new", [branch, "goes to main first"], ["Push to main →", askMain, true]);
  }
  async function goLive() {
    if (branch !== "main") return;
    pill.busy = true; show("", "Upgrading Live…");
    try {
      if (!(await haveRelease(BOOT.id))) throw new Error("files");
      // A transaction, because a plain write made offline would go through later, unannounced.
      await runTransaction(db, async t => { const ref = doc(db, "site", "live"); await t.get(ref); t.set(ref, { id: BOOT.id, at: serverTimestamp() }); });
    } catch (e) {
      return show("bad", e.code === "permission-denied" ? "Live didn't change. Reload the page and try again. If it happens again, ask Claude to look at it." : "Live didn't change. Check your connection and try again.", ["Try again", goLive, true], ["Cancel", start]);
    }
    pill.busy = false; show("", "Live now shows this version.", ["Open Live", () => leave(BOOT.root), true]);
  }
  async function goMain() {
    pill.busy = true; show("", "Waiting for GitHub's window…");
    try { await merge(user, t => show("", t)); }
    catch (e) {
      const why = String(e.code).startsWith("auth/") ? "GitHub's window was closed or blocked." : e.status === 401 || e.status === 403 || e.status === 404 ? "GitHub didn't allow it. Sign in with the account that owns the repository, and accept the permission." : e.message === "not merged" ? "GitHub couldn't merge it. Ask Claude to look at it." : e.message === "slow" ? "GitHub is taking longer than usual. Look at main again in a few minutes." : "Check your connection.";
      return show("bad", (e.message === "slow" ? "" : "Main didn't change. ") + why, ["Try again", goMain, true], ["Cancel", start]);
    }
    pill.busy = false; show("", `Dev's main now has "${branch}". Live is still the same.`, ["View main", () => goTo("main", () => {}), true]);
  }
  show("", "Dev is where changes are tried before they go Live."); start().catch(() => {});
}
