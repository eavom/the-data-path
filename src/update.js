// GitHub Pages lets a browser keep index.html for ten minutes, and that old page asks for the old scripts.
// So each page compares itself with version.json, which is always asked for afresh, and moves on when a newer one is out.
const mine = new URL(document.currentScript.src).searchParams.get("v");
let first, touched = false, ready = false;
for (const e of ["pointerdown", "keydown", "input"]) addEventListener(e, () => { touched = true; }, { capture: true, passive: true });

const latest = async () => { const r = await fetch("version.json", { cache: "no-cache" }); if (!r.ok) throw new Error("version " + r.status); return r.json(); };

// Refreshes the browser's copy of this address. False while the new page can't be had yet.
async function fetchPage(site) {
  const r = await fetch(location.pathname + location.search, { cache: "reload" });
  return r.ok && (await r.text()).includes("app.js?v=" + site);
}

// path: the id of the open path, if any. unsaved(): work that a reload would lose. saving(): saves on their way.
export function watchVersion({ path, unsaved, saving }) {
  function offer() {
    if (document.querySelector("#tdp-new")) return;
    const box = document.createElement("div"); box.id = "tdp-new"; box.setAttribute("role", "status");
    box.innerHTML = '<span>A new version is ready.</span><button type="button">Load it</button><button type="button">Later</button>';
    const [go, later] = box.querySelectorAll("button"), text = box.querySelector("span");
    go.addEventListener("click", async () => {
      go.disabled = true;
      for (let i = 0; i < 25 && saving(); i++) await new Promise(r => setTimeout(r, 200));
      go.disabled = false;
      if (unsaved()) { text.textContent = "Save or cancel the note you're writing first, then load the new version."; return; }
      location.reload();
    });
    later.addEventListener("click", () => box.remove());
    document.body.append(box);
  }

  // quiet: a moment when the page may reload by itself, if the reader hasn't started on anything.
  async function check(quiet) {
    try {
      if (!ready) {
        const now = await latest(); first ??= now;
        const site = now.site !== mine;
        if (!site && (!path || now[path] === first[path])) return;
        if (site && !(await fetchPage(now.site))) return;
        ready = JSON.stringify(now);
      }
      // Once per version, so that a browser that keeps its old page can't end up reloading for ever.
      if (quiet && !touched && !unsaved() && sessionStorage.getItem("tdp-loaded") !== ready) {
        sessionStorage.setItem("tdp-loaded", ready); location.reload();
      } else offer();
    } catch { /* offline, or storage is blocked: the next check tries again */ }
  }
  check(true);
  let last = Date.now();
  document.addEventListener("visibilitychange", () => { if (!document.hidden && Date.now() - last > 60000) { last = Date.now(); check(true); } });
  setInterval(() => { if (!document.hidden && !ready) { last = Date.now(); check(false); } }, 10 * 60000);
}
