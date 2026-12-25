// Publishes firestore.rules to Firebase. GitHub Actions runs it (.github/workflows/firestore-rules.yml).
// FIREBASE_RULES_KEY holds the JSON key of a service account whose only role is Firebase Rules Admin. Nothing of it is ever printed.
import { createSign } from "node:crypto";
import { readFileSync } from "node:fs";

const PROJECT = "the-data-path", RELEASE = `projects/${PROJECT}/releases/cloud.firestore`;

function readKey(raw) {
  if (!raw) throw new Error("The secret FIREBASE_RULES_KEY is missing from the firebase-rules environment.");
  let key;
  try { key = JSON.parse(raw); } catch { /* the parser's own message would quote the key */ }
  if (key?.type !== "service_account" || !key.private_key || !key.client_email) throw new Error("FIREBASE_RULES_KEY isn't a whole service account key file. Paste the full contents of the JSON file.");
  if (key.project_id !== PROJECT) throw new Error("FIREBASE_RULES_KEY belongs to another project.");
  return key;
}

async function call(fetch, what, url, options) {
  const r = await fetch(url, options), body = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(`${what} failed (${r.status}): ${body.error?.message || body.error_description || body.error || "no reason given"}`);
  return body;
}

async function token(fetch, key) {
  const part = o => Buffer.from(JSON.stringify(o)).toString("base64url"), now = Math.floor(Date.now() / 1000), aud = "https://oauth2.googleapis.com/token";
  const head = part({ alg: "RS256", typ: "JWT" }) + "." + part({ iss: key.client_email, scope: "https://www.googleapis.com/auth/firebase", aud, iat: now, exp: now + 600 });
  let signed;
  try { signed = createSign("RSA-SHA256").update(head).sign(key.private_key, "base64url"); } catch { throw new Error("The private key in FIREBASE_RULES_KEY can't be read. Paste the full contents of the JSON file."); }
  return (await call(fetch, "Signing in to Google", aud, { method: "POST", body: new URLSearchParams({ grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer", assertion: `${head}.${signed}` }) })).access_token;
}

export async function publishRules(raw, content, fetch = globalThis.fetch) {
  const key = readKey(raw), auth = { Authorization: "Bearer " + await token(fetch, key), "Content-Type": "application/json" };
  const api = (what, method, path, body) => call(fetch, what, "https://firebaserules.googleapis.com/v1/" + path, { method, headers: auth, body: body && JSON.stringify(body) });
  const live = await api("Reading the current rules", "GET", RELEASE), now = await api("Reading the current rules", "GET", live.rulesetName);
  if (now.source.files.length === 1 && now.source.files[0].content === content) return "Firebase already has these rules.";
  // Firebase checks the rules here, so rules with a mistake never replace the ones in use.
  const made = await api("Checking the new rules", "POST", `projects/${PROJECT}/rulesets`, { source: { files: [{ name: "firestore.rules", content }] } });
  await api("Publishing the new rules", "PATCH", RELEASE, { release: { name: RELEASE, rulesetName: made.name } });
  if ((await api("Checking the result", "GET", RELEASE)).rulesetName !== made.name) throw new Error("Firebase still shows the old rules.");
  return "Published. Firebase can take a few minutes to use them everywhere.";
}

if (process.argv[1]?.endsWith("publish-rules.mjs")) publishRules(process.env.FIREBASE_RULES_KEY, readFileSync("firestore.rules", "utf8")).then(console.log, e => { console.error(e.message); process.exit(1); });
