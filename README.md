# The Data Path

Study paths for data engineers, on GitHub Pages. Readers sign in with GitHub, and each person's progress and notes are saved to their own account.

- **Site:** static files at the root of this repository. `src/` is the source; `npm run build` writes `assets/app.js` and `assets/publish.js`. When you change a script or style, raise the `?v=` number in the HTML files so browsers fetch the new one.
- **Sign-in and storage:** Firebase Authentication (GitHub) and Cloud Firestore, on the free Spark plan.
- **Notes:** readers take notes on any step, session or project, and see them all at `?p=notes`. Every note has at least one coloured tag. A note's document id starts with its place, `<path>~<place>~`, and tags are stored in the `keywords` collection.
- **Search:** `?p=search` looks through both paths and the reader's own notes, in the browser. Each path file carries its own search index, in a JSON block named `tdp-index`.
- **The paths themselves** are in `paths/`, encrypted, because anything in this repository can be read without signing in. The key that opens them is in Firestore, and `firestore.rules` only gives it to signed-in GitHub users.

## Update a path

Put the readable pages in `content/` (never committed) as `beginner.html` and `roadmap.html`, run `npm run publish-paths`, then commit and push `paths/`.

## Set up

1. **Firebase project.** In the [Firebase console](https://console.firebase.google.com), create a project on the Spark plan. Add a web app and copy its `firebaseConfig` values into `config.js`. They are public identifiers, not secrets.
2. **Database.** Create a Cloud Firestore database in production mode. Under Rules, paste `firestore.rules` and publish.
3. **GitHub sign-in.** In Firebase, open Authentication, then Sign-in method, then GitHub. Copy the callback URL it shows. In GitHub, [register an OAuth app](https://github.com/settings/applications/new) with that callback URL and the site's address as the homepage. Paste the client ID and client secret into Firebase and save. The secret belongs only there, never in this repository.
4. **Allowed address.** In Authentication, then Settings, then Authorized domains, add `<username>.github.io`.
5. **GitHub Pages.** In the repository, open Settings, then Pages, and deploy from the `main` branch, root folder.
6. **Publishing key.** Once only, open `/publish.html` on the site, sign in as the owner and press the button.

The owner is the numeric GitHub user id in `firestore.rules`.

## Test

`npm install`, `npx playwright install chromium`, then `npm test`. It needs Java and runs the rules and the site against local Firebase emulators. The tests that open the real paths only run when `content/` holds them. GitHub's own sign-in window can't run against the emulators, so check that part on the live site.

## Versions

`version.json` and the `?v=` marks in the pages are written by `npm run build` and `npm run publish-paths` (tools/stamp.mjs), so commit them with the rest. An open page checks `version.json` when it loads, when the reader comes back to it, and every ten minutes. It loads a newer version by itself if the reader hasn't started on anything, and otherwise offers it.
