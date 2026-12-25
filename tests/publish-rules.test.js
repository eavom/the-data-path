import { test } from "node:test";
import assert from "node:assert/strict";
import { createVerify, generateKeyPairSync } from "node:crypto";
import { publishRules } from "../tools/publish-rules.mjs";

const pair = generateKeyPairSync("rsa", { modulusLength: 2048, publicKeyEncoding: { type: "spki", format: "pem" }, privateKeyEncoding: { type: "pkcs8", format: "pem" } });
const key = { type: "service_account", project_id: "the-data-path", client_email: "rules@x", private_key: pair.privateKey };

// Stands in for Google: holds one ruleset in use, and refuses rules that say "broken".
function google() {
  const sets = { "projects/the-data-path/rulesets/old": "old rules" }, g = { inUse: "projects/the-data-path/rulesets/old", calls: [] };
  g.fetch = async (url, { method, headers, body }) => {
    const reply = (status, o) => new Response(JSON.stringify(o), { status }), path = url.replace("https://firebaserules.googleapis.com/v1/", "");
    if (url.startsWith("https://oauth2")) {
      const [h, c, s] = body.get("assertion").split(".");
      assert.ok(createVerify("RSA-SHA256").update(h + "." + c).verify(pair.publicKey, s, "base64url"));
      return reply(200, { access_token: "T" });
    }
    assert.equal(headers.Authorization, "Bearer T"); g.calls.push(method);
    if (method === "POST") { const { content } = JSON.parse(body).source.files[0]; if (content.includes("broken")) return reply(400, { error: { message: "line 1: broken" } }); sets["projects/the-data-path/rulesets/new"] = content; return reply(200, { name: "projects/the-data-path/rulesets/new" }); }
    if (method === "PATCH") { g.inUse = JSON.parse(body).release.rulesetName; return reply(200, {}); }
    return path.includes("/releases/") ? reply(200, { rulesetName: g.inUse }) : reply(200, { source: { files: [{ content: sets[path] }] } });
  };
  return g;
}

test("new rules are published, and the same ones only once", async () => {
  const g = google();
  assert.match(await publishRules(JSON.stringify(key), "new rules", g.fetch), /Published/); assert.match(g.inUse, /new$/);
  g.calls = []; assert.match(await publishRules(JSON.stringify(key), "new rules", g.fetch), /already/); assert.deepEqual(g.calls, ["GET", "GET"]);
});
test("rules with a mistake leave the ones in use alone", async () => {
  const g = google(); await assert.rejects(publishRules(JSON.stringify(key), "broken", g.fetch), /line 1: broken/); assert.match(g.inUse, /old$/);
});
test("a bad key is refused without quoting any of it", async () => {
  for (const raw of ["", '{"private_key":"SECRET', JSON.stringify({ ...key, private_key: "SECRET" }), JSON.stringify({ ...key, project_id: "other" })])
    await assert.rejects(publishRules(raw, "x", google().fetch), e => /FIREBASE_RULES_KEY/.test(e.message) && !e.message.includes("SECRET"));
});
