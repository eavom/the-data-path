// The code of the worker that runs a reader's SQL and Python. run.js turns it into text and starts it inside the sealed frame, so it can't use anything from outside this function.
export function box() {
  const post = self.postMessage.bind(self), text = b => new TextDecoder().decode(b), load = src => importScripts(URL.createObjectURL(new Blob([src], { type: "text/javascript" })));
  const MAX_ROWS = 5000; let run;

  async function sql(files) {
    load(text(files["sql-wasm.js"])); const SQL = await self.initSqlJs({ wasmBinary: files["sql-wasm.wasm"] });
    const bare = s => s.replace(/'(?:[^']|'')*'|"(?:[^"]|"")*"|--[^\n]*|\/\*[\s\S]*?\*\//g, " ");
    function check(code, free) {
      const no = /\b(attach|detach|pragma|vacuum|load_extension|writefile|readfile)\b/i.exec(bare(code)); if (no) throw new Error(`${no[1].toUpperCase()} isn't allowed here.`);
      if (!free && !/^[\s(]*(select|with|values)\b/i.test(bare(code))) throw new Error("Write one query that starts with SELECT or WITH. Changing or dropping tables isn't allowed in a question.");
      if (!free && bare(code).replace(/[\s;]+$/, "").includes(";")) throw new Error("Only one statement is allowed. Remove everything after the first ;");
    }
    const make = tables => { const db = new SQL.Database(); for (const [n, [cols, rows]] of Object.entries(tables)) { db.run(`CREATE TABLE ${n} (${cols.join(", ")})`); const s = db.prepare(`INSERT INTO ${n} VALUES (${cols.map(() => "?").join(",")})`); for (const r of rows) s.run(r); s.free(); } return db; };
    function all(db, code) { const out = []; for (const s of db.iterateStatements(code)) { const cols = s.getColumnNames(), rows = []; let more = false; while (s.step()) { if (rows.length >= MAX_ROWS) { more = true; break; } rows.push(s.get().map(v => v instanceof Uint8Array ? "(binary)" : typeof v === "string" && v.length > 5000 ? v.slice(0, 5000) + "…" : v)); } if (cols.length) out.push({ cols, rows, more }); if (out.length > 20) break; } return out; }
    const key = v => typeof v === "number" ? String(Math.round(v * 1e6) / 1e6) : JSON.stringify(v), flat = (r, order) => { const l = r.rows.map(x => x.map(key).join("\u0001")); return (order ? l : l.sort()).join("\u0002"); };
    return ({ code, tests, answer, order, free }) => {
      check(code, free);
      return tests.map(tables => { const db = make(tables); try { const got = all(db, code); if (free) return { tables: got }; const r = got[0]; if (!r) throw new Error("There's no query yet."); const other = make(tables), want = all(other, answer)[0]; other.close(); return { ok: !r.more && r.cols.length === want.cols.length && flat(r, order) === flat(want, order), got: r, want }; } catch (e) { return { ok: false, error: e.message }; } finally { db.close(); } });
    };
  }

  const PY = String.raw`
import ast, io, json, sys, traceback, copy
from contextlib import redirect_stdout, redirect_stderr
MODULES = set("abc bisect calendar collections contextlib copy csv dataclasses datetime decimal enum fractions functools hashlib heapq io itertools json math operator random re statistics string textwrap time typing uuid zlib base64 unicodedata".split())
CALLS = set("eval exec compile __import__ open input breakpoint globals locals vars exit quit help".split())
INSIDE = set("__globals__ __builtins__ __subclasses__ __code__ __bases__ __mro__ __loader__ __spec__ __closure__ f_globals f_builtins f_back gi_frame tb_frame".split())
class Out(io.StringIO):
    def write(self, s):
        if self.tell() + len(s) > 20000: raise RuntimeError("This prints too much. Print less.")
        return super().write(s)
def guard(tree):
    for n in ast.walk(tree):
        no = None
        if isinstance(n, ast.Import): no = next((a.name for a in n.names if a.name.split(".")[0] not in MODULES), None)
        elif isinstance(n, ast.ImportFrom): no = n.module if (n.module or "").split(".")[0] not in MODULES else None
        elif isinstance(n, ast.Name) and (n.id in CALLS or n.id in INSIDE): return f"Line {n.lineno}: {n.id} isn't allowed here."
        elif isinstance(n, ast.Attribute) and n.attr in INSIDE: return f"Line {n.lineno}: {n.attr} isn't allowed here."
        if no: return f"Line {n.lineno}: import {no} isn't allowed here. You can use {', '.join(sorted(MODULES)[:14])} and other modules for working with data."
def wrong(e):
    if isinstance(e, SyntaxError): return f"Line {e.lineno}: {e.msg}"
    lines = [f.lineno for f in traceback.extract_tb(e.__traceback__) if f.filename == "<your code>"]
    return (f"Line {lines[-1]}: " if lines else "") + type(e).__name__ + (f": {e}" if str(e) else "")
def plain(v):
    if isinstance(v, (list, tuple)): return [plain(x) for x in v]
    if isinstance(v, dict): return {(k if isinstance(k, str) else repr(k)): plain(x) for k, x in v.items()}
    return v
def show(v):
    try: t = repr(v)
    except Exception as e: t = "(can't be shown)"
    return t if len(t) < 2000 else t[:2000] + "…"
def work(job):
    job = json.loads(job); code = job["code"]
    try: tree = ast.parse(code, "<your code>")
    except (SyntaxError, ValueError, RecursionError, MemoryError) as e: return json.dumps({"error": wrong(e)})
    no = guard(tree)
    if no: return json.dumps({"error": no})
    out = Out(); space = {"__name__": "__main__"}
    try:
        with redirect_stdout(out), redirect_stderr(out): exec(compile(tree, "<your code>", "exec"), space)
    except BaseException as e: return json.dumps({"error": wrong(e), "out": out.getvalue()})
    if job.get("free"): return json.dumps({"out": out.getvalue()})
    fn = space.get(job["fn"])
    if not callable(fn): return json.dumps({"error": f"There's no function called {job['fn']}."})
    results = []
    for args, want in job["tests"]:
        args = [eval(a["py"]) if isinstance(a, dict) and set(a) == {"py"} else a for a in args]
        out = Out(); r = {"args": ", ".join(show(a) if len(show(a)) < 400 else show(a)[:200] + "…" for a in args), "want": show(want)}
        try:
            with redirect_stdout(out), redirect_stderr(out): got = fn(*copy.deepcopy(args))
            r["got"] = show(got); r["ok"] = bool(type(plain(got)) == type(want) and plain(got) == want)
        except BaseException as e: r["ok"] = False; r["error"] = wrong(e)
        r["out"] = out.getvalue(); results.append(r)
    return json.dumps({"results": results})
work
`;
  async function python(files) {
    const T = { wasm: "application/wasm" }; self.fetch = async u => { const n = String(u.url || u).split("/").pop(); if (!files[n]) throw new Error("There's no network here."); return new Response(files[n], { headers: { "content-type": T[n.split(".").pop()] || "application/octet-stream" } }); };
    load(text(files["pyodide.asm.mjs"]).replace(/import\.meta\.url/g, '"https://sealed.invalid/pyodide.asm.mjs"').replace(/export default (\w+);?\s*$/, "self.__asm=$1;")); load(text(files["pyodide.js"]));
    // jsglobals: Python sees an empty object where it would find the browser.
    const py = await self.loadPyodide({ indexURL: "https://sealed.invalid/", jsglobals: Object.create(null), createPyodideModule: self.__asm, env: { HOME: "/home/reader" } });
    const work = py.runPython(PY); self.fetch = () => Promise.reject(new Error("There's no network here."));
    return job => JSON.parse(work(JSON.stringify(job)));
  }

  self.onmessage = async e => {
    const { id, start, files, job } = e.data;
    try { if (start) { run = await { sql, python }[start](files); post({ id, done: true }); } else post({ id, done: run(job) }); }
    catch (x) { post({ id, error: String(x?.message || x).slice(0, 2000) }); }
  };
}
