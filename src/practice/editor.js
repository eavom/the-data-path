// A small code editor: a text box you type in, with the same text in colours behind it, and line numbers. Tab indents; Escape and then Tab leaves the box.
import { esc } from "../text.js";
const WORDS = {
  sql: "select from where group by order having limit offset as on and or not in is null like between case when then else end join left right full inner outer cross using union all distinct with recursive over partition rows range preceding following unbounded current row exists insert into values update set delete create table drop asc desc",
  python: "def return if elif else for while in not and or is None True False import from as class try except finally raise with lambda yield pass break continue global nonlocal assert del async await match case",
  terraform: "resource variable output locals data provider terraform dynamic content validation lifecycle true false null for in if each var local count toset module",
};
const SETS = Object.fromEntries(Object.entries(WORDS).map(([k, v]) => [k, new Set(v.split(" "))]));
const RE = { sql: /(--[^\n]*|\/\*[\s\S]*?(?:\*\/|$))|('(?:[^']|'')*'?)|(\b\d+(?:\.\d+)?\b)|([A-Za-z_]\w*)/g, python: /(#[^\n]*)|("""[\s\S]*?(?:"""|$)|'''[\s\S]*?(?:'''|$)|"(?:\\.|[^"\\\n])*"?|'(?:\\.|[^'\\\n])*'?)|(\b\d+(?:\.\d+)?\b)|([A-Za-z_]\w*)/g, terraform: /(#[^\n]*|\/\/[^\n]*|\/\*[\s\S]*?(?:\*\/|$))|("(?:\\.|[^"\\\n])*"?)|(\b\d+(?:\.\d+)?\b)|([A-Za-z_][\w-]*)/g };
export function colour(code, lang) {
  let out = "", at = 0;
  for (const m of code.matchAll(RE[lang])) { const word = m[4], c = m[1] ? "c" : m[2] ? "s" : m[3] ? "n" : SETS[lang].has(lang === "sql" ? word.toLowerCase() : word) ? "k" : ""; out += esc(code.slice(at, m.index)) + (c ? `<i class="${c}">${esc(m[0])}</i>` : esc(m[0])); at = m.index + m[0].length; }
  return out + esc(code.slice(at));
}
export function editor(box, { lang, value, label, onChange, onRun }) {
  box.innerHTML = `<div class="pr-nums" aria-hidden="true"></div><div class="pr-code"><pre aria-hidden="true"></pre><textarea spellcheck="false" autocapitalize="off" autocomplete="off" autocorrect="off" wrap="off" aria-label="${esc(label)}" aria-describedby="pr-keys"></textarea></div>`;
  const t = box.querySelector("textarea"), pre = box.querySelector("pre"), nums = box.querySelector(".pr-nums"), step = lang === "python" ? "    " : "  "; let free = false;
  const paint = () => { pre.innerHTML = colour(t.value, lang) + "\n"; const n = t.value.split("\n").length; nums.textContent = Array.from({ length: n }, (_, i) => i + 1).join("\n"); };
  const follow = () => { pre.style.transform = `translate(${-t.scrollLeft}px,${-t.scrollTop}px)`; nums.style.transform = `translateY(${-t.scrollTop}px)`; };
  const type = s => { t.setRangeText(s, t.selectionStart, t.selectionEnd, "end"); t.dispatchEvent(new Event("input")); };
  t.value = value; paint();
  t.addEventListener("input", () => { paint(); follow(); onChange(t.value); }); t.addEventListener("scroll", follow); t.addEventListener("blur", () => { free = false; });
  t.addEventListener("keydown", e => {
    if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) { e.preventDefault(); return onRun(); }
    if (e.key === "Escape") { free = true; return; }
    if (e.key === "Tab" && !free && !e.ctrlKey && !e.altKey) {
      e.preventDefault(); const a = t.value.lastIndexOf("\n", t.selectionStart - 1) + 1, z = t.selectionEnd, many = t.value.slice(t.selectionStart, z).includes("\n");
      if (!e.shiftKey && !many) return type(step);
      const old = t.value.slice(a, z), next = old.split("\n").map(l => e.shiftKey ? l.replace(new RegExp(`^ {1,${step.length}}`), "") : step + l).join("\n"); t.setRangeText(next, a, z, many ? "select" : "end"); t.dispatchEvent(new Event("input"));
    } else if (e.key === "Enter" && !e.isComposing) { const line = t.value.slice(t.value.lastIndexOf("\n", t.selectionStart - 1) + 1, t.selectionStart), pad = /^ */.exec(line)[0] + (/[:{([]\s*$/.test(line) && lang !== "sql" ? step : ""); if (pad) { e.preventDefault(); type("\n" + pad); } }
  });
  return { get value() { return t.value; }, set(v) { t.value = v; paint(); follow(); }, focus: () => t.focus() };
}
