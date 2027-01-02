# DataStreak

Roadmaps for data engineers, on GitHub Pages. (The address and the repository are still called the-data-path.) Readers sign in with GitHub, and each person's progress and notes are saved to their own account.

[docs/MAP.md](docs/MAP.md) says where everything is.

- **Site:** static files on GitHub Pages. `src/` is the source. `boot.js` starts the site from one release in `releases/`.
- **Sign-in and storage:** Firebase Authentication (GitHub) and Cloud Firestore, on the free Spark plan.
- **Notes:** readers take notes on any step, session or project, and see them all at `?p=notes`. Every note has at least one coloured tag. A note's document id starts with its place, `<path>~<place>~`, and tags are stored in the `keywords` collection.
- **Squads and mentions:** a note can mention people and Squads with @. They get a notification and can read that one note; every other note stays private. Everyone is in @alldatastreakusers, enrolling in a roadmap puts a reader in that roadmap's Squad, and readers make their own at `?p=squads`. The owner renames Squads and adds or removes people at `?p=squads&manage=1`.
- **Search:** `?p=search` looks through both paths and the reader's own notes, in the browser. Each path file carries its own search index, in a JSON block named `tdp-index`.
- **The paths themselves** are in `paths/`, encrypted, because anything in this repository can be read without signing in. The key that opens them is in Firestore, and `firestore.rules` only gives it to signed-in GitHub users.

## Update a path

Put the readable pages in `content/` (never committed) as `<id>.html`, one per roadmap in `src/paths.js`, run `npm run publish-paths`, then commit and push. That updates Dev.

## Set up

1. **Firebase project.** In the [Firebase console](https://console.firebase.google.com), create a project on the Spark plan. Add a web app and copy its `firebaseConfig` values into `config.js`. They are public identifiers, not secrets.
2. **Database.** Create a Cloud Firestore database in production mode. Under Rules, paste `firestore.rules` and publish.
3. **GitHub sign-in.** In Firebase, open Authentication, then Sign-in method, then GitHub. Copy the callback URL it shows. In GitHub, [register an OAuth app](https://github.com/settings/applications/new) with that callback URL and the site's address as the homepage. Paste the client ID and client secret into Firebase and save. The secret belongs only there, never in this repository.
4. **Allowed address.** In Authentication, then Settings, then Authorized domains, add `<username>.github.io`.
5. **GitHub Pages.** In the repository, open Settings, then Pages, and deploy from the `main` branch, root folder.
6. **Publishing key.** Once only, open `/publish.html` on the site, sign in as the owner and press the button.

The owner is the numeric GitHub user id in `firestore.rules`.

## Firebase rules

A change to `firestore.rules` on `main` is published to Firebase by GitHub Actions. It needs a service account whose only role is Firebase Rules Admin. Its JSON key is the secret `FIREBASE_RULES_KEY` of the environment `firebase-rules`, which only `main` may use. Whoever holds that key can open up the database, so it belongs nowhere else. The rules are shared by Dev and Live, so they change for both at once.

## Test

`npm install`, `npx playwright install chromium`, then `npm test`. `npm run check` is the quick one, without a browser. The full one needs Java and runs the rules and the site against local Firebase emulators. The tests that open the real paths only run when `content/` holds them. GitHub's own sign-in window can't run against the emulators, so check that part on the live site.

## Local

Local runs the site on your own computer, before anything goes to GitHub. It needs [Node.js](https://nodejs.org).

- **Start it:** double-click `start-local.cmd` on Windows, or run `npm ci --omit=dev` once and then `npm start`. It opens `http://localhost:5317`. Close its window to stop it.
- **Change something:** save a file in `src/` or `content/`, and the open page loads the new version. Nothing is committed or pushed. The green pill at the bottom right counts the changed files.
- **Branches:** press the pill and pick one, or make a new one. Work stays on the branch it was made on: it's committed there, on this computer, when another is picked. An older branch gets `main`'s newest changes when it's opened. A new branch takes along what isn't committed yet.
- **Local itself:** when the code under `tools/` changes, Local starts itself again. You never have to restart it.
- **Issues:** the owner's backlog, at `?p=issues`, is also kept as files in `content/issues/`, one per number. They never go into git. Editing a file there changes the issue.
- **Backups:** once a day, the owner's own data is saved in `content/backups/`. Restore one in Settings.
- **On `main`, Push to Dev:** it lists the files, asks once, then commits them, takes in what's new on GitHub, makes the release and pushes it. `npm run to-dev` does the same. If any of it fails, nothing changes on Dev and your changes are still there.
- **On any other branch, Push to main:** it puts the branch into `main` on this computer. Nothing goes to GitHub. Open `main` to push it to Dev.
- **Same account and data:** you sign in with GitHub as usual. Progress and notes are the ones Dev and Live use.
- **Only your computer can open it**, and it can't go live. Live still comes from Dev.

`tools/local/server.mjs` is the server, `tools/local.mjs` keeps it running, `tools/git.mjs`, `branch.mjs` and `to-dev.mjs` do the git work, and `tools/local/` adds the pill, which is Dev's own (`src/pill.js`). The rest of the site doesn't know about Local.

## Dev and Live

Both are served from this repository and share sign-in, progress and notes. `/` is Live and `/dev/` is Dev. Each shows one release, a folder in `releases/` that never changes once it's made.

- **Change something:** use Local's **Push to Dev**, or do its steps by hand on `main`: `npm run release` builds the site and points Dev at it through `dev.json`. Commit and push. Live doesn't change.
- **Only `main` goes to Dev, and only `main` goes Live.** `npm run release`, `to-dev` and `go-live` refuse any other branch.
- **Branches:** the owner picks a branch in Dev's pill, or opens `/dev/?branch=name`. Only branches released before this rule are there, as they were then. Dev offers **Push to main** on them: it asks GitHub for a one-time key, then creates the ref `merge-into-main/<branch>`, and `.github/workflows/merge-branch.yml` merges the branch, builds `main`'s release and puts it on Dev. Live doesn't change. A deleted branch leaves the list at the next release.
- **Go live:** only from `main`. The owner presses Go Live in Dev, which writes the release's id to `site/live` in Firestore. Or run `npm run go-live`, then commit and push `live.json`. The later of the two counts. `npm run go-live -- <id>` puts an older release back.
- **Themes:** every reader picks one in Settings. They're in `src/themes/`, and all of them are in every release.
- **While Live changes:** open pages fetch the new files, cover themselves with a notice, let saves finish, keep unfinished work and reload. If any of that fails, the page is given back and tries again later.
- **Shared data:** Live keeps reading what Dev writes, so a change in Dev must not rename, move or reshape saved data in a way Live's release can't read. `firestore.rules` is shared too.
- **Files outside releases:** `index.html`, `dev/index.html`, `publish.html`, `boot.js` and `config.js` are used by Live directly. Changing them changes Live as soon as they're pushed.
- **Dev is not secret:** the switch shows only for the owner, and Dev sends other people to Live, but its files are in this public repository.

