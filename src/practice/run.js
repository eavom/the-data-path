// Runs a reader's code sealed off from the site. It happens in the reader's own browser, never on a server:
// a frame with an origin of its own (so no sign-in, no saved data, no page), a policy that forbids every connection and eval, and in it a worker that is stopped when it takes too long.
// SQL gets a new database in memory for each test. Python gets no browser, no files of the reader and only modules for working with data.
import { box } from "./box.js";

// The engines come from a public copy of npm. A file that isn't byte for byte the one we tested is refused.
const CDN = "https://cdn.jsdelivr.net/npm/", FILES = {
  sql: [["sql.js@1.17.0/dist/sql-wasm.js", "sha384-o9sSRwR4Uvda2Zu4YdRBgsSybZmTPOsq8vagmU5DPs+UOjuqhOnaUwUfH0sTimHM"], ["sql.js@1.17.0/dist/sql-wasm.wasm", "sha384-b2P1OTthx4V8B5/OadI7Wk+QdOLiRywJNk5VedSNeaBpiJXpD9iYRLyagv3EKH8i"]],
  python: [["pyodide@314.0.8/pyodide.js", "sha384-0Tw0jFeRF+UzB1HbzjzDi5ZNMyMclQPHmYkEquv9V+lAj/rZBHxu1c35Uq28kDPo"], ["pyodide@314.0.8/pyodide.asm.mjs", "sha384-zZV4ZBUhsbFzcmaHqwfipWI/BS8YH7Duesu1Rrtyx1HRqFAyz+Mt/HRiMtNyWdwU"], ["pyodide@314.0.8/pyodide.asm.wasm", "sha384-L3e25SSwmf8Q0I8qcgGD/PNkK1wyivO8lWFSko3xXQZ8uLNcYkZXJlX8LU3oVH/o"], ["pyodide@314.0.8/python_stdlib.zip", "sha384-ShW1Tjb4ytDLumQGuwRa/PTLxHcN6agBzp2wIRZSJNK8tEt2QMRDnG69N58KhHqM"], ["pyodide@314.0.8/pyodide-lock.json", "sha384-o8SQQvpVlZnOl04+3dFTJipKxul9GbViVusA379wlOrfHSgxbzt0yPiqCTxOiYES"]],
};
export const LIMIT = 10; // seconds
const POLICY = "default-src 'none'; script-src 'unsafe-inline' 'wasm-unsafe-eval' blob:; worker-src blob:";
const PAGE = `<!DOCTYPE html><meta http-equiv="Content-Security-Policy" content="${POLICY}"><script>let w;onmessage=e=>{if(e.source!==parent)return;if(e.data.code){w=new Worker(URL.createObjectURL(new Blob([e.data.code],{type:"text/javascript"})));w.onmessage=m=>parent.postMessage(m.data,"*");w.onerror=()=>parent.postMessage({dead:true},"*")}else w.postMessage(e.data)}<\/script>`;

const open = {}; // the engine that's ready, or being made ready, for each language
async function start(lang) {
  const files = Object.fromEntries(await Promise.all(FILES[lang].map(async ([f, integrity]) => { const r = await fetch(CDN + f, { integrity, credentials: "omit", referrerPolicy: "no-referrer" }); if (!r.ok) throw new Error(); return [f.split("/").pop(), await r.arrayBuffer()]; })).catch(() => { throw new Error(`Couldn't load ${lang === "sql" ? "SQL" : "Python"}. Check your connection and try again.`); }));
  const frame = document.createElement("iframe"); frame.sandbox = "allow-scripts"; frame.hidden = true; frame.title = "Runs your code"; frame.srcdoc = PAGE;
  await new Promise(ok => { frame.onload = ok; document.body.append(frame); });
  let n = 0; const waiting = new Map(), stop = why => { frame.remove(); removeEventListener("message", hear); delete open[lang]; for (const w of waiting.values()) w.no(new Error(why)); waiting.clear(); };
  const hear = e => { if (e.source !== frame.contentWindow) return; if (e.data?.dead) return stop("The code stopped unexpectedly. Run it again."); const w = waiting.get(e.data?.id); if (!w) return; waiting.delete(e.data.id); if (typeof e.data.error === "string") w.no(new Error(e.data.error)); else w.ok(e.data.done); };
  addEventListener("message", hear);
  const ask = (message, seconds, late) => new Promise((ok, no) => { const id = ++n, t = setTimeout(() => stop(late), seconds * 1000); waiting.set(id, { ok: v => { clearTimeout(t); ok(v); }, no: e => { clearTimeout(t); no(e); } }); frame.contentWindow.postMessage({ id, ...message }, "*"); });
  frame.contentWindow.postMessage({ code: `(${box})()` }, "*");
  await ask({ start: lang, files }, 90, "This is taking too long to start. Try again.").catch(e => { stop(""); throw e; });
  return job => ask({ job }, LIMIT, `Stopped after ${LIMIT} seconds. Is there a loop that never ends?`);
}
export const ready = lang => open[lang] ??= start(lang).catch(e => { delete open[lang]; throw e; });
export const execute = async (lang, job) => (await ready(lang))(job);
