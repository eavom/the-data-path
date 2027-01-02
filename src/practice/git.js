// A practice repository: Git's main commands on files that exist only in this page. No real Git, no disk and no network, and no command reaches a shell.
// const g = repo(start); g.run("git commit -m hi") gives { out, bad }; g.write(file, text) edits a file; g.log is what was done, for playing it again.
const HELP = `Git: init, status, add, commit, log, diff, show, branch, switch, checkout, merge, rebase, cherry-pick,
     reset, revert, restore, rm, stash, tag, reflog, remote, fetch, pull, push, config
Files: ls, cat FILE, edit FILE, touch FILE, rm FILE, echo TEXT > FILE, echo TEXT >> FILE
Also: help, clear`;
class Say extends Error {}
const no = t => { throw new Say(t); };
const copy = o => Object.assign(Object.create(null), o), files = o => Object.keys(o).sort();
const MAX = { file: 20000, files: 60, commits: 400 };
const lines = t => t === "" ? [] : t.replace(/\n$/, "").split("\n");

// The words of a command, with quotes taken off, and > or >> as its own word.
function words(s) {
  const out = []; let w = null, q = "";
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (q) { if (c === q) q = ""; else if (c === "\\" && q === '"' && '"\\$`'.includes(s[i + 1])) w += s[++i]; else w += c; }
    else if (c === '"' || c === "'") { q = c; w ??= ""; }
    else if (/\s/.test(c)) { if (w !== null) out.push(w); w = null; }
    else if (c === ">") { if (w !== null) out.push(w); w = null; if (s[i + 1] === ">") { out.push({ op: ">>" }); i++; } else out.push({ op: ">" }); }
    else if (";|&<`$(".includes(c)) no(`${c} isn't supported here. Type one command at a time.`);
    else w = (w ?? "") + c;
  }
  if (q) no("A quote is never closed."); if (w !== null) out.push(w); return out;
}

// The lines two texts share, as pairs of positions.
function common(a, b) {
  const t = Array.from({ length: a.length + 1 }, () => new Uint16Array(b.length + 1)), out = [];
  for (let i = a.length - 1; i >= 0; i--) for (let j = b.length - 1; j >= 0; j--) t[i][j] = a[i] === b[j] ? t[i + 1][j + 1] + 1 : Math.max(t[i + 1][j], t[i][j + 1]);
  for (let i = 0, j = 0; i < a.length && j < b.length;) if (a[i] === b[j]) out.push([i++, j++]); else if (t[i + 1][j] >= t[i][j + 1]) i++; else j++;
  return out;
}
function diffText(name, a, b) {
  const x = lines(a ?? ""), y = lines(b ?? ""), out = [`diff --git a/${name} b/${name}`, ...(a === undefined ? ["new file"] : b === undefined ? ["deleted file"] : [])]; let i = 0, j = 0;
  for (const [p, q] of [...common(x, y), [x.length, y.length]]) { while (i < p) out.push("-" + x[i++]); while (j < q) out.push("+" + y[j++]); if (p < x.length) { out.push(" " + x[p]); i = p + 1; j = q + 1; } }
  return out.join("\n");
}
const diffAll = (a, b) => files({ ...a, ...b }).filter(f => a[f] !== b[f]).map(f => diffText(f, a[f], b[f])).join("\n");

// Three-way merge of one file: parts only one side changed are taken, parts both changed differently become a conflict.
function mergeText(base, mine, theirs, me, them) {
  const o = lines(base), a = lines(mine), b = lines(theirs), ma = new Map(common(o, a)), mb = new Map(common(o, b)), out = []; let i = 0, x = 0, y = 0, clash = false;
  const stable = [...o.keys()].filter(k => ma.has(k) && mb.has(k)); stable.push(o.length); ma.set(o.length, a.length); mb.set(o.length, b.length);
  for (const k of stable) {
    const po = o.slice(i, k), pa = a.slice(x, ma.get(k)), pb = b.slice(y, mb.get(k)), eq = (p, q) => p.length === q.length && p.every((l, n) => l === q[n]);
    if (eq(pa, pb) || eq(po, pb)) out.push(...pa); else if (eq(po, pa)) out.push(...pb);
    else { clash = true; out.push("<<<<<<< " + me, ...pa, "=======", ...pb, ">>>>>>> " + them); }
    if (k < o.length) out.push(o[k]); i = k + 1; x = ma.get(k) + 1; y = mb.get(k) + 1;
  }
  return { text: out.length ? out.join("\n") + "\n" : "", clash };
}

export function repo(setup) {
  const s = { made: false, commits: Object.create(null), n: 0, branches: Object.create(null), tags: Object.create(null), head: { branch: "main" }, index: Object.create(null), work: Object.create(null), clash: [], doing: null, stash: [], reflog: [], remotes: Object.create(null), far: Object.create(null), seen: Object.create(null), config: Object.create(null) };
  const log = [];
  const at = () => s.head.branch ? s.branches[s.head.branch] : s.head.commit, tree = id => id ? s.commits[id].files : Object.create(null), short = id => id.slice(0, 7);
  const inRepo = () => s.made || no("fatal: not a git repository. Start one with git init.");
  const past = id => { const seen = new Set(), todo = id ? [id] : []; while (todo.length) { const c = todo.pop(); if (!seen.has(c)) { seen.add(c); todo.push(...s.commits[c].parents); } } return seen; };
  const newest = ids => [...ids].sort((a, b) => s.commits[b].n - s.commits[a].n);
  const baseOf = (a, b) => { const p = past(a); return newest([...past(b)].filter(c => p.has(c)))[0]; };
  function make(parents, tree, msg) {
    if (s.n >= MAX.commits) no("This practice repository is full. Start again.");
    let h = 2166136261; for (const c of `${s.n}|${parents}|${msg}|${JSON.stringify(tree)}`) h = Math.imul(h ^ c.codePointAt(0), 16777619); let g = Math.imul(h ^ 0x5bd1e995, 2654435761);
    const id = ((h >>> 0).toString(16).padStart(8, "0") + (g >>> 0).toString(16).padStart(8, "0")); s.commits[id] = { id, parents, files: copy(tree), msg, n: s.n++ }; return id;
  }
  const move = (id, why) => { if (s.head.branch) s.branches[s.head.branch] = id; else s.head = { commit: id }; s.reflog.unshift({ id, why }); };
  function rev(t) {
    const m = /^(.*?)((?:[~^]\d*)*)$/.exec(t), at0 = /^(?:HEAD)?@\{(\d+)\}$/.exec(m[1]); let id;
    if (at0) id = s.reflog[+at0[1]]?.id; else if (m[1] === "HEAD" || m[1] === "@") id = at(); else id = s.branches[m[1]] || s.tags[m[1]] || s.seen[m[1]] || (/^[0-9a-f]{4,}$/.test(m[1]) ? Object.keys(s.commits).filter(c => c.startsWith(m[1])).at(0) : undefined);
    for (const x of m[2].match(/[~^]\d*/g) || []) { const n = x.length > 1 ? +x.slice(1) : 1; if (x[0] === "^") id = n ? s.commits[id]?.parents[n - 1] : id; else for (let i = 0; i < n && id; i++) id = s.commits[id].parents[0]; }
    return id || no(`fatal: '${t}' isn't a commit, branch or tag here.`);
  }
  const staged = () => files({ ...s.index, ...tree(at()) }).filter(f => s.index[f] !== tree(at())[f]), changed = () => files(s.index).filter(f => s.index[f] !== s.work[f]), fresh = () => files(s.work).filter(f => s.index[f] === undefined && !ignored(f));
  const ignored = f => lines(s.work[".gitignore"] || "").map(l => l.trim()).filter(l => l && l[0] !== "#").some(l => l.endsWith("/") ? f.startsWith(l.replace(/^\//, "")) : l.startsWith("*") ? !l.slice(1).includes("*") && f.endsWith(l.slice(1)) : f === l.replace(/^\//, "") || f.endsWith("/" + l));
  // Puts another commit's files in the folder, and keeps local changes that don't get in the way.
  function toTree(next, what) {
    const now = tree(at()), blocked = files({ ...now, ...next }).filter(f => now[f] !== next[f] && (s.work[f] !== now[f] || s.index[f] !== now[f]) && !(s.work[f] === next[f]));
    if (blocked.length) no(`error: your changes to these files would be lost by ${what}:\n  ${blocked.join("\n  ")}\nCommit them or put them away with git stash first.`);
    for (const f of files({ ...now, ...next })) if (now[f] !== next[f]) for (const o of [s.index, s.work]) if (next[f] === undefined) delete o[f]; else o[f] = next[f];
  }
  const clean = what => { if (s.doing) no(`error: finish the ${s.doing.what} first, or stop it with git ${s.doing.what} --abort.`); if (staged().length || changed().length) no(`error: you have changes that aren't committed. Commit or stash them before you ${what}.`); };
  const goTo = (b, why) => { toTree(tree(s.branches[b]), "switching"); const from = s.head.branch || short(at()); s.head = { branch: b }; s.reflog.unshift({ id: at(), why: why || `checkout: moving from ${from} to ${b}` }); };
  const detach = id => { toTree(tree(id), "switching"); s.head = { commit: id }; s.reflog.unshift({ id, why: `checkout: moving to ${short(id)}` }); return `HEAD is now at ${short(id)} ${title(id)}\nYou aren't on a branch. Make one here with git switch -c NAME to keep new commits.`; };
  const title = id => s.commits[id].msg.split("\n")[0];
  const goodName = n => /^(?!-)(?!.*(\.\.|\/\/|@\{))[\w./-]+(?<![/.])$/.test(n || "") && n !== "HEAD" && n.length < 80 ? n : no(`fatal: '${n ?? ""}' isn't a valid name.`);
  const put = (f, t) => { if (!/^(?!\/)(?!.*(^|\/)\.\.?(\/|$))[\w .\/-]{1,100}$/.test(f) || f.endsWith("/")) no(`${f}: that file name can't be used here.`); if (f.startsWith(".git/")) no("Git looks after the .git folder itself."); if (t.length > MAX.file) no("That file gets too big for this practice."); if (s.work[f] === undefined && files(s.work).length >= MAX.files) no("There are too many files for this practice."); s.work[f] = t; };
  const pick = (paths, from) => paths.flatMap(p => { if (p === "." || p === "*") return from; const d = p.replace(/\/$/, "") + "/", hit = from.filter(f => f === p || f.startsWith(d) || (p.startsWith("*") && f.endsWith(p.slice(1)))); return hit.length ? hit : no(`fatal: '${p}' doesn't match any file.`); });

  // Brings the changes between base and theirs into the folder. Gives the files that clash.
  function bring(base, theirs, them) {
    const mine = tree(at()), out = copy(mine), clash = [];
    for (const f of files({ ...base, ...mine, ...theirs })) {
      const o = base[f], a = mine[f], b = theirs[f]; if (a === b || b === o) continue;
      if (a === o) { if (b === undefined) delete out[f]; else out[f] = b; continue; }
      if (a === undefined || b === undefined) { out[f] = a ?? b; clash.push(f); continue; }
      const m = mergeText(o ?? "", a, b, "HEAD", them); out[f] = m.text; if (m.clash) clash.push(f);
    }
    toTree(out, "this"); for (const f of clash) if (mine[f] === undefined) delete s.index[f]; else s.index[f] = mine[f];
    s.clash = clash; return clash;
  }
  const clashed = (l, what) => `${l.map(f => `CONFLICT (content): both sides changed ${f}`).join("\n")}\nOpen the file, keep what you want, remove the <<<<<<< ======= >>>>>>> lines,\nthen git add it and run ${what === "merge" ? "git commit" : `git ${what} --continue`}. To give up: git ${what} --abort.`;
  function replay() {
    const d = s.doing;
    while (d.todo.length) {
      const id = d.todo[0], c = s.commits[id], base = tree(c.parents[0]), l = bring(d.back ? c.files : base, d.back ? base : c.files, short(id)); d.now = id;
      if (l.length) return no(clashed(l, d.what));
      step();
    }
    s.doing = null; if (d.branch) { s.branches[d.branch] = s.head.commit; s.head = { branch: d.branch }; s.reflog.unshift({ id: at(), why: `rebase (finish): ${d.branch}` }); }
    return d.what === "rebase" ? `Successfully rebased and updated ${d.branch}.` : `[${s.head.branch || "detached HEAD"} ${short(at())}] ${title(at())}`;
  }
  function step() {
    const d = s.doing, c = s.commits[d.todo.shift()];
    if (d.what === "rebase" && !staged().length) return; // what it changed is there already
    move(make(at() ? [at()] : [], s.index, d.back ? `Revert "${c.msg.split("\n")[0]}"` : c.msg), `${d.what}: ${c.msg.split("\n")[0]}`);
  }
  const abort = what => { const d = s.doing; if (d?.what !== what) no(`fatal: there's no ${what} to stop.`); s.doing = null; s.clash = []; if (d.branch) s.head = { branch: d.branch }; if (d.branch) s.branches[d.branch] = d.from; else if (s.head.branch) s.branches[s.head.branch] = d.from; else s.head = { commit: d.from }; s.index = copy(tree(d.from)); for (const f of files(s.work)) if (!d.loose.includes(f)) delete s.work[f]; Object.assign(s.work, tree(d.from)); return ""; };
  const start = (what, more) => { s.doing = { what, from: at(), loose: fresh(), ...more }; };
  function go(what, args) {
    if (args[0] === "--abort") return abort(what);
    if (args[0] === "--continue") { if (s.doing?.what !== what) no(`fatal: there's no ${what} to continue.`); if (s.clash.length) no(`error: ${s.clash.join(", ")} still has a conflict. Fix it, then git add it.`); step(); return replay(); }
    return null;
  }
  function join(name, opts = {}) {
    const id = rev(name), me = at(); if (!me) { move(id, `merge ${name}`); s.index = copy(tree(id)); Object.assign(s.work, tree(id)); return ""; }
    if (past(me).has(id)) return "Already up to date.";
    if (past(id).has(me) && !opts.noff && !opts.squash) { toTree(tree(id), "the merge"); move(id, `merge ${name}: Fast-forward`); return `Updating ${short(me)}..${short(id)}\nFast-forward`; }
    if (opts.only) no("fatal: not possible to fast-forward, so nothing was merged.");
    clean("merge"); start("merge", { parents: opts.squash ? [me] : [me, id], msg: opts.msg || `Merge ${s.seen[name] ? "remote-tracking " : ""}branch '${name}'${s.head.branch === "main" || !s.head.branch ? "" : ` into ${s.head.branch}`}` });
    const l = bring(tree(baseOf(me, id)), tree(id), name); if (l.length) no(clashed(l, "merge"));
    if (opts.squash) { s.doing = null; return "The changes are staged as one. Commit them with git commit -m."; }
    move(make(s.doing.parents, s.index, s.doing.msg), `merge ${name}`); s.doing = null; return "Merge made by the 'ort' strategy.";
  }
  const names = id => [...(at() === id ? [s.head.branch ? `HEAD -> ${s.head.branch}` : "HEAD"] : []), ...files(s.tags).filter(t => s.tags[t] === id).map(t => "tag: " + t), ...files(s.seen).filter(b => s.seen[b] === id), ...files(s.branches).filter(b => s.branches[b] === id && b !== s.head.branch)];
  const remote = n => s.remotes[n] ? n : no(`fatal: '${n}' doesn't appear to be a remote. Add it with git remote add ${n || "origin"} URL.`);
  const fetch = () => { const news = files(s.far).filter(b => s.seen["origin/" + b] !== s.far[b]); for (const b of news) s.seen["origin/" + b] = s.far[b]; return news.map(b => `   ${short(s.far[b])}  ${b} -> origin/${b}`).join("\n"); };
  const options = (args, known) => { const o = {}, rest = []; for (let i = 0; i < args.length; i++) { const a = args[i]; if (typeof a !== "string") no("> only works after echo here."); if (a === "--") { rest.push(...args.slice(i + 1)); break; } if (a[0] !== "-" || a === "-") { rest.push(a); continue; } const [name, eq] = a.split(/=(.*)/s), k = known[name]; if (k === undefined) no(`error: ${name} isn't supported in this practice terminal.`); if (Array.isArray(k)) { o[k[0]] = eq ?? args[++i] ?? no(`error: ${name} needs a value.`); } else o[k] = true; } return [o, rest]; };

  const GIT = {
    init(a) { const [o] = options(a, { "-b": ["b"], "--initial-branch": ["b"] }); if (s.made) return "Reinitialized existing Git repository"; s.made = true; s.head = { branch: goodName(o.b || "main") }; return `Initialized empty Git repository. You're on ${s.head.branch}.`; },
    status(a) {
      const [o] = options(a, { "-s": "s", "--short": "s", "-sb": "s" }), st = staged().filter(f => !s.clash.includes(f)), ch = changed().filter(f => !s.clash.includes(f)), un = fresh(), word = (f, x, y) => x[f] === undefined ? "new file:   " : y[f] === undefined ? "deleted:    " : "modified:   ";
      if (o.s) return files({ ...s.index, ...s.work, ...tree(at()) }).map(f => { const x = s.clash.includes(f) ? "UU" : un.includes(f) ? "??" : (st.includes(f) ? { n: "A", d: "D", m: "M" }[word(f, tree(at()), s.index)[0]] : " ") + (ch.includes(f) ? s.work[f] === undefined ? "D" : "M" : " "); return x.trim() && `${x} ${f}`; }).filter(Boolean).join("\n");
      const out = [s.head.branch ? `On branch ${s.head.branch}` : `HEAD detached at ${short(at())}`], far = s.seen["origin/" + s.head.branch], me = at();
      if (far && me) { const ahead = [...past(me)].filter(c => !past(far).has(c)).length, behind = [...past(far)].filter(c => !past(me).has(c)).length; out.push(ahead && behind ? `Your branch and 'origin/${s.head.branch}' have diverged: ${ahead} here, ${behind} there.` : ahead ? `Your branch is ahead of 'origin/${s.head.branch}' by ${ahead} commit${ahead > 1 ? "s" : ""}.` : behind ? `Your branch is behind 'origin/${s.head.branch}' by ${behind} commit${behind > 1 ? "s" : ""}.` : `Your branch is up to date with 'origin/${s.head.branch}'.`); }
      if (!me) out.push("No commits yet"); if (s.doing) out.push(`You're in the middle of a ${s.doing.what}. ${s.clash.length ? "Fix the conflicts, then git add the files." : `All conflicts are fixed. Finish with ${s.doing.what === "merge" ? "git commit" : `git ${s.doing.what} --continue`}.`}`);
      if (st.length) out.push("Changes to be committed:", ...st.map(f => "\t" + word(f, tree(at()), s.index) + f)); if (s.clash.length) out.push("Unmerged paths:", ...s.clash.map(f => "\tboth modified: " + f)); if (ch.length) out.push("Changes not staged for commit:", ...ch.map(f => "\t" + word(f, s.index, s.work) + f)); if (un.length) out.push("Untracked files:", ...un.map(f => "\t" + f));
      if (!st.length && !ch.length && !un.length && !s.clash.length) out.push("nothing to commit, working tree clean"); return out.join("\n");
    },
    add(a) { const [o, p] = options(a, { "-A": "all", "--all": "all", "-u": "u" }); if (!p.length && !o.all && !o.u) no("Nothing specified, nothing added. Name a file, or use git add . for everything."); const all = files({ ...s.work, ...s.index }).filter(f => s.index[f] !== undefined || (!o.u && !ignored(f))); for (const f of pick(p.length ? p : ["."], all)) { if (s.work[f] === undefined) delete s.index[f]; else s.index[f] = s.work[f]; s.clash = s.clash.filter(c => c !== f); } return ""; },
    commit(a) {
      const [o] = options(a.flatMap(x => /^-am.+/.test(x) ? ["-a", "-m", x.slice(3)] : x === "-am" ? ["-a", "-m"] : /^-m.+/.test(x) ? ["-m", x.slice(2)] : [x]), { "-m": ["m"], "--message": ["m"], "-a": "a", "--all": "a", "--amend": "amend", "--no-edit": "same", "--allow-empty": "empty" });
      if (o.a) for (const f of changed()) { if (s.work[f] === undefined) delete s.index[f]; else s.index[f] = s.work[f]; s.clash = s.clash.filter(c => c !== f); }
      if (s.clash.length) no(`error: ${s.clash.join(", ")} still has a conflict. Fix it, then git add it.`);
      if (s.doing && s.doing.what !== "merge") no(`Finish with git ${s.doing.what} --continue.`);
      if (o.amend) { const me = at() || no("fatal: there's no commit to change yet."); const c = s.commits[me]; if (o.m === undefined && !o.same) no("Give the new message with -m, or keep the old one with --no-edit."); move(make(c.parents, s.index, o.m || c.msg), "commit (amend): " + (o.m || c.msg)); return `[${s.head.branch || "detached HEAD"} ${short(at())}] ${title(at())}`; }
      if (!s.doing && !staged().length && !o.empty) no(changed().length || fresh().length ? "Nothing is staged yet. Use git add to choose what goes into the commit." : "nothing to commit, working tree clean");
      const msg = o.m ?? s.doing?.msg; if (!msg?.trim()) no('There\'s no editor here, so give a message: git commit -m "What changed".');
      const n = staged().length, first = !at(); move(make(s.doing ? s.doing.parents : at() ? [at()] : [], s.index, msg.slice(0, 500)), "commit: " + msg.split("\n")[0]); s.doing = null; return `[${s.head.branch || "detached HEAD"}${first ? " (root-commit)" : ""} ${short(at())}] ${title(at())}\n ${n} file${n === 1 ? "" : "s"} changed`;
    },
    log(a) {
      const [o, r] = options(a.map(x => /^-\d+$/.test(x) ? "-n=" + x.slice(1) : x), { "--oneline": "one", "--graph": "graph", "--all": "all", "--decorate": "d", "-n": ["n"] }); if (!at() && !o.all) no("fatal: your branch has no commits yet."); const [from, to] = (r[0] || "").split("..");
      let ids = o.all ? new Set([...Object.values(s.branches), ...Object.values(s.seen), ...Object.values(s.tags), at()].filter(Boolean).flatMap(x => [...past(x)])) : to !== undefined ? new Set([...past(rev(to || "HEAD"))].filter(c => !past(rev(from || "HEAD")).has(c))) : past(rev(r[0] || "HEAD"));
      return newest(ids).slice(0, +o.n || 100).map(id => { const n = names(id), d = n.length ? ` (${n.join(", ")})` : "", g = o.graph ? "* " : ""; return o.one ? `${g}${short(id)}${d} ${title(id)}` : `${g}commit ${id}${d}\n${s.commits[id].parents.length > 1 ? "Merge: " + s.commits[id].parents.map(short).join(" ") + "\n" : ""}\n    ${s.commits[id].msg.replaceAll("\n", "\n    ")}\n`; }).join("\n");
    },
    diff(a) { const [o, r] = options(a, { "--staged": "s", "--cached": "s" }); if (r[0]?.includes("..")) { const [x, y] = r[0].split(/\.{2,3}/); return diffAll(tree(rev(x || "HEAD")), tree(rev(y || "HEAD"))); } const isFile = f => s.work[f] !== undefined || s.index[f] !== undefined, f = r.filter(isFile), v = r.filter(x => !isFile(x)).map(rev), only = t => f.length ? copy(Object.fromEntries(Object.entries(t).filter(([k]) => f.includes(k)))) : t, w = copy(Object.fromEntries(Object.entries(s.work).filter(([k]) => s.index[k] !== undefined))); return o.s ? diffAll(only(tree(v[0] || at())), only(s.index)) : v.length > 1 ? diffAll(only(tree(v[0])), only(tree(v[1]))) : diffAll(only(v.length ? tree(v[0]) : s.index), only(w)); },
    show(a) { const id = rev(a[0] || "HEAD"), c = s.commits[id]; return `commit ${id}\n\n    ${c.msg}\n\n${diffAll(tree(c.parents[0]), c.files)}`; },
    branch(a) {
      const [o, r] = options(a, { "-d": "d", "--delete": "d", "-D": "D", "-m": "m", "-M": "m", "-a": "a", "--all": "a", "-r": "r", "-v": "v", "-vv": "v", "--show-current": "now" });
      if (o.now) return s.head.branch || "";
      if (o.d || o.D) return r.map(b => { if (!s.branches[b]) no(`error: branch '${b}' not found.`); if (b === s.head.branch) no(`error: you're on ${b}. Switch to another branch first.`); if (!o.D && !past(at()).has(s.branches[b])) no(`error: ${b} isn't fully merged. If you're sure, use git branch -D ${b}.`); const id = s.branches[b]; delete s.branches[b]; return `Deleted branch ${b} (was ${short(id)}).`; }).join("\n");
      if (o.m) { const to = goodName(r.at(-1)), was = r.length > 1 ? r[0] : s.head.branch; if (s.branches[to]) no(`fatal: a branch named '${to}' already exists.`); if (s.branches[was]) { s.branches[to] = s.branches[was]; delete s.branches[was]; } else if (was !== s.head.branch) no(`error: branch '${was}' not found.`); if (was === s.head.branch) s.head = { branch: to }; return ""; }
      if (r.length) { const n = goodName(r[0]); if (s.branches[n]) no(`fatal: a branch named '${n}' already exists.`); s.branches[n] = rev(r[1] || "HEAD"); return ""; }
      return [...(o.r ? [] : [...(s.head.branch ? [] : [`* (HEAD detached at ${short(at())})`]), ...files(s.branches).map(b => `${b === s.head.branch ? "*" : " "} ${b}${o.v ? ` ${short(s.branches[b])} ${title(s.branches[b])}` : ""}`)]), ...(o.a || o.r ? files(s.seen).map(b => "  remotes/" + b) : [])].join("\n");
    },
    switch(a) {
      const [o, r] = options(a, { "-c": ["c"], "--create": ["c"], "-C": ["c"], "--detach": "d", "-d": "d" }); if (s.doing) no(`error: finish the ${s.doing.what} first, or stop it with git ${s.doing.what} --abort.`);
      if (o.c !== undefined) { const n = goodName(o.c); if (s.branches[n]) no(`fatal: a branch named '${n}' already exists.`); if (!at()) { s.head = { branch: n }; return `Switched to a new branch '${n}'`; } const id = rev(r[0] || "HEAD"); toTree(tree(id), "switching"); s.branches[n] = id; s.head = { branch: n }; s.reflog.unshift({ id, why: `checkout: moving to ${n}` }); return `Switched to a new branch '${n}'`; }
      const n = r[0] || no("fatal: which branch? For a new one, use git switch -c NAME."); if (o.d) return detach(rev(n)); if (n === s.head.branch) return `Already on '${n}'`;
      if (!s.branches[n] && s.seen["origin/" + n]) { toTree(tree(s.seen["origin/" + n]), "switching"); s.branches[n] = s.seen["origin/" + n]; }
      if (!s.branches[n]) no(`fatal: there's no branch named ${n}.${o.c === undefined ? ` To make it, use git switch -c ${n}.` : ""}`); goTo(n); return `Switched to branch '${n}'`;
    },
    checkout(a) {
      const [o, r] = options(a.filter(x => x !== "--"), { "-b": ["b"] }); if (o.b !== undefined) return GIT.switch(["-c", o.b, ...r]);
      if (a.includes("--") || (r.length && !s.branches[r[0]] && s.index[r[0]] !== undefined)) { const i = a.indexOf("--"), id = i > 0 ? rev(a[0]) : null, from = id ? tree(id) : s.index; for (const f of pick(i >= 0 ? a.slice(i + 1) : r, files(from))) { s.work[f] = from[f]; if (id) s.index[f] = from[f]; } return ""; }
      if (!r[0]) no("fatal: which branch or file?"); if (s.branches[r[0]] || s.seen["origin/" + r[0]]) return GIT.switch(r); if (s.doing) no(`error: finish the ${s.doing.what} first.`); return detach(rev(r[0]));
    },
    merge(a) { if (a[0] === "--abort") return abort("merge"); const [o, r] = options(a, { "--no-ff": "noff", "--ff-only": "only", "--squash": "squash", "-m": ["msg"], "--no-edit": "x" }); if (a[0] === "--continue") return GIT.commit([]); if (s.doing) no(`error: finish the ${s.doing.what} first.`); return join(r[0] || no("fatal: which branch should be merged?"), o); },
    rebase(a) {
      const g = go("rebase", a); if (g !== null) return g; if (a.includes("-i")) no("Interactive rebase needs an editor, so it isn't in this practice terminal. To join commits, use git reset --soft."); const [, r] = options(a, {}); if (r[1]) GIT.switch([r[1]]); clean("rebase"); const b = s.head.branch || no("Switch to a branch before you rebase."), to = rev(r[0] || "origin/" + b), me = at();
      if (past(me).has(to) && [...past(me)].every(c => past(to).has(c) || s.commits[c].parents.length < 2)) return `Current branch ${b} is up to date.`; const todo = newest([...past(me)].filter(c => !past(to).has(c) && s.commits[c].parents.length < 2)).reverse();
      start("rebase", { branch: b, todo }); toTree(tree(to), "the rebase"); s.head = { commit: to }; s.reflog.unshift({ id: to, why: `rebase (start): checkout ${r[0]}` }); return replay();
    },
    "cherry-pick"(a) { const g = go("cherry-pick", a); if (g !== null) return g; const [, r] = options(a, { "-x": "x" }); if (!r.length) no("fatal: which commit?"); clean("cherry-pick"); const todo = r.map(rev); if (todo.some(c => s.commits[c].parents.length > 1)) no("error: that's a merge commit. Pick the commits inside it."); start("cherry-pick", { todo }); return replay(); },
    revert(a) { const g = go("revert", a); if (g !== null) return g; const [, r] = options(a, { "--no-edit": "x" }); if (!r.length) no("fatal: which commit?"); clean("revert"); const todo = r.map(rev); if (todo.some(c => s.commits[c].parents.length > 1)) no("error: that's a merge commit, and undoing one isn't supported here."); start("revert", { todo, back: true }); return replay(); },
    reset(a) {
      const [o, r] = options(a, { "--soft": "soft", "--mixed": "mixed", "--hard": "hard" }), id = r[0] && (s.index[r[0]] !== undefined || tree(at())[r[0]] !== undefined || r[0] === ".") ? null : rev(r[0] || "HEAD");
      if (!id) { for (const f of pick(r, files({ ...s.index, ...tree(at()) }))) { const v = tree(at())[f]; if (v === undefined) delete s.index[f]; else s.index[f] = v; } return ""; }
      if (o.hard) { for (const f of files({ ...s.index, ...tree(at()) })) delete s.work[f]; Object.assign(s.work, tree(id)); } if (!o.soft) s.index = copy(tree(id)); s.doing = null; s.clash = []; move(id, `reset: moving to ${r[0] || "HEAD"}`); return o.hard ? `HEAD is now at ${short(id)} ${title(id)}` : "";
    },
    restore(a) { const [o, r] = options(a, { "--staged": "s", "-S": "s", "--worktree": "w", "-W": "w", "--source": ["from"], "-s": ["from"] }), from = o.from ? tree(rev(o.from)) : o.s ? tree(at()) : s.index; if (!r.length) no("fatal: which file?"); for (const f of pick(r, files({ ...from, ...s.index }))) for (const t of [...(o.s ? [s.index] : []), ...(o.w || !o.s ? [s.work] : [])]) if (from[f] === undefined) delete t[f]; else t[f] = from[f]; return ""; },
    rm(a) { const [o, r] = options(a, { "--cached": "c", "-r": "r", "-f": "f" }); for (const f of pick(r, files(s.index))) { delete s.index[f]; if (!o.c) delete s.work[f]; } return r.map(f => `rm '${f}'`).join("\n"); },
    stash(a) {
      const [o, r] = options(a, { "-u": "u", "--include-untracked": "u", "-m": ["m"] }), what = r[0] || "push", n = +(/\d+/.exec(r[1] || "")?.[0] ?? 0), one = () => s.stash[n] || no("No stash entries found.");
      if (what === "push" || what === "save") { const un = o.u ? fresh() : [], fs = [...new Set([...staged(), ...changed(), ...un])]; if (!fs.length) return "No local changes to save"; if (s.doing) no(`error: finish the ${s.doing.what} first.`); s.stash.unshift({ msg: o.m || `WIP on ${s.head.branch || "HEAD"}: ${short(at())} ${title(at())}`, base: copy(tree(at())), files: Object.fromEntries(fs.map(f => [f, s.work[f]])) }); for (const f of fs) { const v = tree(at())[f]; for (const t of [s.index, s.work]) if (v === undefined) delete t[f]; else t[f] = v; } return `Saved working directory and index state ${s.stash[0].msg}`; }
      if (what === "list") return s.stash.map((x, i) => `stash@{${i}}: ${x.msg}`).join("\n"); if (what === "show") return diffAll(copy(Object.fromEntries(Object.keys(one().files).map(f => [f, one().base[f]]).filter(x => x[1] !== undefined))), copy(Object.fromEntries(Object.entries(one().files).filter(x => x[1] !== undefined))));
      if (what === "drop") { one(); s.stash.splice(n, 1); return `Dropped stash@{${n}}`; } if (what === "clear") { s.stash = []; return ""; }
      if (what === "pop" || what === "apply") { const x = one(), fs = Object.keys(x.files), bad = fs.filter(f => s.work[f] !== s.index[f]); if (bad.length) no(`error: your changes to ${bad.join(", ")} would be lost. Commit or stash them first.`); const clash = [], next = {}; for (const f of fs) { const b = x.base[f], t = x.files[f], m = s.work[f]; if (m === b || m === t) next[f] = t; else if (t === undefined || m === undefined) { next[f] = t ?? m; clash.push(f); } else { const y = mergeText(b ?? "", m, t, "Updated upstream", "Stashed changes"); next[f] = y.text; if (y.clash) clash.push(f); } } for (const f of fs) if (next[f] === undefined) delete s.work[f]; else s.work[f] = next[f]; s.clash = clash; if (clash.length) no(`CONFLICT in ${clash.join(", ")}. The stash entry is kept. Fix the file, then git add it.`); if (what === "pop") s.stash.splice(n, 1); return GIT.status([]) + (what === "pop" ? `\nDropped stash@{${n}}` : ""); }
      no(`error: git stash ${what} isn't supported here.`);
    },
    tag(a) { const [o, r] = options(a, { "-d": "d", "-a": "a", "-m": ["m"], "-l": "l" }); if (!r.length) return files(s.tags).join("\n"); if (o.d) { if (!s.tags[r[0]]) no(`error: tag '${r[0]}' not found.`); delete s.tags[r[0]]; return `Deleted tag '${r[0]}'`; } if (s.tags[goodName(r[0])]) no(`fatal: tag '${r[0]}' already exists`); s.tags[r[0]] = rev(r[1] || "HEAD"); return ""; },
    reflog() { return s.reflog.slice(0, 60).map((x, i) => `${short(x.id)} HEAD@{${i}}: ${x.why}`).join("\n"); },
    remote(a) { if (a[0] === "add") { const n = goodName(a[1]); if (!a[2]) no("usage: git remote add NAME URL"); if (n !== "origin") no("This practice has one remote, called origin."); if (s.remotes[n]) no(`error: remote ${n} already exists.`); s.remotes[n] = a[2]; return ""; } return files(s.remotes).map(n => a[0] === "-v" ? `${n}\t${s.remotes[n]} (fetch)\n${n}\t${s.remotes[n]} (push)` : n).join("\n"); },
    fetch(a) { remote(options(a, { "--all": "a", "-p": "p", "--prune": "p" })[1][0] || "origin"); return fetch(); },
    pull(a) { const [o, r] = options(a, { "--rebase": "re", "--ff-only": "only", "--no-rebase": "x" }); remote(r[0] || "origin"); const b = r[1] || s.head.branch; if (!s.far[b]) no(`fatal: origin has no branch ${b}.`); const news = fetch(), done = o.re ? GIT.rebase(["origin/" + b]) : join("origin/" + b, o); return [news, done].filter(Boolean).join("\n"); },
    push(a) {
      const [o, r] = options(a, { "-u": "u", "--set-upstream": "u", "-f": "f", "--force": "f", "--force-with-lease": "lease", "--tags": "t", "-d": "del", "--delete": "del" }); remote(r[0] || "origin"); const b = r[1] || s.head.branch || no("fatal: you aren't on a branch.");
      if (o.del) { if (!s.far[b]) no(`error: origin has no branch ${b}.`); delete s.far[b]; delete s.seen["origin/" + b]; return ` - [deleted]  ${b}`; } if (o.t) return "Tags pushed.";
      const id = s.branches[b] || no(`error: there's no branch ${b} to push.`); if (!r[1] && !o.u && !s.seen["origin/" + b]) no(`fatal: ${b} isn't on origin yet. Use git push -u origin ${b}.`); if (s.far[b] === id) return "Everything up-to-date";
      if (o.lease && s.far[b] !== s.seen["origin/" + b]) no(`! [rejected] ${b} (stale info)\nSomeone pushed since your last fetch. Fetch and look first.`); if (s.far[b] && !past(id).has(s.far[b]) && !o.f && !o.lease) no(`! [rejected] ${b} -> ${b} (fetch first)\nerror: origin has commits you don't have. Get them with git pull, then push again.`);
      s.far[b] = s.seen["origin/" + b] = id; return `To ${s.remotes.origin}\n   ${short(id)}  ${b} -> ${b}`;
    },
    config(a) { const r = a.filter(x => typeof x === "string" && x[0] !== "-"); if (a.includes("--list") || a.includes("-l")) return Object.entries(s.config).map(([k, v]) => `${k}=${v}`).join("\n"); if (r.length > 1) { s.config[r[0]] = r[1].slice(0, 200); return ""; } return s.config[r[0]] || ""; },
  };
  const SHELL = {
    help: () => HELP, ls: () => files(s.work).join("\n"), pwd: () => "/practice", clear: () => "",
    cat: a => a.map(f => s.work[f] ?? no(`cat: ${f}: No such file`)).join(""),
    touch: a => { for (const f of a) if (s.work[f] === undefined) put(f, ""); return ""; },
    rm: a => { for (const f of a.filter(x => x[0] !== "-")) { if (s.work[f] === undefined) no(`rm: ${f}: No such file`); delete s.work[f]; } return ""; },
    echo: a => { const i = a.findIndex(x => x.op), t = a.slice(0, i < 0 ? undefined : i).join(" "); if (i < 0) return t; const f = a[i + 1] || no("echo: which file?"); put(f, (a[i].op === ">>" ? s.work[f] ?? "" : "") + t + "\n"); return ""; },
  };
  function run(line) {
    line = line.trim().slice(0, 1000); if (!line) return { out: "" };
    log.push(line);
    try {
      const [cmd, ...args] = words(line);
      if (cmd === "git") { const [sub, ...rest] = args; if (!sub || sub === "help" || sub === "--help") return { out: HELP }; if (sub === "--version") return { out: "git version: a practice copy" }; if (!Object.hasOwn(GIT, sub)) no(`git: '${sub}' isn't in this practice terminal. Type help to see what is.`); if (sub !== "init" && sub !== "config") inRepo(); if (rest.some(x => typeof x !== "string")) no("> only works after echo here."); return { out: GIT[sub](rest) }; }
      if (typeof cmd !== "string" || !Object.hasOwn(SHELL, cmd)) no(`${cmd?.op || cmd}: command not found. Type help to see what works here.`);
      if (cmd !== "echo" && args.some(x => typeof x !== "string")) no("> only works after echo here."); return { out: SHELL[cmd](args) };
    } catch (e) { if (e instanceof Say) return { out: e.message, bad: true }; throw e; }
  }
  function write(f, t) { log.push({ f, t }); try { put(f, t); return { out: "" }; } catch (e) { if (e instanceof Say) return { out: e.message, bad: true }; throw e; } }
  // Someone else pushes to origin: a commit on its branch that this repository hasn't seen.
  const others = (branch, changes, msg) => { const was = s.far[branch]; s.far[branch] = make(was ? [was] : [], { ...tree(was), ...changes }, msg); };
  const play = all => { for (const x of all) if (typeof x === "string") run(x); else if (x.others) others(...x.others); else write(x.f, x.t); };
  const g = { s, log, run, write, play, at, tree, past, staged, changed, fresh, names, title: id => title(id), short,
    // For the checks: a branch's messages, oldest first along its first parents.
    line: b => { const out = []; for (let c = s.branches[b] ?? s.far[b.replace(/^origin:/, "")]; c; c = s.commits[c].parents[0]) out.unshift(title(c)); return out; },
    clean: () => !s.doing && !staged().length && !changed().length && !s.clash.length };
  if (setup) { play(setup); log.length = 0; }
  return g;
}
