// What Local keeps on this computer only, in content/ (never in git): the owner's issues, one file each, and a backup of their data per day.
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, utimesSync, writeFileSync } from "node:fs";

const ISSUES = "content/issues", BACKUPS = "content/backups", KEEP = 30;
const line = v => String(v ?? "").replace(/\s*\n\s*/g, " ").trim();

// content/issues/7.md: the facts between two --- lines, then the details. Editing such a file by hand is fine; its time says it's newer.
export const toText = i => `---\nn: ${i.n}\ntitle: ${line(i.title)}\nkind: ${line(i.kind)}\nstatus: ${line(i.status)}\nsum: ${line(i.sum)}\ncreated: ${i.created}\nupdated: ${i.updated}\n---\n${i.body.trimEnd()}\n`;
export function fromText(text, time = 0) {
  const m = text.replaceAll("\r\n", "\n").match(/^---\n([\s\S]*?)\n---\n([\s\S]*)$/); if (!m) return null;
  const v = Object.fromEntries(m[1].split("\n").map(l => [l.slice(0, l.indexOf(":")), l.slice(l.indexOf(":") + 1).trim()]));
  if (!/^[1-9]\d*$/.test(v.n) || !v.title) return null;
  const updated = +v.updated || time;
  return { n: +v.n, title: v.title, kind: v.kind || "feature", status: v.status || "open", sum: v.sum || "", body: m[2].trimEnd(), created: +v.created || updated, updated: time > updated + 3000 ? Math.round(time) : updated };
}
export const issues = () => existsSync(ISSUES) ? readdirSync(ISSUES).filter(f => /^\d+\.md$/.test(f)).map(f => fromText(readFileSync(`${ISSUES}/${f}`, "utf8"), statSync(`${ISSUES}/${f}`).mtimeMs)).filter(Boolean) : [];
export function saveIssue(i) {
  if (!Number.isInteger(i?.n) || i.n < 1 || typeof i.title !== "string" || typeof i.body !== "string" || !Number.isFinite(i.updated) || !Number.isFinite(i.created)) throw new Error("Not an issue");
  mkdirSync(ISSUES, { recursive: true });
  const f = `${ISSUES}/${i.n}.md`; writeFileSync(f, toText(i)); utimesSync(f, i.updated / 1000, i.updated / 1000);
}
const days = () => existsSync(BACKUPS) ? readdirSync(BACKUPS).filter(f => /^\d{4}-\d\d-\d\d\.json$/.test(f)).sort() : [];
export const lastBackup = () => days().at(-1)?.slice(0, 10) || "";
export function backup({ day, file }) {
  if (!/^\d{4}-\d\d-\d\d$/.test(day) || !file?.data) throw new Error("Not a backup");
  mkdirSync(BACKUPS, { recursive: true }); writeFileSync(`${BACKUPS}/${day}.json`, JSON.stringify(file, null, 1));
  for (const old of days().slice(0, -KEEP)) rmSync(`${BACKUPS}/${old}`);
}
