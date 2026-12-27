// What Local's three moves share: to another branch (branch.mjs), from a branch to main on this computer (branch.mjs), and from main to Dev (to-dev.mjs).
import { execFile } from "node:child_process";
import { promisify } from "node:util";

export const MAIN = "main", RELEASED = ["dev.json", "releases"], run = promisify(execFile);
// Live uses these straight from main, without a release in between.
const DIRECT = ["index.html", "publish.html", "boot.js", "config.js", "firestore.rules", "live.json"];
export const git = async (...args) => (await run("git", args, { maxBuffer: 1 << 26, timeout: 300000 })).stdout.replace(/\s+$/, "");
export const lines = t => t.split("\n").filter(Boolean);
export const works = (...args) => git(...args).then(() => true, () => false);
export const has = ref => works("rev-parse", "-q", "--verify", ref);
export const within = (a, b) => works("merge-base", "--is-ancestor", a, b);
export const fail = (text, e) => Object.assign(new Error(text), { detail: String(e?.stderr || e?.message || "").trim().slice(0, 800) });
export const on = () => git("rev-parse", "--abbrev-ref", "HEAD");

// Releases are only made while pushing to Dev, so they never belong to anyone's changes.
export const tidy = async () => { await git("checkout", "-q", "HEAD", "--", ...RELEASED); await git("clean", "-fdq", "releases"); };
// Commits everything that's changed. Says whether there was anything.
export const save = async text => { await git("add", "-A"); if (!await git("diff", "--cached", "--name-only")) return false; await git("commit", "-q", "-m", text); return true; };
export const named = files => "Change " + (files.length > 3 ? `${files.slice(0, 3).join(", ")} and ${files.length - 3} more` : files.join(", ") || "nothing");

// What's new on this branch, committed or not: on main, compared with GitHub's main; on another branch, compared with main here.
export async function changes() {
  const branch = await on(), base = branch !== MAIN && await has("refs/heads/" + MAIN) ? MAIN : "origin/" + MAIN, from = await git("merge-base", base, "HEAD");
  const all = [...lines(await git("diff", "--name-only", from)), ...lines(await git("ls-files", "--others", "--exclude-standard"))];
  const files = [...new Set(all)].filter(f => f !== "dev.json" && !f.startsWith("releases/")).sort();
  return { branch, files, direct: files.filter(f => DIRECT.includes(f)) };
}
// Every branch here or, when it was last asked, on GitHub.
export async function branches() {
  const refs = lines(await git("for-each-ref", "--format=%(refname)", "refs/heads", "refs/remotes/origin")).map(r => r.replace(/^refs\/(heads|remotes\/origin)\//, ""));
  return [MAIN, ...[...new Set(refs)].filter(b => b !== MAIN && b !== "HEAD" && !b.startsWith("merge-into-main/")).sort()];
}
