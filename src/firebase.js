import { initializeApp } from "firebase/app";
import { initializeAuth, connectAuthEmulator, browserLocalPersistence, browserPopupRedirectResolver, GithubAuthProvider, OAuthProvider, signInWithPopup, signInWithCredential, reauthenticateWithPopup, reauthenticateWithCredential } from "firebase/auth";
import { getFirestore, connectFirestoreEmulator } from "firebase/firestore";

const cfg = window.TDP_CONFIG || {};
export const configured = !!(cfg.apiKey && cfg.projectId);
export let auth, db;

if (configured) {
  const app = initializeApp(cfg);
  auth = initializeAuth(app, { persistence: browserLocalPersistence, popupRedirectResolver: browserPopupRedirectResolver });
  db = getFirestore(app);
  if (cfg.emulators) {
    connectAuthEmulator(auth, cfg.emulators.auth, { disableWarnings: true });
    connectFirestoreEmulator(db, "127.0.0.1", cfg.emulators.firestorePort);
  }
}

// The tests run against the local emulators, where GitHub's window isn't available: they name a stand-in person instead.
const standIn = () => cfg.emulators && new OAuthProvider("github.com").credential({ idToken: JSON.stringify(window.TDP_TEST_USER) });
export const signIn = () => cfg.emulators ? signInWithCredential(auth, standIn()) : signInWithPopup(auth, new GithubAuthProvider());
export const confirmIdentity = user => cfg.emulators ? reauthenticateWithCredential(user, standIn()) : reauthenticateWithPopup(user, new GithubAuthProvider());

// A GitHub key that can write to the owner's public repositories. It's asked for when needed, used once and not kept.
export async function repoToken(user) {
  if (cfg.emulators) return "stand-in";
  const github = new GithubAuthProvider(); github.addScope("public_repo");
  return GithubAuthProvider.credentialFromResult(await reauthenticateWithPopup(user, github)).accessToken;
}
export const cfgFast = !!cfg.emulators;

export function signInError(e) {
  switch (e && e.code) {
    case "auth/popup-closed-by-user":
    case "auth/cancelled-popup-request": return "Sign-in was closed before it finished. Try again when you're ready.";
    case "auth/popup-blocked": return "Your browser blocked the GitHub window. Allow pop-ups for this site, then try again.";
    case "auth/network-request-failed": return "Couldn't reach the sign-in service. Check your connection and try again.";
    case "auth/unauthorized-domain": return "This web address isn't allowed to sign people in yet. The site owner needs to add it in Firebase.";
    case "auth/operation-not-allowed": return "GitHub sign-in isn't switched on yet. The site owner needs to enable it in Firebase.";
    default: return "Sign-in didn't work" + (e && e.code ? " (" + e.code + ")" : "") + ". Try again.";
  }
}

export const esc = v => String(v == null ? "" : v).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
