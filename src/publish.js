// Owner-only page, used once: makes the key pair that locks the path files kept in the repository.
// The private half goes straight to Firestore, where only signed-in readers can get it; the public half can only lock.
import { onAuthStateChanged } from "firebase/auth";
import { doc, getDocFromServer, writeBatch } from "firebase/firestore";
import { auth, db, configured, signIn, signInError, esc } from "./firebase.js";

const site = document.querySelector("#site");
const page = html => { site.innerHTML = `<main class="tdp-main"><h1>Publishing setup</h1>${html}<p id="m" class="tdp-msg" role="status"></p></main>`; };
const say = t => { document.querySelector("#m").textContent = t; };
const DONE = "Publishing is set up. New versions of the paths go to Dev when they're pushed to GitHub.";

async function setUp() {
  if ((await getDocFromServer(doc(db, "content", "key"))).exists()) return;
  const pair = await crypto.subtle.generateKey({ name: "RSA-OAEP", modulusLength: 3072, publicExponent: new Uint8Array([1, 0, 1]), hash: "SHA-256" }, true, ["encrypt", "decrypt"]);
  const jwk = async k => ({ jwk: JSON.stringify(await crypto.subtle.exportKey("jwk", k)) });
  const both = writeBatch(db);
  both.set(doc(db, "content", "key"), await jwk(pair.privateKey));
  both.set(doc(db, "public", "key"), await jwk(pair.publicKey));
  await both.commit();
}

if (!configured) page("<p>Fill in config.js first.</p>");
else onAuthStateChanged(auth, user => {
  if (!user) {
    page('<p>Only the site owner needs this page.</p><button type="button" id="in" class="tdp-gh">Sign in with GitHub</button>');
    document.querySelector("#in").addEventListener("click", () => signIn().catch(e => say(signInError(e))));
    return;
  }
  page(`<p>Signed in as ${esc(user.displayName || user.email)}. Press the button once. After that, path updates only need a push to GitHub.</p><button type="button" id="go" class="tdp-gh">Set up publishing</button><p><a href="./">Go to the site</a></p>`);
  document.querySelector("#go").addEventListener("click", async e => {
    const b = e.currentTarget; b.disabled = true; say("Setting up…");
    try { await setUp(); say(DONE); }
    catch (err) { b.disabled = false; say(err.code === "permission-denied" ? "Firebase refused this. Publish the newest rules in Firestore first, and sign in with the owner's GitHub account." : "Didn't work" + (err.code ? " (" + err.code + ")" : "") + ". Check your connection and try again."); }
  });
});
