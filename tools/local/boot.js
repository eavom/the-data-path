// Local's stand-in for boot.js: starts the site from the files on this computer and adds a pill at the bottom right.
// The app takes itself for Live, so everything but the pill is what readers would get. The pill is Dev's own (src/pill.js), in green.
(() => {
  const root = new URL(".", document.currentScript.src).href, dev = "https://eavom.github.io/the-data-path/dev/", NEW = "\n"; // no branch can be called that
  const add = (tag, props) => new Promise((ok, no) => { const e = Object.assign(document.createElement(tag), props); e.onload = ok; e.onerror = no; document.head.append(e); });
  const state = async () => (await fetch(root + "local/state", { cache: "no-store" })).json();
  let id = "", gone = 0, touched = false, pill, now = "main";
  for (const e of ["keydown", "input"]) addEventListener(e, x => { if (!x.target.closest?.(".tdp-pin")) touched = true; }, { capture: true, passive: true });

  const show = (...a) => pill.show(...a), look = () => check().catch(() => {});
  const done = () => { pill.busy = false; pill.open(false); pill.tag.focus(); look(); };
  const cancel = () => { pill.busy = false; look().then(pill.focus); };
  // Asks the server on this computer to do something, and tells how it's going.
  async function send(what, label) {
    pill.busy = true; pill.open(true); show(label, "", "Starting…");
    const watch = setInterval(async () => { const s = await state().catch(() => null); if (s?.pushing) show(label, "", s.pushing); }, 700);
    for (let i = 0; i < 20 && !await state().catch(() => null); i++) await new Promise(ok => setTimeout(ok, 500)); // it may just be starting again
    try { const r = await fetch(root + "local/" + what, { method: "POST", headers: { "x-tdp-local": "1" } }); return { ok: r.ok, ...await r.json() }; }
    catch { return { ok: false, message: "Local stopped answering. Look at its window." }; }
    finally { clearInterval(watch); }
  }
  const failed = (start, r, again) => show("not sent", "bad", `${start} ${r.message} Your changes are still here.`, [["Try again", again, true], ["Close", done]], r.detail ? [r.detail] : []);

  // main goes to Dev.
  async function toDev() {
    const sent = await send("push", "sending…");
    if (!sent.ok) return failed("Not on Dev.", sent, toDev);
    show("sent", "", "It's on GitHub. Dev shows it in a minute or two.", [["Close", done]]);
    // Dev is ready once the public list names this version.
    for (let i = 0; i < 60 && pill.busy; i++) {
      const list = await fetch(new URL("../dev.json", dev) + "?t=" + Date.now()).then(x => x.json()).catch(() => null);
      if (list?.id === sent.id) { if (pill.busy) show("on Dev", "", "Dev shows your changes. Live didn't change.", [["Open Dev", () => window.open(dev + "?branch=main", "_blank", "noopener"), true], ["Close", done]]); return; }
      await new Promise(ok => setTimeout(ok, 6000));
    }
  }
  // Any other branch goes to main, on this computer.
  async function toMain() {
    const sent = await send("main", "pushing…");
    if (!sent.ok) return failed("Not in main.", sent, toMain);
    show("in main", "", `Local's main now has "${sent.branch}". Nothing went to GitHub. Open main to push it to Dev.`, [["Open main", () => toBranch("main"), true], ["Stay here", done]]);
  }
  function ask(s) {
    pill.busy = true;
    const these = s.files.length === 1 ? "this file" : `these ${s.files.length} files`, careful = s.direct.length ? `Careful: Live uses ${s.direct.join(" and ")} directly, so readers get that change ${s.branch === "main" ? "too" : "once main is pushed to Dev"}.` : "";
    if (s.branch === "main") show(s.branch, "new", `Send ${these} to GitHub and show them on Dev? ` + (careful || "Live doesn't change."), [["Yes, push to Dev", toDev, true], ["Cancel", cancel]], s.files);
    else show(s.branch, "new", `Put ${these} from "${s.branch}" into Local's main? ` + (careful || "Nothing goes to GitHub."), [["Yes, push to main", toMain, true], ["Cancel", cancel]], s.files);
    pill.focus();
  }
  // Work that isn't pushed stays on the branch it was made on.
  async function toBranch(name) {
    const r = await send("branch?name=" + encodeURIComponent(name), "opening…");
    if (r.ok && !r.note) return location.reload();
    show(r.ok ? name : now, "bad", r.note || r.message, [["Close", r.ok ? () => location.reload() : done, true]], r.detail ? [r.detail] : []);
  }
  function askName(why = "") {
    pill.busy = true; show(now, "new", `${why && why + " "}Name the new branch. It starts from what you see now, and changes you haven't pushed move to it.`, [["Make it", make, true], ["Cancel", cancel]]);
    const name = Object.assign(document.createElement("input"), { type: "text", maxLength: 60, spellcheck: false, autocapitalize: "off" }); name.setAttribute("aria-label", "Name of the new branch");
    async function submit() { const v = name.value.trim().replace(/\s+/g, "-"); if (!v) return name.focus(); const r = await send("new?name=" + encodeURIComponent(v), "making…"); if (r.ok) location.reload(); else askName(r.message); }
    function make() { submit(); }
    name.addEventListener("keydown", e => { if (e.key === "Enter") submit(); });
    pill.text.append(name); name.focus();
  }

  async function check() {
    if (pill.busy) return;
    let s; try { s = await state(); gone = 0; } catch { if (++gone < 4) return; return show("stopped", "bad", "Local has stopped. Start it again on this computer, then reload this page."); }
    if (pill.busy) return;
    if (s.pushing) return show("working…", "", s.pushing);
    if (s.branches) { now = s.branch; pill.branches(s.branches, now, Object.assign(document.createElement("option"), { value: NEW, textContent: "New branch…" })); }
    if (s.error || s.message) return show("doesn't work yet", "bad", "This doesn't work yet, so you see the version before it.", [], [s.error || s.message]);
    if (s.id !== id) { if (!touched) return location.reload(); return show("new version", "new", "There's a newer version of this page.", [["Load it", () => location.reload(), true]]); }
    const n = s.files.length, main = s.branch === "main";
    if (!n) return show(s.branch, "", main ? "No changes since the last push." : "No changes. Local's main has all of this branch.");
    show(`${s.branch} · ${n}`, "new", [n, `${n === 1 ? "change" : "changes"} ${main ? "in Local" : `on ${s.branch}`}`], [[main ? "Push to Dev →" : "Push to main →", () => ask(s), true]]);
  }

  (async () => {
    add("link", { rel: "stylesheet", href: root + "local/bar.css" });
    const made = await import(root + "local/pill.js").catch(() => null);
    if (!made) { document.querySelector("#site").innerHTML = '<p style="margin:12vh auto;padding:0 24px;max-width:34em;font:20px/1.5 system-ui,sans-serif">Local itself was updated. Close its window, start it again, then reload this page.</p>'; return; }
    pill = made.envPill("Local");
    pill.pick.addEventListener("change", () => { const to = pill.pick.value; pill.pick.value = now; if (to === NEW) askName(); else toBranch(to); });
    show("starting…", "", "Starting…");
    new MutationObserver(() => { if (!document.title.startsWith("Local · ")) document.title = "Local · " + document.title; }).observe(document.querySelector("title"), { childList: true });
    document.title = document.title;
    const first = await state();
    // A window from before Local could renew itself doesn't know the newest files.
    if (first.v !== 2) { show("start it once more", "bad", "Local can now update itself, but it has to be started one last time: close its window and open start-local.cmd again."); document.querySelector("#site").innerHTML = '<p style="margin:12vh auto;padding:0 24px;max-width:34em;font:20px/1.5 system-ui,sans-serif">There\'s a new version of Local. Close its window and open <b>start-local.cmd</b> again. This is the last time: from now on it updates itself.</p>'; setInterval(async () => { if ((await state().catch(() => null))?.v === 2) location.reload(); }, 2000); return; }
    ({ id } = first);
    const base = root + "releases/" + id + "/", never = Number.MAX_SAFE_INTEGER; // Go Live doesn't reload Local
    window.TDP_BOOT = { env: "live", local: true, root, base, id, at: never, current: async () => null, remember() {} };
    await add("link", { rel: "stylesheet", href: base + "site.css" });
    await add("script", { src: base + "app.js" });
    look(); setInterval(() => { if (!document.hidden) look(); }, 2000);
    document.addEventListener("visibilitychange", () => { if (!document.hidden) look(); });
  })().catch(() => { show("couldn't start", "bad", "Local couldn't start this page. Look at its window, then reload."); setInterval(async () => { if ((await state().catch(() => null))?.id) location.reload(); }, 3000); });
})();
