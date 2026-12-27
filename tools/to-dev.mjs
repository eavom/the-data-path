// npm run to-dev: sends the changes made on this computer to GitHub and shows them on Dev, under the branch that's checked out.
// Local's "Push to Dev" button does the same. Nothing is committed before this. If it doesn't work out, the changes are still here, uncommitted.
import { execFile } from "node:child_process";
import { existsSync, readFileSync, rmSync } from "node:fs";
import { promisify } from "node:util";

const MAIN = "main", RELEASED = ["dev.json", "releases"], run = promisify(execFile);
// Live uses these straight from main, without a release in between.
const DIRECT = ["index.html", "publish.html", "boot.js", "config.js", "firestore.rules", "live.json"];
// Files copied here by hand can already include commits that this clone hasn't fetched. This (ignored) file names the last of them.
const INCLUDES = "content/.base";
const git = async (...args) => (await run("git", args, { maxBuffer: 1 << 26, timeout: 300000 })).stdout.replace(/\s+$/, "");
const lines = t => t.split("\n").filter(Boolean);
const has = ref => git("rev-parse", "-q", "--verify", ref).then(() => true, () => false);
const fail = (text, e) => Object.assign(new Error(text), { detail: String(e?.stderr || e?.message || "").trim().slice(0, 800) });

// What's here and not on GitHub: { branch, files, direct }.
export async function changes() {
  const branch = await git("rev-parse", "--abbrev-ref", "HEAD"), base = await has("origin/" + branch) ? "origin/" + branch : "origin/" + MAIN;
  const from = await git("merge-base", base, "HEAD");
  const all = [...lines(await git("diff", "--name-only", from)), ...lines(await git("ls-files", "--others", "--exclude-standard"))];
  const files = [...new Set(all)].filter(f => f !== "dev.json" && !f.startsWith("releases/")).sort();
  return { branch, files, direct: branch === MAIN ? files.filter(f => DIRECT.includes(f)) : [] };
}

export async function toDev(message, tell = () => {}) {
  const { branch, files } = await changes();
  if (branch === "HEAD") throw fail("Check out a branch first.");
  tell("Getting what's new from GitHub…");
  try { await git("fetch", "-q", "origin"); } catch (e) { throw fail("Couldn't reach GitHub. Check your connection.", e); }
  const known = await has("origin/" + branch), base = known ? "origin/" + branch : "origin/" + MAIN;

  // Any commits made here become plain changes again, so there is one way back whatever happens.
  let start = await git("merge-base", base, "HEAD");
  await git("reset", "-q", start);
  const tidy = async () => { await git("checkout", "-q", "HEAD", "--", ...RELEASED); await git("clean", "-fdq", "releases"); };
  await tidy();
  const newer = existsSync(INCLUDES) ? readFileSync(INCLUDES, "utf8").trim() : "", within = (a, b) => git("merge-base", "--is-ancestor", a, b).then(() => true, () => false);
  if (/^[0-9a-f]{40}$/.test(newer) && newer !== start && await within(start, newer) && await within(newer, base)) {
    const { files: mine } = await changes(), theirs = lines(await git("diff", "--no-renames", "--name-only", start, newer, "--", ".", ...RELEASED.map(f => ":!" + f)));
    await git("reset", "-q", newer); start = newer;
    // A file nobody touched here wasn't copied either: take GitHub's, or it would look like an undo.
    for (const f of theirs.filter(f => !mine.includes(f))) if (await has(`HEAD:${f}`)) await git("checkout", "-q", "HEAD", "--", f); else rmSync(f, { force: true });
    await tidy();
  }
  const commit = async text => { await git("add", "-A"); if (await git("diff", "--cached", "--name-only")) await git("commit", "-q", "-m", text); };
  try { await commit(message || "Change " + (files.length > 3 ? `${files.slice(0, 3).join(", ")} and ${files.length - 3} more` : files.join(", ") || "nothing")); }
  catch (e) { await git("reset", "-q", start); throw fail("Git couldn't save the changes.", e); }
  try { await git("rebase", "-q", base); }
  catch (e) { await git("rebase", "--abort").catch(() => {}); await git("reset", "-q", start); throw fail("Someone changed the same lines on GitHub. Ask Claude to put the two together.", e); }

  const back = async () => { await git("reset", "-q", base); await tidy(); };
  try {
    tell("Building the Dev version…");
    await run(process.execPath, ["tools/build.mjs"]);
    await run(process.execPath, ["tools/release.mjs"]);
    if (branch === MAIN) { await git("add", "-A"); if (await git("diff", "--cached", "--name-only")) await git("commit", "-q", "--amend", "--no-edit"); }
  } catch (e) { await back(); throw fail("The site didn't build, so nothing was sent.", e); }
  try {
    tell("Sending it to GitHub…");
    await git("push", "-q", "-u", "origin", branch);
  } catch (e) { await back(); throw fail("GitHub didn't accept it. Check that this computer is signed in to GitHub.", e); }
  if (branch !== MAIN && existsSync(".main")) {
    try {
      await git("-C", ".main", "add", "-A");
      if (await git("-C", ".main", "diff", "--cached", "--name-only")) await git("-C", ".main", "commit", "-q", "-m", `Show ${branch} on Dev`);
      await git("-C", ".main", "push", "-q", "origin", "HEAD:" + MAIN);
    } catch (e) { await git("-C", ".main", "reset", "-q", "--hard", "origin/" + MAIN).catch(() => {}); await git("-C", ".main", "clean", "-fdq").catch(() => {}); throw fail("The branch is on GitHub, but Dev doesn't show it yet. Try again.", e); }
  }
  return { branch, id: JSON.parse(readFileSync((branch === MAIN ? "" : ".main/") + "dev.json", "utf8")).branches[branch].id };
}

if (process.argv[1]?.endsWith("to-dev.mjs")) {
  try { const r = await toDev(process.argv.slice(2).join(" "), console.log); console.log(`Dev shows ${r.branch} (${r.id}) in a minute or two. Live didn't change.`); }
  catch (e) { console.error(e.message + (e.detail ? "\n" + e.detail : "")); process.exit(1); }
}
