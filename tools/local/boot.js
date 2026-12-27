// Local's stand-in for boot.js: starts the site from the files on this computer and adds a pill at the bottom right.
// The app takes itself for Live, so everything but the pill is what readers would get. The pill opens a panel with Push to Dev.
(() => {
  const root = new URL(".", document.currentScript.src).href, dev = "https://eavom.github.io/the-data-path/dev/";
  const add = (tag, props) => new Promise((ok, no) => { const e = Object.assign(document.createElement(tag), props); e.onload = ok; e.onerror = no; document.head.append(e); });
  const state = async () => (await fetch(root + "local/state", { cache: "no-store" })).json();
  const el = (tag, props, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };
  let id = "", touched = false, busy = false, drawn = "";
  for (const e of ["keydown", "input"]) addEventListener(e, x => { if (!x.target.closest?.(".tdp-local")) touched = true; }, { capture: true, passive: true });

  const text = el("p", { role: "status" }), acts = el("div"), list = el("ul", { hidden: true }), panel = el("div", { className: "panel", id: "tdp-local-panel", hidden: true }, text, list, acts);
  const tag = el("button", { type: "button", className: "tag" }), box = el("section", { className: "tdp-local" }, panel, tag);
  box.setAttribute("aria-label", "Local version"); tag.setAttribute("aria-controls", panel.id); tag.setAttribute("aria-expanded", "false");
  const open = on => { panel.hidden = !on; tag.setAttribute("aria-expanded", on); };
  tag.addEventListener("click", () => open(panel.hidden));
  // While something is being sent, a stray click doesn't hide it.
  addEventListener("pointerdown", e => { if (!busy && !box.contains(e.target)) open(false); });
  addEventListener("keydown", e => { if (e.key === "Escape" && !panel.hidden) { open(false); tag.focus(); } });
  // label: what the closed pill says after "Local". kind: "", "new" (something to send or load) or "bad". t: a sentence, or [number, words] for the card with the big number.
  const show = (label, kind, t, buttons = [], files = []) => {
    const now = JSON.stringify([label, kind, t, buttons.map(b => b[0]), files]); if (now === drawn) return; drawn = now;
    tag.replaceChildren(el("b", { textContent: "Local" }), label); box.dataset.kind = kind;
    const card = Array.isArray(t); panel.classList.toggle("card", card);
    text.replaceChildren(...(card ? [el("b", { textContent: t[0] }), " ", el("span", { textContent: t[1] })] : [t])); list.hidden = !files.length; list.replaceChildren(...files.map(f => el("li", { textContent: f })));
    acts.replaceChildren(...buttons.map(([label, fn, main]) => { const b = el("button", { type: "button", textContent: label, className: main ? "main" : "" }); b.addEventListener("click", fn); return b; }));
  };

  async function push(branch) {
    busy = true; open(true); show("sending…", "", "Starting…");
    const watch = setInterval(async () => { const s = await state().catch(() => null); if (s?.pushing) show("sending…", "", s.pushing); }, 700);
    let r, sent;
    try { r = await fetch(root + "local/push", { method: "POST", headers: { "x-tdp-local": "1" } }); sent = await r.json(); }
    catch { sent = { message: "Local stopped answering. Look at its window." }; }
    clearInterval(watch);
    if (!r?.ok) return show("not sent", "bad", "Not on Dev. " + sent.message + " Your changes are still here.", [["Try again", () => push(branch), true], ["Close", done]], sent.detail ? [sent.detail] : []);
    const visit = ["Open Dev", () => window.open(dev + "?branch=" + encodeURIComponent(branch), "_blank", "noopener"), true];
    show("sent", "", "It's on GitHub. Dev shows it in a minute or two.", [["Close", done]]);
    // Dev is ready once the public list names this version.
    for (let i = 0; i < 60 && busy; i++) {
      const list = await fetch(new URL("../dev.json", dev) + "?t=" + Date.now()).then(x => x.json()).catch(() => null);
      if (list?.branches?.[branch]?.id === sent.id) { if (busy) show("on Dev", "", "Dev shows your changes. Live didn't change.", [visit, ["Close", done]]); return; }
      await new Promise(ok => setTimeout(ok, 6000));
    }
  }
  const done = () => { busy = false; open(false); tag.focus(); look(); };
  function ask(s) {
    busy = true;
    show(s.branch, "new", `Send ${s.files.length === 1 ? "this file" : `these ${s.files.length} files`} to GitHub and show them on Dev${s.branch === "main" ? "" : `, under ${s.branch}`}? ` + (s.direct.length ? `Careful: Live uses ${s.direct.join(" and ")} directly, so readers get that change too.` : "Live doesn't change."), [["Yes, push to Dev", () => push(s.branch), true], ["Cancel", () => { busy = false; look(); }]], s.files);
    acts.querySelector("button").focus();
  }
  async function look() {
    if (busy) return;
    let s; try { s = await state(); } catch { return show("stopped", "bad", "Local has stopped. Start it again on this computer, then reload this page."); }
    if (busy) return;
    if (s.pushing) return show("sending…", "", s.pushing);
    if (s.error || s.message) return show("doesn't work yet", "bad", "This doesn't work yet, so you see the version before it.", [], [s.error || s.message]);
    if (s.id !== id) { if (!touched) return location.reload(); return show("new version", "new", "There's a newer version of this page.", [["Load it", () => location.reload(), true]]); }
    if (!s.files.length) return show(s.branch, "", "No changes since the last push" + (s.branch === "main" ? "." : ` of ${s.branch}.`));
    const n = s.files.length;
    show(`${s.branch} · ${n}`, "new", [n, `${n === 1 ? "change" : "changes"} in Local` + (s.branch === "main" ? "" : `, on ${s.branch}`)], [["Push →", () => ask(s), true]]);
    acts.firstChild.setAttribute("aria-label", "Push to Dev");
  }

  (async () => {
    document.body.append(box); add("link", { rel: "stylesheet", href: root + "local/bar.css" });
    show("starting…", "", "Starting…");
    new MutationObserver(() => { if (!document.title.startsWith("Local · ")) document.title = "Local · " + document.title; }).observe(document.querySelector("title"), { childList: true });
    document.title = document.title;
    ({ id } = await state());
    const base = root + "releases/" + id + "/", never = Number.MAX_SAFE_INTEGER; // Go Live doesn't reload Local
    window.TDP_BOOT = { env: "live", root, base, id, at: never, current: async () => null, remember() {} };
    await add("link", { rel: "stylesheet", href: base + "site.css" });
    await add("script", { src: base + "app.js" });
    look(); setInterval(() => { if (!document.hidden) look(); }, 2000);
    document.addEventListener("visibilitychange", () => { if (!document.hidden) look(); });
  })().catch(() => { show("couldn't start", "bad", "Local couldn't start this page. Look at its window, then reload."); setInterval(async () => { if ((await state().catch(() => null))?.id) location.reload(); }, 3000); });
})();
