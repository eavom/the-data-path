// Starts the site. Live and Dev are both kept in releases/<id>/ and share this file, sign-in and everything readers save.
// This file and the HTML pages are used by Live directly, without passing through Dev, so keep changes here rare and small.
// Live's release is named by live.json and by the Firestore document site/live (written by the Go Live button); the later one counts.
(() => {
  const me = document.currentScript, root = new URL(".", me.src).href, env = me.dataset.env === "dev" ? "dev" : "live", app = me.dataset.app || "app";
  const cfg = window.TDP_CONFIG, KEY = "tdp-live-release";
  const good = p => p && /^[0-9a-f]{10}$/.test(p.id) && Number.isFinite(p.at) ? { id: p.id, at: p.at } : null;
  const get = async (url, cache) => { const r = await fetch(url, { cache, signal: AbortSignal.timeout(6000) }); if (!r.ok) throw new Error(url + " " + r.status); return r.json(); };
  const file = name => get(root + name + ".json", "no-cache").then(good);
  const button = async () => {
    const host = cfg.emulators ? "http://127.0.0.1:" + cfg.emulators.firestorePort : "https://firestore.googleapis.com";
    const f = (await get(`${host}/v1/projects/${cfg.projectId}/databases/(default)/documents/site/live?key=${cfg.apiKey}`, "no-store")).fields;
    return good({ id: f.id.stringValue, at: Date.parse(f.at.timestampValue) });
  };
  const seen = () => { try { return good(JSON.parse(localStorage.getItem(KEY))); } catch { return null; } };
  const remember = p => { try { if (p.at > (seen()?.at || 0)) localStorage.setItem(KEY, JSON.stringify(p)); } catch { /* storage may be blocked */ } };
  async function current(of) {
    const found = await Promise.allSettled(of === "dev" ? [file("dev")] : [file("live"), button(), seen()]);
    return found.map(f => f.value).filter(Boolean).sort((a, b) => b.at - a.at)[0] || null;
  }
  const failed = () => {
    document.documentElement.style.visibility = "";
    document.querySelector("#site").innerHTML = '<p class="tdp-wait" role="alert">The site couldn\'t load. Check your connection. <button type="button">Try again</button></p>';
    document.querySelector("#site button").addEventListener("click", () => location.reload());
  };
  const add = (tag, props) => new Promise((ok, no) => { const e = Object.assign(document.createElement(tag), props); e.onload = ok; e.onerror = no; document.head.append(e); });
  (async () => {
    const now = await current(env);
    if (!now) return failed();
    if (env === "live") remember(now);
    const base = root + "releases/" + now.id + "/";
    window.TDP_BOOT = { env, root, base, id: now.id, at: now.at, current, remember };
    document.documentElement.style.visibility = "hidden"; // until the styles are here
    const styles = add("link", { rel: "stylesheet", href: base + "site.css" }).catch(() => {}).then(() => { document.documentElement.style.visibility = ""; });
    await Promise.all([styles, add("script", { src: base + app + ".js" })]);
  })().catch(failed);
})();
