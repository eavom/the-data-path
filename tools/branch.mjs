// Local's branch picker, and "Push to main" on any branch but main. All of it stays on this computer.
import { existsSync } from "node:fs";
import { MAIN, branches, changes, fail, git, has, named, on, save, tidy, within, works } from "./git.mjs";

// Brings main's newest into the branch that's checked out. Local itself comes along with it, for branches older than Local.
const takeMain = async branch => {
  if (await within(MAIN, "HEAD")) return true;
  try { await git("merge", "-q", "-m", `Bring main into ${branch}`, MAIN); return true; }
  catch { await git("merge", "--abort").catch(() => {}); return false; }
};

// Work that isn't committed is committed on the branch it was made on, and is there when that branch is picked again.
export async function toBranch(name) {
  const branch = await on();
  if (!(await branches()).includes(name)) throw fail(`There's no branch "${name}".`);
  if (name === branch) return { branch };
  await tidy();
  const was = await git("rev-parse", "HEAD"), saved = await save(`Work on ${branch}`);
  const undo = async () => { if (await on() !== branch) await git("switch", "-q", branch); if (saved) await git("reset", "-q", was); };
  try { await (await has("refs/heads/" + name) ? git("switch", "-q", name) : git("switch", "-q", "-c", name, "--track", "origin/" + name)); }
  catch (e) { await undo(); throw fail(`Couldn't open "${name}". You're still on ${branch}.`, e); }
  if (name === MAIN || await takeMain(name)) return { branch: name };
  if (existsSync("src/pill.js") && existsSync("tools/branch.mjs")) return { branch: name, note: `"${name}" and main changed the same lines, so you see "${name}" without main's newest changes. Ask Claude to put the two together.` };
  await undo();
  if (name.startsWith("design-")) throw fail(`"${name}" is a theme now: pick it in Settings. You're still on ${branch}.`);
  throw fail(`"${name}" and main changed the same lines, so it can't be shown yet. You're still on ${branch}. Ask Claude to put the two together.`);
}

// A new branch starts from what's here now, and changes that aren't committed move to it.
export async function newBranch(name) {
  if (!/^[A-Za-z0-9][\w./-]{0,59}$/.test(name) || name === "HEAD" || name.startsWith("merge-into-main/") || !await works("check-ref-format", "--branch", name)) throw fail("That name doesn't work. Use letters, numbers and dashes.");
  if ((await branches()).some(b => b.toLowerCase() === name.toLowerCase())) throw fail(`There's already a branch "${name}".`);
  try { await git("switch", "-q", "-c", name); } catch (e) { throw fail("Git couldn't make that branch.", e); }
  return { branch: name };
}

// The branch goes into main here. main goes to Dev afterwards, on its own.
export async function toMain() {
  const { branch, files } = await changes();
  if (branch === MAIN || branch === "HEAD") throw fail("Pick a branch other than main first.");
  if (!await has("refs/heads/" + MAIN)) await git("branch", MAIN, "origin/" + MAIN);
  await tidy();
  const was = await git("rev-parse", "HEAD"), main = await git("rev-parse", MAIN);
  try { await save(named(files)); } catch (e) { await git("reset", "-q", was); throw fail("Git couldn't save the changes.", e); }
  if (!await takeMain(branch)) { await git("reset", "-q", was); throw fail(`"${branch}" and main changed the same lines. Ask Claude to put the two together.`); }
  // What Dev and Live show is never a branch's to change.
  await git("checkout", "-q", MAIN, "--", "dev.json", "live.json", "releases"); await save("Keep main's releases");
  await git("update-ref", "refs/heads/" + MAIN, "HEAD", main);
  return { branch };
}
