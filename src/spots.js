// The paragraphs of a roadmap that notes were taken on: the words are underlined and a small button at the end says how many notes there are.
// A note doesn't store its paragraph in a field of its own. Its text holds the selected words as “…”, and its id ends with a short sum
// of the paragraph (path~place~id~sum), which decides between several paragraphs with the same words. Notes from before have only the words, which is enough.
import { icon } from "./icons.js";
import { placeHere, placeOf } from "./places.js";

const flat = t => t.replace(/[\s\u200b]+/g, "").toLowerCase(), SKIP = ".tdp-nb,.nb-mark,script,style,textarea,select,#tabs,.ds-rail,.l-rank", MOST = 1500;
// What was selected, as it stands in the note.
export const quote = text => `“${text.length > MOST ? text.slice(0, MOST) + "…" : text}”`;
export const quotesIn = text => [...text.matchAll(/(?:^|\n\n)“([\s\S]+?)”(?=\n\n|\s*$)/g)].map(m => m[1]);
// A selection over several paragraphs belongs to the first one.
const firstLine = q => flat(q.split(/[\n\t]/).find(l => l.trim()) || "").replace(/…$/, "");
export const sum = t => { let h = 2166136261; for (const c of flat(t)) h = Math.imul(h ^ c.codePointAt(0), 16777619); return (h >>> 0).toString(36); };
export const sumIn = id => id.split("~").slice(-1)[0];

// The smallest blocks that hold these words.
function blocks(el, q) {
  if (!flat(el.textContent).includes(q)) return [];
  const inside = [...el.children].filter(c => !c.matches(SKIP) && !/^(inline|none)$/.test(getComputedStyle(c).display)).flatMap(c => blocks(c, q));
  return inside.length ? inside : [el];
}
const places = root => [root.querySelector("#dlg:not([hidden])"), root.querySelector("#view"), root].filter(Boolean);
function find(root, text, sums) {
  const q = firstLine(text); if (!q) return null;
  for (const r of places(root)) { const all = blocks(r, q).filter(b => b !== r && !b.matches("table,tbody,tr,ul,ol,main,section")); if (all.length) return all.find(b => sums.includes(sum(b.textContent))) || all[0]; }
  return null;
}
// The sum of the paragraph that's selected now.
export function spotHere(root, text) {
  const s = getSelection(), q = firstLine(text); if (!s.rangeCount || !q) return "";
  const from = s.getRangeAt(0).startContainer; for (const r of places(root)) { const all = blocks(r, q), b = all.find(x => x.contains(from)) || all[0]; if (b && b !== r) return sum(b.textContent); }
  return "";
}
// The words themselves, as a range to underline.
function range(el, q) {
  const walk = document.createTreeWalker(el, NodeFilter.SHOW_TEXT), at = []; let all = "";
  for (let n; (n = walk.nextNode());) for (let i = 0; i < n.data.length; i++) { const c = flat(n.data[i]); if (c) { all += c; for (let k = 0; k < c.length; k++) at.push([n, i]); } }
  const i = all.indexOf(q); if (i < 0) return null;
  const r = document.createRange(); r.setStart(...at[i]); const [n, k] = at[i + q.length - 1]; r.setEnd(n, k + 1); return r;
}

// others(): notes shared with the reader at this place. open(notes, others, text, sum): the button was pressed.
export function markSpots(nb, root, path, others, open) {
  let waiting = false, on = new Map();
  const run = () => {
    waiting = false; if (root.hidden) return;
    const place = placeHere(path), next = new Map(), ranges = [];
    for (const n of [...nb.at(path, place), ...others()]) for (const text of quotesIn(n.text)) {
      const el = find(root, text, [sumIn(n.id)]); if (!el) continue;
      const x = next.get(el) || next.set(el, { notes: new Set(), text }).get(el); x.notes.add(n); const r = range(el, firstLine(text)); if (r) ranges.push(r);
    }
    for (const [el, x] of on) if (!next.has(el) || !x.mark.isConnected) { x.mark.remove(); el.classList.remove("nb-on"); on.delete(el); }
    for (const [el, x] of next) {
      const c = x.notes.size, words = `${c} ${c === 1 ? "note" : "notes"}`; let mark = on.get(el)?.mark;
      if (!mark) {
        mark = document.createElement("button"); mark.type = "button"; mark.className = "nb-mark"; mark.dataset.ic = ""; mark.innerHTML = icon("chat", 15);
        mark.addEventListener("click", e => { e.preventDefault(); e.stopPropagation(); const now = on.get(el); if (now) open([...now.notes], now.text, sum(el.textContent)); });
        // Not inside another button, a link, or text that scrolls sideways.
        if (el.matches("pre,button,a,summary,label") || el.closest("button,a,pre,summary")) (el.closest("button,a,pre,summary") || el).after(mark); else el.append(mark);
        el.classList.add("nb-on");
      }
      if (mark.dataset.n !== words) { mark.dataset.n = words; mark.setAttribute("aria-label", `${words} on this paragraph`); mark.title = `${words} linked to this paragraph`; }
      on.set(el, { ...x, mark });
    }
    if (window.Highlight && CSS.highlights) ranges.length ? CSS.highlights.set("tdp-noted", new Highlight(...ranges)) : CSS.highlights.delete("tdp-noted");
  };
  const soon = () => { if (!waiting) { waiting = true; requestAnimationFrame(run); } };
  new MutationObserver(soon).observe(root, { childList: true, subtree: true }); addEventListener("hashchange", soon); nb.watch(soon); soon();
  // Where a note's paragraph is on the page now.
  return { soon, find: n => { for (const t of quotesIn(n.text)) { const el = find(root, t, [sumIn(n.id)]); if (el) return el; } return null; } };
}
export const atPlace = (id, path, place) => { const p = placeOf(id); return !!p && p.path === path && p.place === place; };
