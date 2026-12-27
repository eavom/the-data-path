// The parts that only count: streaks, Bytes, issue files and written text.
import { test } from "node:test";
import assert from "node:assert/strict";
import { bytesOf, size, streakBytes } from "../src/bytes.js";
import { calendar, streakOf } from "../src/streak.js";
import { textToHtml } from "../src/text.js";
import { fromText, toText } from "../tools/local/keep.mjs";

const days = (month, ...n) => n.map(d => `2026-${String(month).padStart(2, "0")}-${String(d).padStart(2, "0")}`);
test("a streak forgives one missed day in seven, and today isn't missed until it's over", () => {
  const of = (list, today) => { const s = streakOf(list, today); return [s.now, s.best, s.today]; };
  assert.deepEqual(of([], "2026-12-10"), [0, 0, false]);
  assert.deepEqual(of(days(12, 8, 9, 10), "2026-12-10"), [3, 3, true]);
  assert.deepEqual(of(days(12, 8, 9), "2026-12-10"), [2, 2, false]);
  assert.deepEqual(of(days(12, 7, 8, 10), "2026-12-10"), [3, 3, true]); // the 9th was a rest day
  assert.deepEqual(of(days(12, 7, 8), "2026-12-10"), [2, 2, false]); // and so may yesterday be
  assert.deepEqual(of(days(12, 5, 6), "2026-12-10"), [0, 2, false]);
  assert.equal(streakOf(days(12, 5, 7, 9), "2026-12-09").now, 1); // two rest days within seven are too many
  assert.equal(streakOf([...days(11, 28, 29, 30), ...days(12, 1)], "2026-12-01").now, 4); // over the end of a month
});
test("the calendar ends today and starts its weeks on Monday", () => {
  const c = calendar(days(12, 9), 2, "2026-12-09"); assert.equal(c[0][0].day, "2026-11-30"); assert.equal(c[1].length, 3); assert.equal(c[1][2].on, true);
});
test("Bytes count parts, whole units, stages and roadmaps", () => {
  const unit = (topic, ...ok) => ({ topic, parts: ok.map(o => ({ kind: "step", ok: o })) });
  assert.equal(bytesOf([unit("a", 1, 0), unit("b", 0)]), 8);
  assert.equal(bytesOf([unit("a", 1), unit("a", 0)]), 8 + 128);
  assert.equal(bytesOf([unit("a", 1), unit("b", 0)]), 8 + 128 + 512);
  assert.equal(bytesOf([unit("a", 1), unit("b", 1)]), 2 * (8 + 128 + 512) + 4096);
  assert.equal(streakBytes([6, 7, 15]), 3 * 256); assert.equal(size(1000), "1000 Bytes"); assert.equal(size(1536), "1.5 KB");
});
test("an issue reads back from its file as it was written, and an edit by hand counts as newer", () => {
  const i = { n: 3, title: "Fix: the pill", kind: "bug", status: "open", sum: "Two\nlines", body: "## What\n\n---\n- a: b", created: 1000, updated: 2000 };
  assert.deepEqual(fromText(toText(i), 2000), { ...i, sum: "Two lines" });
  assert.equal(fromText(toText(i).replaceAll("\n", "\r\n"), 999999).updated, 999999); assert.equal(fromText("no facts"), null);
});
test("text from an issue can't become markup", () => {
  const h = textToHtml('## <img src=x onerror=alert(1)>\n- [ ] one\n- [x] two\n\n`<b>` and https://a.example/"x');
  assert.doesNotMatch(h, /<img|<b>`|"x"/); assert.match(h, /&lt;img/);
});

test("a random username has 12 to 15 letters and numbers, and every avatar can be drawn", async () => {
  const { NAME, places, randomName } = await import("../src/ranking.js"), { avatar, AVATAR, randomAvatar } = await import("../src/avatar.js");
  for (let i = 0; i < 300; i++) { const n = randomName(), a = randomAvatar(); assert.match(n, /^[A-Z][a-z]{4,11}$/); assert.match(randomName(1), /^(?=.{8,12}$)([A-Z][a-z]+){2}$/); assert.match(randomName(2), /^(?=.{12,15}$)([A-Z][a-z]+){3}$/); assert.match(randomName(3), /^(?=.{16,20}$)([A-Z][a-z]+){3}$/); assert.match(randomName(3), NAME); assert.match(a, AVATAR); assert.ok(!avatar(a).includes("undefined")); }
  for (let i = 0; i < 200; i++) { assert.ok(randomAvatar("woman")[2] < "k"); assert.ok(randomAvatar("man")[2] >= "k"); }
  assert.deepEqual(places([{ bytes: 9 }, { bytes: 9 }, { bytes: 1 }]).map(x => x.place), [1, 1, 3]);
});
