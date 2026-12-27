// "What others see" on the Settings page: the username, the avatar and anonymous mode.
import { avatar, randomAvatar } from "./avatar.js";
import { db, esc } from "./firebase.js";
import { btn, icon } from "./icons.js";
import { claim, inTurn, NAME, randomName } from "./ranking.js";
import { share, ui } from "./shell.js";

const RULE = "3 to 20 letters and numbers. Nobody else can have the same one.";
export const nameSection = () => `<section id="t-name"><h2>${icon("user", 22)}What others see</h2><p>Readers see your username, avatar and Bytes in the ranking on the Learning Board. Your GitHub name, email address, notes and progress are never shown.</p><div class="u-root"></div></section>`;
export function wireName(root) {
  let some = Array.from({ length: 11 }, randomAvatar), text = RULE, busy = false;
  const save = patch => ui.my.set("public", { ...patch, at: Date.now() }), again = () => { for (const e of document.querySelectorAll("details summary .av")) e.outerHTML = ui.photo(); };
  const show = () => {
    const p = ui.my.data.public;
    root.innerHTML = `<div class="u-me">${avatar(p.avatar, 96)}<form><label for="u-name">Username</label><div class="n-row"><input id="u-name" value="${esc(p.name || "")}" maxlength="20" autocomplete="off" autocapitalize="off" spellcheck="false" aria-describedby="u-msg">${btn("check", "Save username", 'class="tb main"').replace('type="button"', 'type="submit"')}${btn("redo", "Random one", 'class="tb" data-random')}</div><p class="u-msg" id="u-msg" role="status">${esc(text)}</p></form></div>
<h3>Avatar</h3><div class="u-pick" role="group" aria-label="Avatar">${[p.avatar, ...some].map(c => `<button type="button" data-av="${c}" aria-pressed="${c === p.avatar}" aria-label="${c === p.avatar ? "Your avatar" : "Use this avatar"}">${avatar(c, 64)}</button>`).join("")}</div>${btn("redo", "Shuffle", 'class="tb" data-shuffle')}
<label class="u-box"><input type="checkbox" id="u-anon"${p.anon ? " checked" : ""}><span><b>Anonymous mode</b> Others see a mask and dots in place of your avatar and username, everywhere. You still see your own.</span></label>
<p class="u-seen">Others see you as ${p.anon ? `${avatar("", 28)}<b>••••••••</b>` : `${avatar(p.avatar, 28)}<b>${esc(p.name)}</b>`}</p>`;
  };
  // Name and anonymous mode are what a line's key hangs on, so the database has its say first.
  async function change(patch, done) {
    if (busy) return; busy = true;
    try {
      const got = await inTurn(async () => { const got = await claim(db, ui.user.uid, { ...ui.my.data.public, ...patch }); if (got.is !== "taken") await save({ ...patch, keys: got.keys || [] }); return got; });
      if (got.is === "taken") text = "Someone already has that one. Try another.";
      else { text = got.is === "ok" ? done : `${done} It's kept in this browser until the new database rules are published.`; share(); }
    } catch { text = "Couldn't save it. Check your connection and try again."; }
    busy = false; show();
  }
  root.addEventListener("submit", async e => {
    e.preventDefault(); const name = root.querySelector("#u-name").value.trim(), msg = root.querySelector(".u-msg");
    if (!NAME.test(name)) { msg.textContent = "Use 3 to 20 letters and numbers, without spaces or signs."; root.querySelector("#u-name").focus(); return; }
    msg.textContent = "Checking…"; await change({ name }, `You're ${name} now.`); const f = root.querySelector("#u-name"); if (/already/.test(text)) f.value = name; f.focus();
  });
  root.addEventListener("click", e => {
    const b = e.target.closest("button"); if (!b) return;
    if ("random" in b.dataset) { root.querySelector("#u-name").value = randomName(); root.querySelector(".u-msg").textContent = "Press Save username to use it."; }
    else if ("shuffle" in b.dataset) { some = some.map(randomAvatar); show(); root.querySelector("[data-shuffle]").focus(); }
    else if (b.dataset.av) { const was = ui.my.data.public.avatar; some = some.map(c => c === b.dataset.av ? was : c); save({ avatar: b.dataset.av }); share(); again(); show(); root.querySelector("[data-av]").focus(); }
  });
  root.addEventListener("change", async e => { if (e.target.id === "u-anon") { await change({ anon: e.target.checked }, e.target.checked ? "You're anonymous now." : "Others can see your username again."); root.querySelector("#u-anon").focus(); } });
  // The database's answer may come while someone is typing; that stays.
  const first = ui.my.data.public.name || ""; show(); ui.my.ready.then(() => { if (!busy && text === RULE && root.querySelector("#u-name")?.value === first && !root.contains(document.activeElement)) show(); });
}
