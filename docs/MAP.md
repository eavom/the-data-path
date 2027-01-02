# Map of this repository

Read this first, then open only the files a change needs. Every file starts with a line that says what it's for.

## A page view, from start to end

1. `index.html` (Live) or `dev/index.html` (Dev) runs `boot.js`, which finds the release to show and loads its `app.js` and `site.css`. In Local, `tools/local/boot.js` takes its place.
2. `src/app.js` puts on the theme (`look.js`), waits for the sign-in, and calls one page from `src/pages/`.
3. `src/shell.js` draws what every page shares: the theme's bar, the menu, messages, sign-out. It holds the page's state (`now`) and what a theme may use (`ui`).
4. A roadmap is fetched from `paths/<id>.enc` and opened with a key from Firestore (`content.js`), only when it's opened.

## Where to look

| To change | Open |
| --- | --- |
| The menu, or a page's name | `src/nav.js` |
| An icon or a button's shape | `src/icons.js`; a button is always icon plus words, made with `btn()` |
| Colours, fonts, spacing | `src/tokens.css`; a theme gives its own values for the same names |
| What pages and boxes look like | `src/pages.css` (new pages), `src/frame.css` (roadmaps, notes, search) |
| A theme | `src/themes/<id>.js` and `.css`; the list is in `src/look.js` |
| DataStreak inside a roadmap | `src/themes/datastreak-path.js` and `.css`: they regroup what the roadmap's own page drew, and never change its ids or what it saves |
| The home page | the theme's `home(ui)`; there is no other one |
| Learning Board | `src/pages/board.js`, `src/streak.js`, `src/bytes.js` |
| Profile, username, anonymous mode | `src/profile.js` (the form in Settings and the page after the first sign-in), `src/pages/reader.js` (what others open) |
| Avatars | `src/avatar.js`: people drawn from ten parts, one letter each |
| The ranking | `src/ranking.js` (what's sent and read), `src/rank-list.js` (how it looks, on the Learning Board and in a roadmap) |
| A roadmap's page around its content | `src/pages/path.js`, `src/dress-path.js` |
| What counts as done | `src/units.js` (days and weeks), `src/progress.js` (reads all roadmaps) |
| Notes and tags | `src/notebook.js` (data, form, list), `src/tag-field.js`, `src/take-note.js` (right-click), `src/pages/notes.js` |
| Search | `src/search.js` |
| Practice: its pages | `src/pages/practice.js` (list, one question), `src/practice/results.js`, `editor.js`, `git-desk.js`, `graph.js`, `src/practice.css` (`pr-`) |
| Practice questions | `src/practice/questions/<language>.js`. Ids are saved with answers, so they never change; `tests/practice*.test.js` checks that every answer solves its question |
| How SQL and Python run | `src/practice/run.js` (the sealed frame, time limit, engines and their checksums), `src/practice/box.js` (inside it) |
| What Practice knows of Terraform and Git | `src/practice/terraform.js`, `src/practice/git.js`: our own small versions, which run nothing |
| The menu under the avatar | `ui.account()` in `src/shell.js`, `settingsNav()` in `src/nav.js`; every theme uses them |
| Settings (one tab at a time, `?p=settings&tab=…`, names in `src/nav.js`), backups, who sees what | `src/pages/settings.js`, `src/backup.js`, `src/access.js` |
| Issues | `src/pages/issues.js`, `src/issues.js`, and in Local `tools/local/keep.mjs` |
| Dev's and Local's pill | `src/pill.js`, `src/env.js`, `tools/local/boot.js` |
| The notice while Live changes | `src/update.js`, `src/keep.js` |
| Local's server and git work | `tools/local/server.mjs`, `tools/git.mjs`, `tools/branch.mjs`, `tools/to-dev.mjs` |
| Building and releasing | `tools/build.mjs`, `tools/release.mjs`, `tools/publish.mjs`, `tools/lock.mjs` |
| Who may read and write data | `firestore.rules`; every change needs a test in `tests/rules.test.js` |

## Data in Firestore

| Place | Holds | Who |
| --- | --- | --- |
| `users/{uid}/{roadmap}/…` | a reader's progress in one roadmap | that reader |
| `users/{uid}/notes`, `/keywords` | notes, and tags (called keywords) | that reader |
| `users/{uid}/me/look`, `/enrolled`, `/days` | theme, enrolments, days studied | that reader |
| `users/{uid}/me/public` | username, avatar, anonymous or not, and the keys of the two rows below | that reader |
| `users/{uid}/me/profile` | first and last name, gender, mobile, an email address GitHub didn't give; `done` opens the site | that reader, not even the owner |
| `users/{uid}/me/avatars` | favourite avatars, at most 60 | that reader |
| `users/{uid}/me/practice` | answers to practice questions by question id: `code`, `at`, and `ok`, the day it was solved | that reader |
| `names/{key}` | whose key it is; this keeps usernames unique | only its owner reads it |
| `ranking/{key}` | Bytes, username, avatar; for an anonymous reader only Bytes, under a random key | everyone signed in |
| `roadmaps/{id}` | who may see it: `all`, `me` or `some` with GitHub ids; missing means `all` | owner writes |
| `requests/{uid~id}`, `people/{github id}` | who asked for access, and names for the panel | owner |
| `content/key`, `content/key-{id}` | keys that open the roadmaps | readers allowed to see them |
| `public/key…` | the halves that can only lock | everyone |
| `issues/{number}` | the owner's backlog | owner |
| `site/live` | the release Live shows | owner writes |

Bytes and streaks are counted from progress each time. Only the total is stored, in `ranking`, for others to see. The browser counts it, so a reader could send a false one.

## Locks

Roadmap files are public but locked. Saving who sees a roadmap gives every roadmap a key of its own (`ownKeys()` in `src/access.js`). Local locks `paths/*.enc` with it, at the latest during Push to Dev. Once Live publishes such files, `firestore.rules` alone decides who gets the key, so a change needs only Save. Files published before that open with the shared key, which every signed-in reader could have saved.

## Running a reader's code

Code runs in the reader's own browser, never on a server, and never in the page itself. SQL and Python run in a worker inside a frame with its own origin and a policy that forbids every connection and eval, so there's no sign-in, saved data or page to reach. The word lists in `box.js` (no `eval`, `open`, `ATTACH`, a second statement and so on) only give clear messages; the frame is what protects. Terraform and Git are read by our own code. What comes back goes through `esc` before it's shown. The test cases are in the browser too, so someone determined could mark a question solved without solving it: don't give Bytes for it without thinking about that.

## Rules that keep it working

- Live's older release reads the same data, so never rename, move or reshape what's saved. Add new places instead.
- A browser may keep a file for ten minutes, so anything that changes sits in a new release folder. Only `dev.json`, `live.json` and Firestore say which one is shown.
- Code in `src/` is plain modules with no framework. A file over about 150 lines is a sign to split it.
- Class names: a page's own parts start with its letters (`l-` board, `st-` settings, `i-` issues, `tg-` tag box). A theme never uses those.

## Add a theme

Copy `src/themes/datastreak.js` and `.css` under a new name, add a line to `src/look.js`, and add a 720 by 450 picture at `assets/themes/<id>.webp`. The theme draws the bar with `ui.nav()`, the landing page and the home page, and sets the values in `src/tokens.css`.

## Add a roadmap

Add it to `src/paths.js`, give `src/units.js` a function that turns its index and saved progress into days or weeks (`dayUnits` fits every day-by-day roadmap), add its colour to `src/themes/focus.css`, add its id to `users/{uid}/{path}` in `firestore.rules`, and put its page in `content/<id>.html` (never committed). `tools/publish.mjs` locks it.

## Checks

`npm run check` builds the site and runs what needs no browser, in seconds. `npm test` runs everything: rules, the whole site in a browser, and Local.
