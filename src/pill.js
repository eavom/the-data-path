// The pill at the bottom right that says which environment this is, and the card it opens. Live has none.
// Dev has it in the site (env.js). Local loads this file by itself (tools/local/boot.js), so it imports nothing.
const el = (tag, props, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };

// Moves the pill up until it's clear of whatever the page keeps at the bottom right: a design's dock, "Add a note", a box to type in.
function keepClear(box, tag) {
  const inTheWay = e => {
    if (e?.closest("form,input,textarea")) return true;
    for (; e && e !== document.body; e = e.parentElement) if (["fixed", "sticky"].includes(getComputedStyle(e).position)) return e.offsetHeight < innerHeight / 2;
    return false;
  };
  const clear = () => {
    const r = tag.getBoundingClientRect(); box.style.visibility = "hidden";
    let free = true;
    for (let x = r.left; free && x <= r.right; x += 12) for (const y of [r.top - 4, r.top + r.height / 2, r.bottom + 4]) if (inTheWay(document.elementFromPoint(x, y))) free = false;
    box.style.visibility = ""; return free;
  };
  const place = () => { for (let up = 16; up <= 226; up += 15) { box.style.bottom = up + "px"; if (clear()) return; } box.style.bottom = ""; };
  // It only looks again when something about the page changed, so it doesn't jump while someone reads.
  let was = "", again = false;
  const look = () => {
    const note = document.querySelector("#tdp-pill"), now = [innerWidth, innerHeight, document.documentElement.className, note && !note.hidden].join();
    if (now !== was || again) { again = now !== was; was = now; place(); }
  };
  setInterval(() => { if (!document.hidden && !box.contains(document.activeElement)) look(); }, 700); setTimeout(look, 100);
}

// name: "Dev" or "Local". extra: what goes beside the branch picker, if anything.
export function envPill(name, extra) {
  const text = el("p", { role: "status" }), list = el("ul", { hidden: true }), acts = el("div", { className: "tp-acts" }), top = el("div", { className: "tp-top" }, text, list, acts);
  const pick = el("select", { id: "tdp-branch" }), more = el("div", { className: "tp-more" }, el("label", {}, el("span", { textContent: "Branch" }), pick)); if (extra) more.append(extra);
  const panel = el("div", { className: "tp-panel", id: "tdp-pin-panel", hidden: true }, top, more), tag = el("button", { type: "button", className: "tp-tag" }), box = el("section", { className: "tdp-pin tdp-" + name.toLowerCase() }, panel, tag);
  box.setAttribute("aria-label", name + " version"); tag.setAttribute("aria-controls", panel.id); tag.setAttribute("aria-expanded", "false");
  let busy = false, drawn = "";
  const open = on => { panel.hidden = !on; tag.setAttribute("aria-expanded", on); };
  tag.addEventListener("click", () => open(panel.hidden));
  // While a question is open or something is being sent, a stray press doesn't hide it.
  addEventListener("pointerdown", e => { if (!busy && !box.contains(e.target)) open(false); });
  addEventListener("keydown", e => { if (e.key === "Escape" && !panel.hidden) { open(false); tag.focus(); } });
  document.body.append(box);
  keepClear(box, tag);
  return {
    box, tag, pick, text, open,
    get busy() { return busy; },
    // While it's busy, the branch can't be changed.
    set busy(on) { busy = on; more.hidden = on; },
    branches(all, now, ...others) {
      const next = JSON.stringify([all, now]); if (pick.dataset.now === next) return; pick.dataset.now = next;
      pick.replaceChildren(...all.map(b => el("option", { textContent: b, value: b, selected: b === now })), ...others);
    },
    // label: what the closed pill says after its name. kind: "", "new" (something to send or load) or "bad".
    // t: a sentence, or [number or name, words] for the card with the big number. buttons: [label, action, main one?].
    show(label, kind, t, buttons = [], files = []) {
      const now = JSON.stringify([label, kind, t, buttons.map(b => b[0]), files]); if (now === drawn) return; drawn = now;
      tag.replaceChildren(el("b", { textContent: name }), el("span", { textContent: label })); box.dataset.kind = kind;
      const card = Array.isArray(t); top.classList.toggle("tp-card", card);
      text.replaceChildren(...(card ? [el("b", { textContent: t[0], className: typeof t[0] === "number" ? "" : "tp-word" }), " ", el("span", { textContent: t[1] })] : [t]));
      list.hidden = !files.length; list.replaceChildren(...files.map(f => el("li", { textContent: f })));
      acts.replaceChildren(...buttons.map(([label, fn, main]) => { const b = el("button", { type: "button", textContent: label, className: main ? "tp-main" : "" }); b.addEventListener("click", fn); return b; }));
    },
    focus: () => acts.querySelector("button")?.focus(),
  };
}
