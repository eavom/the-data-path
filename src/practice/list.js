// The four kinds of practice, their questions, and their scratchpads. To add a question, add it to its file in questions/; ids are saved with readers' answers, so they never change.
import git from "./questions/git.js";
import python from "./questions/python.js";
import sql from "./questions/sql.js";
import terraform from "./questions/terraform.js";
const SHOP = { customers: [["id INTEGER", "name TEXT", "city TEXT"], [[1, "Asha", "Pune"], [2, "Ben", "Delhi"], [3, "Chitra", "Surat"]]], orders: [["order_id INTEGER", "customer_id INTEGER", "amount INTEGER", "day TEXT"], [[10, 1, 250, "2026-01-03"], [11, 1, 90, "2026-01-04"], [12, 3, 400, "2026-01-04"]]] };
export const LANGS = {
  sql: { name: "SQL", icon: "table", free: { title: "SQL scratchpad", text: "Try any SQL here. You can also create and change tables. Every run starts again with these two. It's SQLite, so a few functions have other names than in Spark or Snowflake.", tables: SHOP, start: "SELECT c.name, SUM(o.amount) AS total\nFROM customers c\nJOIN orders o ON o.customer_id = c.id\nGROUP BY c.name;\n" } },
  python: { name: "Python", icon: "code", free: { title: "Python scratchpad", text: "Try any Python here and use `print` to see results. Modules for working with data, such as `json`, `re`, `csv`, `datetime` and `collections`, are there. Files, the network and `eval` aren't.", start: 'from collections import Counter\n\nprint(Counter("data engineer").most_common(3))\n' } },
  terraform: { name: "Terraform", icon: "blocks", free: { title: "Terraform scratchpad", text: "Write Terraform and see its plan. It's worked out from your code alone: nothing is created and no cloud account is used. It checks the language, but not the arguments each provider needs.", start: 'variable "layers" {\n  default = ["bronze", "silver"]\n}\n\nresource "aws_s3_bucket" "lake" {\n  for_each = toset(var.layers)\n  bucket   = "lake-${each.key}"\n}\n' } },
  git: { name: "Git", icon: "branch", free: { title: "Git playground", text: "A practice repository to try commands on. Type `help` to see them all. Click a file to edit it.", setup: ["git init", { f: "etl.py", t: "extract()\nload()\n" }, "git add .", 'git commit -m "Add the pipeline"', "git remote add origin https://example.com/etl.git", "git push -u origin main"], goals: [] } },
};
export const QUESTIONS = Object.entries({ sql, python, terraform, git }).flatMap(([lang, all]) => all.map(q => ({ lang, ...q })));
