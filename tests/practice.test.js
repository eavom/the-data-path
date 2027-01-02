// Practice without a browser: every Terraform and Git question can be solved with its own answer, isn't solved at the start, and hostile code gets nowhere.
import { test } from "node:test";
import assert from "node:assert/strict";
import { repo } from "../src/practice/git.js";
import { QUESTIONS } from "../src/practice/list.js";
import { plan, print, Problem } from "../src/practice/terraform.js";
import { colour } from "../src/practice/editor.js";

const of = lang => QUESTIONS.filter(q => q.lang === lang);
const passes = (q, code) => q.tests.every(([, ok, vars, refused]) => { try { const p = plan(code, vars); return !refused && !!ok(p); } catch (e) { if (!(e instanceof Problem)) throw e; return !!refused && e.refused !== undefined; } });
test("ids are unique, and every question has what it needs", () => {
  assert.equal(new Set(QUESTIONS.map(q => q.id)).size, QUESTIONS.length);
  for (const q of QUESTIONS) { assert.match(q.id, /^[a-z-]+$/); assert.ok(q.title && q.text && q.answer && ["Easy", "Medium", "Hard"].includes(q.level), q.id); }
});
test("Terraform questions are solved by their answer and not by their start", () => { for (const q of of("terraform")) { assert.ok(passes(q, q.answer), q.id); assert.ok(!passes(q, q.start), q.id); print(plan(q.answer)); } });
test("Git questions are solved by their answer and not at the start", () => {
  for (const q of of("git")) { const g = repo(q.setup), met = () => q.goals.map(([, ok]) => !!ok(g)); assert.ok(met().includes(false), q.id); g.play(q.answer); assert.deepEqual(met(), q.goals.map(() => true), q.id); }
});
test("Terraform code can't read files, run programs, reach JavaScript or keep the page busy", () => {
  const no = (code, why) => assert.throws(() => print(plan(code)), e => e instanceof Problem && why.test(e.message), code.slice(0, 80));
  no('locals { a = file("/etc/passwd") }', /isn't allowed/); no('resource "a_b" "c" {\n provisioner "local-exec" { command = "x" }\n}', /isn't allowed/); no('data "external" "x" {}', /isn't allowed/);
  no('locals { a = constructor("return 1") }', /doesn't exist/); no("locals {\n a = {}\n b = local.a.constructor\n}", /no constructor/); no("locals {\n a = {}\n b = local.a.__proto__\n}", /no __proto__/);
  no("locals { a = [for i in range(1000) : [for j in range(1000) : j]] }", /too many steps/); no("locals { a = " + "(".repeat(50000), /nested too deeply/);
  no(`locals {\n a0 = ["x", "y"]\n${Array.from({ length: 60 }, (_, i) => ` a${i + 1} = concat(local.a${i}, local.a${i})`).join("\n")}\n}`, /too big/);
});
test("the Git terminal is no shell, and its files stay in the practice folder", () => {
  const g = repo(["git init"]), bad = c => assert.ok(g.run(c).bad, c);
  for (const c of ["echo $(whoami)", "ls; rm x", "ls | cat", "echo `id`", "git __proto__", "constructor", "toString", "echo x > ../out", "echo x > /etc/passwd", "echo x > .git/config", "git commit -m 'open"]) bad(c);
  assert.equal(g.write("__proto__", "x").out, ""); assert.equal({}.x, undefined); assert.deepEqual(Object.keys(g.s.work), ["__proto__"]);
});
test("a merge takes both sides, or marks what clashes, and abort goes back", () => {
  const f = t => ({ f: "a", t }), g = repo(["git init", f("1\n2\n3\n4\n5\n"), "git add .", "git commit -m base", "git switch -c x", f("one\n2\n3\n4\n5\n"), "git commit -am x", "git switch main", f("1\n2\n3\n4\nfive\n"), "git commit -am m"]);
  g.run("git merge x"); assert.equal(g.s.work.a, "one\n2\n3\n4\nfive\n"); g.run("git reset --hard HEAD~1"); g.write("a", "uno\n2\n3\n4\n5\n"); g.run("git commit -am y");
  const was = g.at(); assert.ok(g.run("git merge x").bad); assert.match(g.s.work.a, /<<<<<<< HEAD\nuno\n=======\none\n>>>>>>> x/); assert.ok(g.run("git commit -m z").bad); g.run("git merge --abort"); assert.equal(g.s.work.a, "uno\n2\n3\n4\n5\n"); assert.equal(g.at(), was);
});
test("code shown in colours can't become markup", () => { for (const l of ["sql", "python", "terraform"]) assert.doesNotMatch(colour(`<img src=x onerror=alert(1)> "<b>" # <script>`, l), /<(img|b>|script)/); });
