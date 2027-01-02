// Reads Terraform code and works out the plan, without Terraform itself, a provider or a cloud account. Nothing is created and nothing runs.
// plan(text, vars) gives { resources, outputs, variables, locals }, or throws a Problem that says what's wrong and on which line.
// It knows the language (variables, locals, count, for_each, dynamic, for, functions), not each provider's own arguments.
export class Problem extends Error { constructor(message, line) { super(message); this.line = line; } }
export const UNKNOWN = Symbol("known after apply");
const MAX_STEPS = 200000, own = (o, k) => o != null && typeof o === "object" && Object.hasOwn(o, k);
const map = entries => { const o = Object.create(null); for (const [k, v] of entries) o[k] = v; return o; };

/* Words */
const OPS = ["...", "&&", "||", "==", "!=", "<=", ">=", "=>", "{", "}", "[", "]", "(", ")", "=", ",", ".", "?", ":", "+", "-", "*", "/", "%", "<", ">", "!"];
function words(s, line = 1) {
  const out = []; let i = 0;
  const add = (t, v, at = line) => out.push({ t, v, line: at });
  while (i < s.length) {
    const c = s[i];
    if (c === "\n") { add("nl"); line++; i++; }
    else if (/\s/.test(c)) i++;
    else if (c === "#" || s.startsWith("//", i)) { while (i < s.length && s[i] !== "\n") i++; }
    else if (s.startsWith("/*", i)) { const e = s.indexOf("*/", i + 2); if (e < 0) throw new Problem("This comment never ends. Close it with */.", line); line += s.slice(i, e).split("\n").length - 1; i = e + 2; }
    else if (c === '"') { const at = line, [parts, e] = quoted(s, i + 1, line); add("str", parts, at); i = e; }
    else if (s.startsWith("<<", i)) {
      const m = /^<<(-?)([A-Za-z_]\w*)[ \t]*\n/.exec(s.slice(i, i + 200)); if (!m) throw new Problem("Start a multi-line text with <<EOT and a new line.", line);
      const from = i + m[0].length, rows = s.slice(from).split("\n"), n = rows.findIndex(r => r.trim() === m[2]); if (n < 0) throw new Problem(`This text never ends. Put ${m[2]} on a line of its own.`, line);
      let body = rows.slice(0, n); if (m[1]) { const pad = Math.min(...body.filter(r => r.trim()).map(r => r.match(/^ */)[0].length), 99); body = body.map(r => r.slice(pad)); }
      add("str", parse(body.join("\n") + "\n", line + 1)); i = from + rows.slice(0, n).join("\n").length + (n ? 1 : 0) + rows[n].length; line += n + 1;
    }
    else if (/\d/.test(c)) { const m = /^\d+(\.\d+)?([eE][+-]?\d+)?/.exec(s.slice(i, i + 60))[0]; add("num", +m); i += m.length; }
    else if (/[A-Za-z_]/.test(c)) { const m = /^[A-Za-z_][\w-]*/.exec(s.slice(i, i + 300))[0]; add("id", m); i += m.length; }
    else { const o = OPS.find(o => s.startsWith(o, i)); if (!o) throw new Problem(`${JSON.stringify(c)} doesn't belong here.`, line); add(o); i += o.length; }
  }
  add("end"); return out;
}
// Text with ${…} in it: a list of plain strings and expressions.
function quoted(s, i, line) {
  let raw = "";
  for (let deep = 0; ; i++) {
    if (i >= s.length || (s[i] === "\n" && !deep)) throw new Problem('This text has no closing ".', line);
    if (!deep && s[i] === '"') return [parse(raw, line, true), i + 1];
    if (!deep && s[i] === "\\") { raw += s[i] + (s[++i] ?? ""); continue; }
    if (!deep && s.startsWith("$${", i)) { raw += "$${"; i += 2; continue; }
    if (!deep && s.startsWith("${", i)) { deep = 1; raw += "${"; i++; continue; }
    if (deep) { if (s[i] === '"') { const [, e] = quoted(s, i + 1, line); raw += s.slice(i, e); i = e - 1; continue; } if (s[i] === "{") deep++; if (s[i] === "}") deep--; }
    raw += s[i];
  }
}
function parse(raw, line, escapes) {
  const parts = []; let text = "";
  for (let i = 0; i < raw.length; i++) {
    if (escapes && raw[i] === "\\") { const c = raw[++i], e = { n: "\n", t: "\t", r: "\r", '"': '"', "\\": "\\" }[c]; if (e === undefined) throw new Problem(`\\${c ?? ""} isn't a known escape. For a real backslash, write \\\\.`, line); text += e; }
    else if (raw.startsWith("$${", i)) { text += "${"; i += 2; }
    else if (raw.startsWith("%{", i)) throw new Problem("%{ } directives aren't supported here. Use a for expression.", line);
    else if (raw.startsWith("${", i)) {
      let j = i + 2, deep = 1; for (; j < raw.length && deep; j++) { if (raw[j] === '"') { j = quoted(raw, j + 1, line)[1] - 1; continue; } if (raw[j] === "{") deep++; if (raw[j] === "}") deep--; }
      if (deep) throw new Problem("A ${ is never closed with }.", line);
      if (text) parts.push(text); text = "";
      const p = parser(words(raw.slice(i + 2, j - 1), line + raw.slice(0, i).split("\n").length - 1)); const e = p.expr(); p.done(); parts.push(e); i = j - 1;
    } else text += raw[i];
  }
  if (text || !parts.length) parts.push(text); return parts;
}

/* Grammar */
const LEVELS = [["||"], ["&&"], ["==", "!="], ["<", ">", "<=", ">="], ["+", "-"], ["*", "/", "%"]];
function parser(w) {
  let i = 0, inside = 0; // inside: in brackets, where a new line means nothing
  const skip = () => { while (w[i].t === "nl") i++; };
  const peek = () => { if (inside) skip(); return w[i]; };
  const next = () => { const x = peek(); if (x.t !== "end") i++; return x; };
  const show = x => x.t === "end" ? "the end of the code" : x.t === "nl" ? "a new line" : x.t === "id" || x.t === "num" ? `“${x.v}”` : x.t === "str" ? "a text" : `“${x.t}”`;
  const want = (t, why) => { const x = next(); if (x.t !== t) throw new Problem(`Expected ${why || `“${t}”`} but found ${show(x)}.`, x.line); return x; };
  const is = t => peek().t === t, word = v => peek().t === "id" && peek().v === v;
  const within = fn => { inside++; try { return fn(); } finally { inside--; } };
  const close = t => within(() => want(t)); // the bracket itself may be on a new line

  function expr() {
    const c = binary(0); if (!is("?")) return c;
    const { line } = next(); skip(); const a = expr(); skip(); want(":"); skip(); return { k: "if", c, a, b: expr(), line };
  }
  function binary(n) {
    if (n === LEVELS.length) return unary();
    let a = binary(n + 1);
    while (LEVELS[n].includes(peek().t)) { const o = next(); skip(); a = { k: "op", o: o.t, a, b: binary(n + 1), line: o.line }; }
    return a;
  }
  function unary() { if (is("!") || is("-")) { const o = next(); return { k: "un", o: o.t, a: unary(), line: o.line }; } return tail(atom()); }
  function tail(a) {
    for (;;) {
      if (is(".")) { const { line } = next(); if (is("*")) { next(); a = { k: "splat", a, path: path(), line }; continue; } const x = next(); if (x.t !== "id" && x.t !== "num") throw new Problem(`Expected a name after the dot but found ${show(x)}.`, x.line); a = { k: "get", a, key: { k: "lit", v: x.v }, dot: true, line }; }
      else if (is("[")) { const { line } = next(); if (within(() => is("*"))) { within(next); close("]"); a = { k: "splat", a, path: path(), line }; continue; } const key = within(expr); close("]"); a = { k: "get", a, key, line }; }
      else return a;
    }
  }
  function path() { let p = { k: "it" }; for (;;) { if (is(".")) { const { line } = next(); p = { k: "get", a: p, key: { k: "lit", v: want("id", "a name").v }, dot: true, line }; } else return p; } }
  function loop(end) {
    next(); const names = [want("id", "a name").v]; if (is(",")) { next(); names.push(want("id", "a name").v); }
    const x = next(); if (x.v !== "in") throw new Problem(`Expected “in” but found ${show(x)}.`, x.line);
    const of = expr(); want(":"); let key = null, val = expr(), group = false;
    if (end === "}") { want("=>"); key = val; val = expr(); if (is("...")) { next(); group = true; } }
    let only = null; if (word("if")) { next(); only = expr(); }
    return { k: "for", names, of, key, val, group, only, line: x.line };
  }
  function atom() {
    const x = next();
    if (x.t === "num") return { k: "lit", v: x.v };
    if (x.t === "str") return { k: "text", parts: x.v, line: x.line };
    if (x.t === "(") { const e = within(expr); close(")"); return e; }
    if (x.t === "[") { const e = within(() => { if (word("for")) return loop("]"); const all = []; while (!is("]")) { all.push(expr()); if (!is("]")) want(",", "a comma or ]"); } return { k: "list", all }; }); close("]"); return e; }
    if (x.t === "{") return object(x.line);
    if (x.t === "id") {
      if (["true", "false", "null"].includes(x.v)) return { k: "lit", v: { true: true, false: false, null: null }[x.v] };
      if (is("(")) { next(); const args = within(() => { const all = []; while (!is(")")) { all.push(expr()); if (is("...")) { next(); all.at(-1).spread = true; } if (!is(")")) want(",", "a comma or )"); } return all; }); close(")"); return { k: "call", f: x.v, args, line: x.line }; }
      return { k: "ref", v: x.v, line: x.line };
    }
    throw new Problem(`Expected a value but found ${show(x)}.`, x.line);
  }
  function object(line) {
    const was = inside; inside = 0;
    try {
      skip(); if (word("for") && w[i + 1].t === "id") { const e = within(() => loop("}")); close("}"); return e; }
      const all = [];
      while (!is("}")) {
        let key; if (is("(")) { next(); key = within(expr); close(")"); } else { const k = next(); if (k.t === "id" || k.t === "num") key = { k: "lit", v: String(k.v) }; else if (k.t === "str") key = { k: "text", parts: k.v, line: k.line }; else throw new Problem(`Expected a name or } but found ${show(k)}.`, k.line); }
        const e = next(); if (e.t !== "=" && e.t !== ":") throw new Problem(`Expected “=” but found ${show(e)}.`, e.line);
        skip(); all.push([key, expr()]);
        if (is(",")) next(); else if (!is("nl") && !is("}")) throw new Problem(`Expected a new line, a comma or } but found ${show(peek())}.`, peek().line); skip();
      }
      next(); return { k: "object", all, line };
    } finally { inside = was; }
  }
  function body(end) {
    const b = { attrs: Object.create(null), blocks: [] };
    for (;;) {
      skip(); const x = next(); if (x.t === end) return b;
      if (x.t !== "id") throw new Problem(end === "}" && x.t === "end" ? "A block is never closed. A } is missing." : `Expected a name but found ${show(x)}.`, x.line);
      if (is("=")) { next(); if (own(b.attrs, x.v)) throw new Problem(`${x.v} is set twice in the same block.`, x.line); b.attrs[x.v] = { e: expr(), line: x.line }; if (!is("nl") && !is("end") && !is("}")) throw new Problem(`Expected a new line but found ${show(peek())}.`, peek().line); }
      else {
        const labels = []; while (is("str") || is("id")) { const l = next(); labels.push(l.t === "id" ? l.v : l.v.join("")); }
        want("{", "“=” or “{”"); b.blocks.push({ type: x.v, labels, line: x.line, ...body("}") });
      }
    }
  }
  return { expr, body, done() { skip(); if (w[i].t !== "end") throw new Problem(`${show(w[i])} doesn't belong here.`, w[i].line); } };
}

/* Values */
// Every value looked at counts, so that code can't keep the page busy.
let steps = 0;
const tick = () => { if (++steps > MAX_STEPS) throw new Problem("This takes too many steps to work out."); return true; };
const kind = v => v === UNKNOWN ? "a value known after apply" : v === null ? "null" : Array.isArray(v) ? "a list" : typeof v === "object" ? "a map" : { string: "a text", number: "a number", boolean: "true or false" }[typeof v];
const same = (a, b) => tick() && (a === b || (a && b && typeof a === "object" && typeof b === "object" && Array.isArray(a) === Array.isArray(b) && Object.keys(a).length === Object.keys(b).length && Object.keys(a).every(k => own(b, k) && same(a[k], b[k]))));
const has = v => tick() && (v === UNKNOWN || (v && typeof v === "object" && Object.values(v).some(has)));
const str = (v, line) => { if (v === null || typeof v === "object") throw new Problem(`${kind(v)[0].toUpperCase() + kind(v).slice(1)} can't be put into a text.`, line); return String(v); };
const plain = v => tick() && v === UNKNOWN ? null : Array.isArray(v) ? v.map(plain) : v && typeof v === "object" ? Object.fromEntries(Object.keys(v).sort().map(k => [k, plain(v[k])])) : v;
const uniq = l => l.filter((x, i) => l.findIndex(y => same(x, y)) === i), byText = l => [...l].sort((a, b) => a < b ? -1 : a > b ? 1 : 0);
const F = {
  length: v => typeof v === "string" ? v.length : Object.keys(v).length, upper: s => s.toUpperCase(), lower: s => s.toLowerCase(), title: s => s.replace(/\b[a-z]/g, c => c.toUpperCase()), trimspace: s => s.trim(),
  trimprefix: (s, p) => s.startsWith(p) ? s.slice(p.length) : s, trimsuffix: (s, p) => p && s.endsWith(p) ? s.slice(0, -p.length) : s,
  replace: (s, a, b) => s.replaceAll(a, () => b), split: (sep, s) => s.split(sep), join: (sep, l) => l.map(x => str(x)).join(sep), substr: (s, a, n) => s.substr(a, n < 0 ? undefined : n), startswith: (s, p) => s.startsWith(p), endswith: (s, p) => s.endsWith(p), strcontains: (s, p) => s.includes(p),
  format: (f, ...a) => f.replace(/%(0?)(\d*)([sdvq%])/g, (_, z, n, t) => t === "%" ? "%" : (t === "q" ? JSON.stringify(a.shift()) : str(a.shift() ?? null)).padStart(Math.min(+n || 0, 200), z || " ")),
  concat: (...l) => l.flat(1), contains: (l, v) => l.some(x => same(x, v)), distinct: uniq, flatten: l => l.flat(20), compact: l => l.filter(x => x !== null && x !== ""), sort: byText, reverse: l => [...l].reverse(), element: (l, n) => l[n % l.length], index: (l, v) => { const i = l.findIndex(x => same(x, v)); if (i < 0) throw new Error("the value isn't in the list"); return i; }, slice: (l, a, b) => l.slice(a, b),
  range: (...a) => { const [from, to, by = 1] = a.length === 1 ? [0, a[0]] : a; if (!by || Math.abs((to - from) / by) > 1024) throw new Error("it can give at most 1024 numbers"); const o = []; for (let i = from; by > 0 ? i < to : i > to; i += by) o.push(i); return o; },
  keys: m => byText(Object.keys(m)), values: m => byText(Object.keys(m)).map(k => m[k]), merge: (...m) => map(m.filter(Boolean).flatMap(Object.entries)), lookup: (m, k, d) => { if (own(m, k)) return m[k]; if (d === undefined) throw new Error(`there's no ${k} in the map`); return d; }, zipmap: (k, v) => map(k.map((x, i) => [x, v[i]])),
  toset: l => byText(uniq(Array.isArray(l) ? l : Object.values(l))), tolist: l => [...l], tomap: m => m, tostring: v => str(v), tonumber: v => { if (v === "" || Number.isNaN(+v)) throw new Error("that isn't a number"); return +v; }, tobool: v => v === true || v === "true",
  coalesce: (...a) => a.find(x => x !== null && x !== ""), max: Math.max, min: Math.min, sum: l => l.reduce((a, b) => a + b, 0), abs: Math.abs, ceil: Math.ceil, floor: Math.floor, jsonencode: v => JSON.stringify(plain(v)), alltrue: l => l.every(x => x === true), anytrue: l => l.includes(true),
  cidrsubnet: (p, bits, n) => { const m = /^(\d+)\.(\d+)\.(\d+)\.(\d+)\/(\d+)$/.exec(p); if (!m || +m[5] + bits > 32) throw new Error("that range can't be split so"); const size = +m[5] + bits, ip = m.slice(1, 5).reduce((a, b) => a * 256 + +b, 0) + n * 2 ** (32 - size); return [24, 16, 8, 0].map(s => Math.floor(ip / 2 ** s) % 256).join(".") + "/" + size; },
};
const CLOSED = ["file", "fileexists", "fileset", "filebase64", "filemd5", "filesha256", "templatefile", "pathexpand", "abspath"];
const TYPES = { string: v => typeof v === "object" ? undefined : String(v), number: v => v !== "" && !Number.isNaN(+v) && typeof v !== "object" ? +v : undefined, bool: v => v === true || v === "true" ? true : v === false || v === "false" ? false : undefined };
function typed(t, v, name, line) {
  if (v === null || v === UNKNOWN || !t) return v;
  const f = t.k === "ref" ? t.v : t.k === "call" ? t.f : "any", no = () => { throw new Problem(`${name} should be ${f === "bool" ? "true or false" : `a ${f}`}, but it's ${kind(v)}.`, line); };
  if (TYPES[f]) { const r = TYPES[f](v); return r === undefined ? no() : r; }
  if (["list", "set", "tuple"].includes(f)) { if (!Array.isArray(v)) no(); const l = v.map((x, i) => typed(f === "tuple" ? null : t.args?.[0], x, `${name}[${i}]`, line)); return f === "set" ? F.toset(l) : l; }
  if (f === "map") { if (Array.isArray(v) || typeof v !== "object") no(); return map(Object.entries(v).map(([k, x]) => [k, typed(t.args?.[0], x, `${name}["${k}"]`, line)])); }
  if (f === "object") {
    if (Array.isArray(v) || typeof v !== "object") no();
    return map((t.args?.[0]?.all || []).map(([k, x]) => { const key = k.v, opt = x.k === "call" && x.f === "optional", inner = opt ? x.args[0] : x; if (own(v, key)) return [key, typed(inner, v[key], `${name}.${key}`, line)]; if (!opt) throw new Problem(`${name} needs ${key}.`, line); return [key, x.args[1]?.k === "lit" ? x.args[1].v : x.args[1]?.k === "text" ? x.args[1].parts.join("") : null]; }));
  }
  return v;
}

/* The plan */
const META = ["count", "for_each", "depends_on", "provider"], TOP = ["terraform", "provider", "variable", "locals", "resource", "data", "output"];
export function plan(text, given = {}) {
  try { return work(text, given); } catch (e) { if (e instanceof RangeError) throw new Problem("This code is nested too deeply."); throw e; }
}
function work(text, given) {
  if (text.length > 100000) throw new Problem("This code is too long.");
  const p = parser(words(text.replaceAll("\r\n", "\n"))), root = p.body("end"); steps = 0;
  for (const [k, a] of Object.entries(root.attrs)) throw new Problem(`${k} = … can't stand on its own. Put it inside a block.`, a.line);
  const vars = Object.create(null), locals = Object.create(null), res = Object.create(null), outs = [];
  const put = (o, k, v, what) => { if (own(o, k)) throw new Problem(`There are two ${what} named ${k}.`, v.line); o[k] = v; };
  for (const b of root.blocks) {
    if (!TOP.includes(b.type)) throw new Problem(b.type === "module" ? "Modules aren't supported here yet." : `There's no block called ${b.type}.`, b.line);
    const need = { variable: 1, output: 1, provider: 1, resource: 2, data: 2 }[b.type] || 0; if (b.labels.length !== need) throw new Problem(`${b.type} needs ${need ? `${need} name${need > 1 ? "s" : ""} in quotes` : "no name"} before the {.`, b.line);
    if (b.type === "variable") put(vars, b.labels[0], b, "variables");
    if (b.type === "locals") for (const [k, a] of Object.entries(b.attrs)) put(locals, k, a, "locals");
    if (b.type === "output") { if (outs.some(o => o.labels[0] === b.labels[0])) throw new Problem(`There are two outputs named ${b.labels[0]}.`, b.line); outs.push(b); }
    if (b.type === "data" && b.labels[0] === "external") throw new Problem("data \"external\" runs a program, so it isn't allowed here.", b.line);
    if (b.type === "resource" || b.type === "data") put(res, (b.type === "data" ? "data." : "") + b.labels.join("."), b, "resources");
  }
  for (const k of Object.keys(given)) if (!own(vars, k)) throw new Problem(`This test sets the variable ${k}, but the code doesn't declare it.`);

  const busy = new Set(), done = new Map(), made = []; let deps = null;
  const once = (id, line, fn) => { if (done.has(id)) return done.get(id); if (busy.has(id)) throw new Problem(`${id} depends on itself.`, line); busy.add(id); const v = fn(); busy.delete(id); done.set(id, v); return v; };
  const variable = (n, line) => { if (!own(vars, n)) throw new Problem(`There's no variable named ${n}. Declare it with variable "${n}" { }.`, line); return once("var." + n, line, () => {
    const b = vars[n], t = b.attrs.type?.e; let v;
    if (own(given, n)) v = given[n]; else if (b.attrs.default) v = ev(b.attrs.default.e, {}); else throw new Problem(`The variable ${n} has no value and no default.`, b.line);
    v = typed(t, v, `var.${n}`, b.line); done.set("var." + n, v);
    for (const c of b.blocks.filter(x => x.type === "validation")) { if (!c.attrs.condition) throw new Problem("A validation needs a condition.", c.line); if (ev(c.attrs.condition.e, {}) !== true) { const e = new Problem(c.attrs.error_message ? String(ev(c.attrs.error_message.e, {})) : `${n} isn't valid.`, c.line); e.refused = n; throw e; } }
    return v; }); };
  const local = (n, line) => { if (!own(locals, n)) throw new Problem(`There's no local named ${n}.`, line); return once("local." + n, line, () => ev(locals[n].e, {})); };

  // A resource as other code sees it: one object, a list with count, or a map with for_each.
  const resource = (id, line) => { deps?.add(id); return once(id, line, () => {
    const b = res[id], was = deps; deps = new Set();
    if (b.attrs.count && b.attrs.for_each) throw new Problem("Use count or for_each, not both.", b.line);
    for (const x of b.blocks) if (["provisioner", "connection"].includes(x.type)) throw new Problem(`${x.type} runs commands on a machine, so it isn't allowed here.`, x.line);
    const one = (key, scope) => { const values = fill(b, scope, true), r = { address: id + (key === undefined ? "" : `[${JSON.stringify(key)}]`), type: b.labels[0], name: b.labels[1], key, data: b.type === "data", values, line: b.line, deps }; made.push(r); return values; };
    let out;
    if (b.attrs.count) { const n = ev(b.attrs.count.e, {}); if (!Number.isInteger(n) || n < 0) throw new Problem("count must be a whole number known before apply.", b.attrs.count.line); if (n > 200) throw new Problem("count can be 200 at most here.", b.attrs.count.line); out = Array.from({ length: n }, (_, i) => one(i, { count: map([["index", i]]) })); }
    else if (b.attrs.for_each) { const e = b.attrs.for_each, v = ev(e.e, {}); if (has(v) || v === null || typeof v !== "object") throw new Problem("for_each needs a map or a set known before apply.", e.line); const list = Array.isArray(v); if (list && !isSet(e.e)) throw new Problem("for_each takes a map or a set. Wrap a list in toset( ).", e.line); if (list && v.some(x => typeof x !== "string")) throw new Problem("A set for for_each can only hold texts.", e.line);
      const all = list ? v.map(x => [x, x]) : byText(Object.keys(v)).map(k => [k, v[k]]); if (all.length > 200) throw new Problem("for_each can make 200 at most here.", e.line); out = map(all.map(([k, x]) => [k, one(k, { each: map([["key", k], ["value", x]]) })])); }
    else out = one(undefined, {});
    if (b.attrs.depends_on) { const l = b.attrs.depends_on.e; if (l.k !== "list") throw new Problem("depends_on needs a list, like [aws_s3_bucket.a].", b.attrs.depends_on.line); for (const e of l.all) ev(e, {}); }
    deps = was; return out; }); };
  const isSet = e => (e.k === "call" && ["toset", "setunion"].includes(e.f)) || (e.k === "get" && e.a.k === "ref" && e.a.v === "var" && ((vars[e.key.v]?.attrs.type?.e || {}).f === "set")) || (e.k === "get" && e.a.k === "ref" && e.a.v === "local" && own(locals, e.key.v) && isSet(locals[e.key.v].e)) || (e.k === "if" && isSet(e.a) && isSet(e.b));

  function fill(b, scope, top) {
    const o = Object.create(null);
    for (const [k, a] of Object.entries(b.attrs)) { if (top && META.includes(k)) continue; const v = ev(a.e, scope); if (v !== null) o[k] = v; }
    for (const x of b.blocks) {
      if (top && x.type === "lifecycle") continue;
      if (x.type === "dynamic") {
        const name = x.labels[0], inner = x.blocks.find(c => c.type === "content"), it = x.attrs.iterator?.e.v || name; if (!name || !inner || !x.attrs.for_each) throw new Problem("A dynamic block needs a name, a for_each and a content block.", x.line);
        const v = ev(x.attrs.for_each.e, scope); if (v === null || typeof v !== "object") throw new Problem("This for_each needs a list or a map.", x.line);
        for (const [k, item] of Object.entries(v)) (o[name] ??= []).push(fill(inner, { ...scope, [it]: map([["key", Array.isArray(v) ? +k : k], ["value", item]]) }));
      } else (o[x.type] ??= []).push(fill(x, scope));
    }
    return o;
  }
  function ref(e, scope) {
    if (own(scope, e.v)) return scope[e.v];
    if (["count", "each"].includes(e.v)) throw new Problem(`${e.v} only works in a resource that uses ${e.v === "each" ? "for_each" : "count"}.`, e.line);
    throw new Problem(`${e.v} doesn't stand for anything here. For a text, put it in quotes.`, e.line);
  }
  function get(e, scope) {
    // var.x, local.x, aws_s3_bucket.x and data.aws_ami.x are read by their whole name.
    if (e.dot && e.a.k === "ref" && !own(scope, e.a.v)) {
      const n = String(e.key.v); if (e.a.v === "var") return variable(n, e.line); if (e.a.v === "local") return local(n, e.line);
      if (e.a.v === "path" || e.a.v === "terraform") return UNKNOWN;
      if (own(res, `${e.a.v}.${n}`)) return resource(`${e.a.v}.${n}`, e.line);
      if (e.a.v === "data") return { [WAIT]: n };
      if (!["count", "each"].includes(e.a.v)) throw new Problem(e.a.v.includes("_") ? `There's no resource ${e.a.v}.${n}. Check both names.` : `${e.a.v}.${n} doesn't stand for anything here.`, e.line);
    }
    const a = ev(e.a, scope), k = ev(e.key, scope);
    if (a && a[WAIT]) { const id = `data.${a[WAIT]}.${k}`; if (!own(res, id)) throw new Problem(`There's no data source ${a[WAIT]}.${k}.`, e.line); return resource(id, e.line); }
    if (a === UNKNOWN || k === UNKNOWN) return UNKNOWN;
    if (a === null || typeof a !== "object") throw new Problem(`${kind(a)[0].toUpperCase() + kind(a).slice(1)} has nothing named ${String(k)}.`, e.line);
    if (own(a, k) && !(Array.isArray(a) && k === "length")) return a[k];
    if (Array.isArray(a)) throw new Problem(typeof k === "number" ? `The list has ${a.length} item${a.length === 1 ? "" : "s"}, so there's no [${k}].` : `This is a list. Pick one with [0], or all with [*].`, e.line);
    if (made.some(r => r.values === a)) return UNKNOWN; // an attribute the provider fills in, such as id or arn
    throw new Problem(`There's no ${String(k)} in this map.`, e.line);
  }
  function ev(e, scope) {
    tick();
    switch (e.k) {
      case "lit": return e.v;
      case "it": return scope["*"];
      case "ref": return ref(e, scope);
      case "get": return get(e, scope);
      case "text": { if (e.parts.length === 1) return typeof e.parts[0] === "string" ? e.parts[0] : ev(e.parts[0], scope); const all = e.parts.map(x => typeof x === "string" ? x : ev(x, scope)); if (all.includes(UNKNOWN)) return UNKNOWN; const t = all.map(x => str(x, e.line)).join(""); if (t.length > 100000) throw new Problem("This text gets too long.", e.line); return t; }
      case "list": return e.all.map(x => ev(x, scope));
      case "object": return map(e.all.map(([k, v]) => [str(ev(k, scope), e.line), ev(v, scope)]));
      case "un": { const v = ev(e.a, scope); if (v === UNKNOWN) return v; if (typeof v !== (e.o === "!" ? "boolean" : "number")) throw new Problem(`${e.o} doesn't work on ${kind(v)}.`, e.line); return e.o === "!" ? !v : -v; }
      case "if": { const c = ev(e.c, scope); if (c === UNKNOWN) return c; if (typeof c !== "boolean") throw new Problem("The part before ? must be true or false.", e.line); return ev(c ? e.a : e.b, scope); }
      case "splat": { const a = ev(e.a, scope); if (a === UNKNOWN) return a; if (a && !Array.isArray(a) && typeof a === "object" && !made.some(r => r.values === a)) throw new Problem("[*] works on lists. For a map, use a for expression or values( ).", e.line); return (a === null ? [] : Array.isArray(a) ? a : [a]).map(x => ev(e.path, { ...scope, "*": x })); }
      case "op": {
        const a = ev(e.a, scope); if (e.o === "&&" && a === false) return false; if (e.o === "||" && a === true) return true;
        const b = ev(e.b, scope); if (a === UNKNOWN || b === UNKNOWN) return UNKNOWN;
        if (e.o === "==") return !!same(a, b); if (e.o === "!=") return !same(a, b);
        const t = ["&&", "||"].includes(e.o) ? "boolean" : "number", bad = [a, b].find(x => typeof x !== t); if (bad !== undefined) throw new Problem(`${e.o} doesn't work on ${kind(bad)}.${e.o === "+" && typeof bad === "string" ? ' To join texts, write "${a}${b}".' : ""}`, e.line);
        if ((e.o === "/" || e.o === "%") && b === 0) throw new Problem("This divides by zero.", e.line);
        return { "&&": () => a && b, "||": () => a || b, "<": () => a < b, ">": () => a > b, "<=": () => a <= b, ">=": () => a >= b, "+": () => a + b, "-": () => a - b, "*": () => a * b, "/": () => a / b, "%": () => a % b }[e.o]();
      }
      case "for": {
        const v = ev(e.of, scope); if (v === UNKNOWN) return v; if (v === null || typeof v !== "object") throw new Problem(`for needs a list or a map, not ${kind(v)}.`, e.line);
        const list = Array.isArray(v), out = [];
        for (const k of list ? v.keys() : byText(Object.keys(v))) { const s = { ...scope, ...(e.names[1] ? { [e.names[0]]: k, [e.names[1]]: v[k] } : { [e.names[0]]: v[k] }) }; if (e.only && ev(e.only, s) !== true) continue; out.push(e.key ? [str(ev(e.key, s), e.line), ev(e.val, s)] : ev(e.val, s)); }
        if (!e.key) return out; const o = Object.create(null);
        for (const [k, x] of out) if (e.group) (o[k] ??= []).push(x); else { if (own(o, k)) throw new Problem(`Two items get the same key, ${k}.`, e.line); o[k] = x; }
        return o;
      }
      case "call": {
        if (CLOSED.includes(e.f)) throw new Problem(`${e.f}( ) reads files, so it isn't allowed here.`, e.line);
        if (e.f === "try" || e.f === "can") { for (const a of e.args) try { const v = ev(a, scope); return e.f === "can" ? true : v; } catch (x) { if (!(x instanceof Problem) || steps > MAX_STEPS) throw x; } if (e.f === "can") return false; throw new Problem("try( ) found no value that works.", e.line); }
        if (!own(F, e.f)) throw new Problem(`The function ${e.f}( ) doesn't exist, or isn't supported here.`, e.line);
        const args = e.args.flatMap(a => { const v = ev(a, scope); return a.spread ? v : [v]; }); if (args.some(a => a === UNKNOWN || (e.f !== "length" && e.f !== "merge" && e.f !== "concat" && has(a)))) return UNKNOWN;
        try { const v = F[e.f](...args); if (v === undefined || Number.isNaN(v)) throw new Error("check what you gave it"); if ((Array.isArray(v) || typeof v === "string") && v.length > 100000) throw new Problem("This value gets too big.", e.line); return v; } catch (x) { if (x instanceof Problem || x instanceof RangeError) throw x; throw new Problem(`${e.f}( ) didn't work: ${x instanceof TypeError ? "it was given the wrong kind of value" : x.message}.`, e.line); }
      }
    }
  }
  for (const n of Object.keys(vars)) variable(n, vars[n].line);
  for (const n of Object.keys(locals)) local(n, locals[n].line);
  for (const id of Object.keys(res)) resource(id, res[id].line);
  const outputs = Object.create(null); for (const b of outs) { if (!b.attrs.value) throw new Problem(`The output ${b.labels[0]} needs a value.`, b.line); outputs[b.labels[0]] = { value: ev(b.attrs.value.e, {}), sensitive: b.attrs.sensitive ? ev(b.attrs.sensitive.e, {}) === true : false }; }
  const settings = root.blocks.filter(b => ["terraform", "provider"].includes(b.type)).map(b => ({ type: b.type, name: b.labels[0], ...fill(b, {}) }));
  return { resources: made.map(r => ({ ...r, deps: [...r.deps].filter(d => !d.startsWith(r.address)) })), outputs, settings, lifecycle: Object.fromEntries(Object.entries(res).map(([id, b]) => [id, b.blocks.filter(x => x.type === "lifecycle").map(x => Object.fromEntries(Object.entries(x.attrs).map(([k, a]) => [k, a.e.k === "lit" ? a.e.v : true])))[0] || {}])) };
}
const WAIT = Symbol("data");

/* The plan as Terraform would print it */
function value(v, pad) {
  tick();
  if (v === UNKNOWN) return "(known after apply)"; if (typeof v === "string") return JSON.stringify(v); if (v === null || typeof v !== "object") return String(v);
  const list = Array.isArray(v), all = Object.entries(v); if (!all.length) return list ? "[]" : "{}";
  return (list ? "[" : "{") + "\n" + all.map(([k, x]) => `${pad}    + ${list ? "" : (/^[\w-]+$/.test(k) ? k : JSON.stringify(k)) + " = "}${value(x, pad + "    ")}${list ? "," : ""}`).join("\n") + `\n${pad}  ${list ? "]" : "}"}`;
}
export function print(p) {
  steps = 0;
  const add = p.resources.filter(r => !r.data), out = [];
  for (const r of add) out.push(`  # ${r.address} will be created\n  + resource "${r.type}" "${r.name}" {\n${Object.entries(r.values).map(([k, v]) => `      + ${k} = ${value(v, "      ")}`).join("\n")}\n    }\n`);
  out.push(add.length ? `Plan: ${add.length} to add, 0 to change, 0 to destroy.` : "No changes. There are no resources in this code.");
  const o = Object.entries(p.outputs); if (o.length) out.push(`\nChanges to Outputs:\n${o.map(([k, v]) => `  + ${k} = ${v.sensitive ? "(sensitive value)" : value(v.value, "  ")}`).join("\n")}`);
  return out.join("\n");
}
