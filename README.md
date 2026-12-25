# The Data Path

Study paths for data engineers, on GitHub Pages. Readers sign in with GitHub, and each person's progress and notes are saved to their own account.

- **Site:** static files at the root of this repository. `src/` is the source; `npm run build` writes `assets/app.js` and `assets/publish.js`. When you change a script or style, raise the `?v=` number in the HTML files so browsers fetch the new one.
- **Sign-in and storage:** Firebase Authentication (GitHub) and Cloud Firestore, on the free Spark plan.
- **Notes:** each reader's own notes and coloured keywords, at `?p=notes`. Every note has at least one keyword.
- **Search:** `?p=search` looks through both paths and the reader's own notes, in the browser. Each path file carries its own search index, in a JSON block named `tdp-index`.
- **The paths themselves** are not in this repository, because anything here can be read without signing in. The owner uploads them to Firestore from `publish.html`, and `firestore.rules` only serves them to signed-in GitHub users.

## Set up

1. **Firebase project.** In the [Firebase console](https://console.firebase.google.com), create a project on the Spark plan. Add a web app and copy its `firebaseConfig` values into `config.js`. They are public identifiers, not secrets.
2. **Database.** Create a Cloud Firestore database in production mode. Under Rules, paste `firestore.rules` and publish.
3. **GitHub sign-in.** In Firebase, open Authentication, then Sign-in method, then GitHub. Copy the callback URL it shows. In GitHub, [register an OAuth app](https://github.com/settings/applications/new) with that callback URL and the site's address as the homepage. Paste the client ID and client secret into Firebase and save. The secret belongs only there, never in this repository.
4. **Allowed address.** In Authentication, then Settings, then Authorized domains, add `<username>.github.io`.
5. **GitHub Pages.** In the repository, open Settings, then Pages, and deploy from the `main` branch, root folder.
6. **Publish the paths.** Open `/publish.html` on the site, sign in as the owner, and choose `beginner.html` and `roadmap.html`.

The owner is the numeric GitHub user id in `firestore.rules`.

## Test

`npm install`, `npx playwright install chromium`, then `npm test`. It needs Java and runs the rules and the site against local Firebase emulators. The tests that open the real paths only run when `content/` holds them. GitHub's own sign-in window can't run against the emulators, so check that part on the live site.
