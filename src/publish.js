// Owner-only page: uploads a path's HTML to Firestore. firestore.rules refuses everyone else.
import { onAuthStateChanged } from "firebase/auth";
import { doc, setDoc, serverTimestamp } from "firebase/firestore";
import { auth, db, configured, signIn, signInError, esc } from "./firebase.js";
import { PATHS } from "./paths.js";

const site = document.querySelector("#site");
const say = (id, t) => { document.querySelector("#" + id).textContent = t; };

if (!configured) site.innerHTML = '<main class="tdp-main"><h1>Publish paths</h1><p>Fill in config.js first.</p></main>';
else onAuthStateChanged(auth, user => {
  if (!user) {
    site.innerHTML = '<main class="tdp-main"><h1>Publish paths</h1><p>Only the site owner can publish.</p><button type="button" id="in" class="tdp-gh">Sign in with GitHub</button><p id="m" class="tdp-msg" role="status"></p></main>';
    document.querySelector("#in").addEventListener("click", () => signIn().catch(e => say("m", signInError(e))));
    return;
  }
  site.innerHTML = `<main class="tdp-main"><h1>Publish paths</h1><p>Signed in as ${esc(user.displayName || user.email)}. Choose each path's file. It replaces what readers see and leaves their progress alone.</p>${PATHS.map(p => `<p><label for="f-${p.id}"><b>${esc(p.name)}</b> (${p.id}.html)</label><br><input type="file" accept=".html" id="f-${p.id}"> <span id="m-${p.id}" role="status"></span></p>`).join("")}<p><a href="./">Go to the site</a></p></main>`;
  for (const p of PATHS) document.querySelector("#f-" + p.id).addEventListener("change", async e => {
    const f = e.target.files[0]; if (!f) return;
    const m = "m-" + p.id;
    if (f.name !== p.id + ".html") return say(m, `Choose the file named ${p.id}.html.`);
    if (f.size > 1000000) return say(m, "This file is over the 1 MB limit for one path.");
    say(m, "Publishing…");
    try { await setDoc(doc(db, "content", p.id), { html: await f.text(), updatedAt: serverTimestamp() }); say(m, "Published."); }
    catch (err) { say(m, err.code === "permission-denied" ? "This GitHub account isn't the site owner, or the rules aren't published yet." : "Didn't publish: " + err.code); }
  });
});
