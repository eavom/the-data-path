// Gives the buttons inside a roadmap's own page the site's icons. The page redraws itself often, so new buttons get theirs as they appear.
import { icon } from "./icons.js";

// By the words on the button; the first match counts.
const WORDS = [[/^(check|save|mark|set start|i understand|done|i know these|finish)/i, "check"], [/^run/i, "play"], [/^start timer/i, "clock"], [/^start/i, "play"], [/^pause/i, "pause"], [/^(next|go on|see|continue|open the|go to|take the next)/i, "go"], [/^(start over|reset|undo|take the test again|again$)/i, "redo"], [/^show answer/i, "eye"], [/^(show|open all)/i, "list"], [/^skip/i, "skip"], [/^(add notes|notes)/i, "notes"], [/^(copy|download)/i, "copy"], [/^restore/i, "up"], [/^clear/i, "trash"], [/^close/i, "close"], [/^all tests|^back/i, "back"], [/^open/i, "go"], [/(day off|can't study|can study)/i, "calendar"], [/^good/i, "check"], [/^shaky/i, "help"], [/^test/i, "test"]];
const TABS = { path: "roadmaps", topics: "list", map: "roadmaps", today: "calendar", projects: "tool", interview: "chat", story: "user", words: "words", later: "clock", help: "help", schedule: "calendar", full: "list", books: "book", tests: "test", python: "code", certs: "cup", setup: "tool", library: "book", plan: "list", practice: "code" };

// streak(): the site's own count, so that a roadmap that keeps one of its own doesn't show another number.
export function dressPath(root, streak) {
  const tabs = () => { for (const a of root.ownerDocument.querySelectorAll("#tabs a:not(:has(.ic))")) { const id = (a.getAttribute("href") || "").replace(/^#/, "").replace(/-\d+$/, ""); a.insertAdjacentHTML("afterbegin", icon(TABS[id] || (/^(week|day|step)$/.test(id) ? "calendar" : "list"), 16)); } };
  const run = () => {
    for (const b of root.querySelectorAll("button:not([data-ic]):not(.opt):not(.mchk):not(.chk):not([data-act=xgo]):not([data-act=unput]):not(.tdp-nb *)")) {
      b.dataset.ic = ""; if (b.querySelector("svg")) continue;
      const t = b.textContent.trim(), hit = WORDS.find(([re]) => re.test(t)); if (hit) { b.insertAdjacentHTML("afterbegin", icon(hit[1], 16)); b.classList.add("has-ic"); }
    }
    tabs();
    for (const e of root.querySelectorAll("small,span,p,div")) if (!e.children.length && /^\d+ day streak$/.test(e.textContent)) { const t = `${streak()} day streak`; if (e.textContent !== t) e.textContent = t; }
  };
  let waiting = false;
  new MutationObserver(() => { if (!waiting) { waiting = true; requestAnimationFrame(() => { waiting = false; run(); }); } }).observe(root, { childList: true, subtree: true });
  run();
  return run;
}
