// What the reader sees after Run or Submit. Everything that comes out of their code is made safe with esc before it goes into the page.
import { btn, icon } from "../icons.js";
import { esc } from "../text.js";
const SHOWN = 50, cut = t => t.length > 8000 ? t.slice(0, 8000) + "\n… and more" : t;
const block = (name, text, cls = "") => `<div class="pr-io ${cls}"><b>${name}</b><pre>${esc(cut(String(text)))}</pre></div>`;
const grid = r => `<div class="pr-grid"><table><thead><tr>${r.cols.map(c => `<th>${esc(c)}</th>`).join("")}</tr></thead><tbody>${r.rows.slice(0, SHOWN).map(x => `<tr>${x.map(v => v === null ? '<td class="nil">NULL</td>' : `<td>${esc(v)}</td>`).join("")}</tr>`).join("")}</tbody></table></div><p class="pr-n">${r.rows.length}${r.more ? " or more" : ""} row${r.rows.length === 1 && !r.more ? "" : "s"}${r.rows.length > SHOWN ? `, the first ${SHOWN} shown` : ""}</p>`;
const table = (name, r, cls) => `<div class="pr-io ${cls || ""}"><b>${name}</b>${grid(r)}</div>`;

const DETAIL = {
  sql: t => t.error ? block("Error", t.error, "bad") : t.ok ? table("Your result", t.got) : `<div class="pr-two">${table("Your result", t.got, "bad")}${table("Expected", t.want)}</div>`,
  python: t => `${block("Called with", t.args)}${t.error ? block("Error", t.error, "bad") : block("Your result", t.got, t.ok ? "" : "bad")}${t.ok ? "" : block("Expected", t.want)}${t.out ? block("Printed", t.out) : ""}`,
  terraform: t => t.error ? block("Error", t.error, "bad") : "",
};
export function showRun(q, r, all, next) {
  if (r.error) return `<div class="pr-sum bad">${icon("close", 22)}<b>It didn't run</b></div>${block("Error", r.error, "bad")}${r.out ? block("Printed", r.out) : ""}`;
  if (q.free) return q.lang === "sql" ? r.tables.length ? r.tables.map(t => `<div class="pr-io">${grid(t)}</div>`).join("") : `<p class="pr-n">Done. Nothing was selected.</p>` : q.lang === "python" ? r.out ? block("Printed", r.out) : `<p class="pr-n">Done. Nothing was printed.</p>` : block("The plan", r.text);
  const good = r.tests.filter(t => t.ok).length, n = r.tests.length, first = r.tests.findIndex(t => !t.ok);
  return `<div class="pr-sum ${good === n ? "good" : "bad"}">${icon(good === n ? "check" : "close", 22)}<b>${good === n ? all ? "Solved. All test cases passed" : "These test cases pass" : `${good} of ${n} test cases passed`}</b>${good === n ? all ? next : `<span>Submit runs all of them.</span>` : ""}</div>
<div class="pr-tests">${r.tests.map((t, i) => { const inside = DETAIL[q.lang](t), head = `${icon(t.ok ? "check" : "close", 16)}<span>${esc(t.name || `Test case ${i + 1}`)}${t.vars ? ` <small>${esc(Object.entries(t.vars).map(([k, v]) => `${k} = ${JSON.stringify(v)}`).join(", "))}</small>` : ""}</span>`, cls = t.ok ? "good" : "bad"; return inside ? `<details class="${cls}"${i === (first < 0 ? 0 : first) ? " open" : ""}><summary>${head}</summary>${inside}</details>` : `<p class="${cls}">${head}</p>`; }).join("")}</div>${r.text ? `<details class="pr-plan"><summary><span>The plan</span></summary><pre>${esc(cut(r.text))}</pre></details>` : ""}`;
}
