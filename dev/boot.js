// Starts Dev: one release, that of the chosen branch. It's separate from ../boot.js so that work on Dev can't touch Live.
// dev.json holds each branch's newest release: { id, at, branches: { main: { id, at }, … }, recent }; its own id and at are main's.
(() => {
  const root = new URL("..", document.currentScript.src).href, cfg = window.TDP_CONFIG, KEY = "tdp-dev-branch", MAIN = "main";
  const good = p => p && /^[0-9a-f]{10}$/.test(p.id) && Number.isFinite(p.at) ? { id: p.id, at: p.at } : null;
  const get = async (url, cache) => { const r = await fetch(url, { cache, signal: AbortSignal.timeout(6000) }); if (!r.ok) throw new Error(url + " " + r.status); return r.json(); };
  const button = async () => {
    const host = cfg.emulators ? "http://127.0.0.1:" + cfg.emulators.firestorePort : "https://firestore.googleapis.com";
    const f = (await get(`${host}/v1/projects/${cfg.projectId}/databases/(default)/documents/site/live?key=${cfg.apiKey}`, "no-store")).fields;
    return good({ id: f.id.stringValue, at: Date.parse(f.at.timestampValue) });
  };
  const stored = name => { try { if (name === undefined) return localStorage.getItem(KEY); localStorage.setItem(KEY, name); } catch { /* storage may be blocked */ } };

  // A link can name a branch: /dev/?branch=name
  const params = new URLSearchParams(location.search), asked = params.get("branch");
  if (asked !== null) { stored(asked); params.delete("branch"); history.replaceState(null, "", location.pathname + (params.size ? "?" + params : "") + location.hash); }
  let want = asked ?? stored() ?? MAIN;

  const branches = async () => {
    const d = await get(root + "dev.json", "no-cache"), all = new Map([[MAIN, good(d)]]);
    for (const [name, p] of Object.entries(d.branches || {})) if (good(p)) all.set(name, good(p));
    return all;
  };
  async function current(of) {
    if (of === "dev") return (await branches()).get(want) || null;
    const found = await Promise.allSettled([get(root + "live.json", "no-cache").then(good), button()]);
    return found.map(f => f.value).filter(Boolean).sort((a, b) => b.at - a.at)[0] || null;
  }
  const failed = () => {
    document.documentElement.style.visibility = "";
    document.querySelector("#site").innerHTML = '<p class="tdp-wait" role="alert">Dev couldn\'t load. Check your connection. <button type="button">Try again</button></p>';
    document.querySelector("#site button").addEventListener("click", () => location.reload());
  };
  const add = (tag, props) => new Promise((ok, no) => { const e = Object.assign(document.createElement(tag), props); e.onload = ok; e.onerror = no; document.head.append(e); });
  (async () => {
    const all = await branches();
    if (!all.has(want)) stored(want = MAIN); // the branch is gone
    const now = all.get(want), base = root + "releases/" + now.id + "/";
    window.TDP_BOOT = { env: "dev", root, base, id: now.id, at: now.at, branch: want, branches: [...all.keys()], choose: stored, current, main: async () => (await branches()).get(MAIN), remember() {} };
    document.documentElement.style.visibility = "hidden"; // until the styles are here
    const styles = add("link", { rel: "stylesheet", href: base + "site.css" }).catch(() => {}).then(() => { document.documentElement.style.visibility = ""; });
    await Promise.all([styles, add("script", { src: base + "app.js" })]);
  })().catch(failed);
})();
