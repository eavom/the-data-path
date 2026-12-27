// Local's stand-in for boot.js: starts the site from the files on this computer and draws the bar on top.
// The app takes itself for Live, so what's below the bar is what readers would get.
(() => {
  const root = new URL(".", document.currentScript.src).href, dev = "https://eavom.github.io/the-data-path/dev/";
  const add = (tag, props) => new Promise((ok, no) => { const e = Object.assign(document.createElement(tag), props); e.onload = ok; e.onerror = no; document.head.append(e); });
  const state = async () => (await fetch(root + "local/state", { cache: "no-store" })).json();
  const el = (tag, props, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };
  let id = "", touched = false, busy = false, drawn = "";
  for (const e of ["keydown", "input"]) addEventListener(e, x => { if (!x.target.closest?.(".tdp-local")) touched = true; }, { capture: true, passive: true });

  const text = el("p", { role: "status" }), acts = el("div"), list = el("ul", { hidden: true });
  const bar = el("section", { className: "tdp-local" }, el("b", { textContent: "LOCAL" }), text, acts, list);
  bar.setAttribute("aria-label", "Local version");
  const show = (t, buttons = [], files = []) => {
    const now = JSON.stringify([t, buttons.map(b => b[0]), files]); if (now === drawn) return; drawn = now;
    text.textContent = t; list.hidden = !files.length; list.replaceChildren(...files.map(f => el("li", { textContent: f })));
    acts.replaceChildren(...buttons.map(([label, fn, main]) => { const b = el("button", { type: "button", textContent: label, className: main ? "main" : "" }); b.addEventListener("click", fn); return b; }));
  };

  async function push(branch) {
    busy = true; show("Starting…");
    const watch = setInterval(async () => { const s = await state().catch(() => null); if (s?.pushing) show(s.pushing); }, 700);
    let r, sent;
    try { r = await fetch(root + "local/push", { method: "POST", headers: { "x-tdp-local": "1" } }); sent = await r.json(); }
    catch { sent = { message: "Local stopped answering. Look at its window." }; }
    clearInterval(watch);
    if (!r?.ok) return show("Not on Dev. " + sent.message + " Your changes are still here.", [["Try again", () => push(branch), true], ["Close", done]], sent.detail ? [sent.detail] : []);
    const open = ["Open Dev", () => window.open(dev + "?branch=" + encodeURIComponent(branch), "_blank", "noopener"), true];
    show("It's on GitHub. Dev shows it in a minute or two.", [["Close", done]]);
    // Dev is ready once the public list names this version.
    for (let i = 0; i < 60 && busy; i++) {
      const list = await fetch(new URL("../dev.json", dev) + "?t=" + Date.now()).then(x => x.json()).catch(() => null);
      if (list?.branches?.[branch]?.id === sent.id) { if (busy) show("Dev shows your changes. Live didn't change.", [open, ["Close", done]]); return; }
      await new Promise(ok => setTimeout(ok, 6000));
    }
  }
  const done = () => { busy = false; look(); };
  function ask(s) {
    busy = true;
    show(`Send ${s.files.length === 1 ? "this file" : `these ${s.files.length} files`} to GitHub and show them on Dev${s.branch === "main" ? "" : `, under ${s.branch}`}? ` + (s.direct.length ? `Careful: Live uses ${s.direct.join(" and ")} directly, so readers get that change too.` : "Live doesn't change."), [["Yes, push to Dev", () => push(s.branch), true], ["Cancel", done]], s.files);
    acts.querySelector("button").focus();
  }
  async function look() {
    if (busy) return;
    let s; try { s = await state(); } catch { return show("Local has stopped. Start it again on this computer, then reload this page."); }
    if (busy) return;
    if (s.pushing) return show(s.pushing);
    if (s.error || s.message) return show("This doesn't work yet, so you see the version before it.", [], [s.error || s.message]);
    if (s.id !== id) { if (!touched) return location.reload(); return show("There's a newer version of this page.", [["Load it", () => location.reload(), true]]); }
    if (!s.files.length) return show("No changes since the last push" + (s.branch === "main" ? "." : ` of ${s.branch}.`));
    show(`${s.files.length} changed ${s.files.length === 1 ? "file" : "files"}, only on this computer` + (s.branch === "main" ? "" : `, on ${s.branch}`), [["Push to Dev", () => ask(s), true]]);
  }

  (async () => {
    document.documentElement.classList.add("tdp-ondev"); // designs keep room for a bar
    document.body.prepend(bar); add("link", { rel: "stylesheet", href: root + "local/bar.css" });
    new ResizeObserver(() => document.documentElement.style.setProperty("--dev-full", bar.offsetHeight + "px")).observe(bar);
    new MutationObserver(() => { if (!document.title.startsWith("Local · ")) document.title = "Local · " + document.title; }).observe(document.querySelector("title"), { childList: true });
    document.title = document.title;
    ({ id } = await state());
    const base = root + "releases/" + id + "/", never = Number.MAX_SAFE_INTEGER; // Go Live doesn't reload Local
    window.TDP_BOOT = { env: "live", root, base, id, at: never, current: async () => null, remember() {} };
    await add("link", { rel: "stylesheet", href: base + "site.css" });
    await add("script", { src: base + "app.js" });
    look(); setInterval(() => { if (!document.hidden) look(); }, 2000);
    document.addEventListener("visibilitychange", () => { if (!document.hidden) look(); });
  })().catch(() => { show("Local couldn't start this page. Look at its window, then reload."); setInterval(async () => { if ((await state().catch(() => null))?.id) location.reload(); }, 3000); });
})();
