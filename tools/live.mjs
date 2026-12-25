import { readFileSync } from "node:fs";

export const read = f => { try { return JSON.parse(readFileSync(f, "utf8")); } catch (e) { if (e.code === "ENOENT") return null; throw e; } };
// What the Go Live button last wrote: { id, at }, or null when it hasn't been used or its rules aren't published.
export async function pressed() {
  const config = readFileSync("config.js", "utf8"), value = k => config.match(new RegExp(k + ': "([^"]+)"'))[1];
  const r = await fetch(`https://firestore.googleapis.com/v1/projects/${value("projectId")}/databases/(default)/documents/site/live?key=${value("apiKey")}`);
  if (r.status === 404 || r.status === 403) return null;
  if (!r.ok) throw new Error("Couldn't read which release is live: " + r.status);
  const f = (await r.json()).fields;
  return { id: f.id.stringValue, at: Date.parse(f.at.timestampValue) };
}
