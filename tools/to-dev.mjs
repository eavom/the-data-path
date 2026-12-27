// npm run to-dev: sends main from this computer to GitHub and shows it on Dev. Local's push on main does the same.
// Only main goes to Dev. Another branch goes into main first (branch.mjs). If it doesn't work out, everything here is as it was.
import { existsSync, readFileSync, rmSync } from "node:fs";
import { MAIN, RELEASED, changes, fail, git, has, lines, named, run, save, tidy, within } from "./git.mjs";

// Files copied here by hand can already include commits that this clone hasn't fetched. This (ignored) file names the last of them.
const INCLUDES = "content/.base";

export async function toDev(message, tell = () => {}) {
  const { branch, files } = await changes(), base = "origin/" + MAIN;
  if (branch !== MAIN) throw fail(`Only main goes to Dev. Push "${branch}" to main first.`);
  tell("Getting what's new from GitHub…");
  try { await git("fetch", "-q", "origin"); } catch (e) { throw fail("Couldn't reach GitHub. Check your connection.", e); }

  await tidy();
  const was = await git("rev-parse", "HEAD"), plain = await within(was, base); // plain: nothing is committed here yet
  const newer = existsSync(INCLUDES) ? readFileSync(INCLUDES, "utf8").trim() : "";
  if (plain && /^[0-9a-f]{40}$/.test(newer) && newer !== was && await within(was, newer) && await within(newer, base)) {
    const { files: mine } = await changes(), theirs = lines(await git("diff", "--no-renames", "--name-only", was, newer, "--", ".", ...RELEASED.map(f => ":!" + f)));
    await git("reset", "-q", newer);
    // A file nobody touched here wasn't copied either: take GitHub's, or it would look like an undo.
    for (const f of theirs.filter(f => !mine.includes(f))) if (await has(`HEAD:${f}`)) await git("checkout", "-q", "HEAD", "--", f); else rmSync(f, { force: true });
    await tidy();
  }
  let fresh;
  try { fresh = await save(message || named(files)); } catch (e) { await git("reset", "-q", was); throw fail("Git couldn't save the changes.", e); }
  const all = await git("rev-parse", "HEAD");
  const undo = async () => { await tidy(); await git("reset", "-q", "--keep", all).catch(() => {}); await git("reset", "-q", was); };
  // Commits made here may be part of other branches, so they stay as they are and GitHub's are merged in.
  try { if (!await within(base, "HEAD")) await (plain ? git("rebase", "-q", base) : git("merge", "-q", "-m", "Bring in what's new on GitHub", base)); }
  catch (e) { await git(plain ? "rebase" : "merge", "--abort").catch(() => {}); await undo(); throw fail("Someone changed the same lines on GitHub. Ask Claude to put the two together.", e); }

  try {
    tell("Building the Dev version…");
    await run(process.execPath, ["tools/build.mjs"]);
    await run(process.execPath, ["tools/release.mjs"]);
    await git("add", "-A");
    if (await git("diff", "--cached", "--name-only")) await git("commit", "-q", ...(fresh && (plain || await git("rev-parse", "HEAD") === all) ? ["--amend", "--no-edit"] : ["-m", "Show main on Dev"]));
  } catch (e) { await undo(); throw fail("The site didn't build, so nothing was sent.", e); }
  try { tell("Sending it to GitHub…"); await git("push", "-q", "-u", "origin", MAIN); }
  catch (e) { await undo(); throw fail("GitHub didn't accept it. Check that this computer is signed in to GitHub.", e); }
  return { branch, id: JSON.parse(readFileSync("dev.json", "utf8")).id };
}

if (process.argv[1]?.endsWith("to-dev.mjs")) {
  try { const r = await toDev(process.argv.slice(2).join(" "), console.log); console.log(`Dev shows main (${r.id}) in a minute or two. Live didn't change.`); }
  catch (e) { console.error(e.message + (e.detail ? "\n" + e.detail : "")); process.exit(1); }
}
