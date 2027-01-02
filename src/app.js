// Starts the site: who's reading, which page they asked for, and in which theme. docs/MAP.md says what every file is for.
import { onAuthStateChanged } from "firebase/auth";
import { BOOT, isOwner, onDev } from "./env.js";
import { auth, configured, db } from "./firebase.js";
import { dress } from "./look.js";
import { boardPage } from "./pages/board.js";
import { homePage } from "./pages/home.js";
import { issuesPage } from "./pages/issues.js";
import { landingPage, turnAway } from "./pages/landing.js";
import { notesPage } from "./pages/notes.js";
import { pathPage } from "./pages/path.js";
import { practicePage } from "./pages/practice.js";
import { readerPage } from "./pages/reader.js";
import { sharedPage } from "./pages/shared.js";
import { squadsPage } from "./pages/squads.js";
import { searchPage } from "./pages/search.js";
import { settingsPage } from "./pages/settings.js";
import { startBell } from "./bell.js";
import { PATHS } from "./paths.js";
import { welcome } from "./profile.js";
import { syncIssues } from "./issues.js";
import { keepBackup } from "./backup.js";
import { meet, now, page, settle, ui, unsaved } from "./shell.js";
import { watchVersion } from "./update.js";

// ?p=… and its page. Everything else is a roadmap's id, or the home page.
const PAGES = { board: ["your Learning Board", boardPage], practice: ["Practice", practicePage], notes: ["your notes", notesPage], search: ["search", searchPage], settings: ["settings", settingsPage], reader: ["this profile", readerPage], squads: ["Squads", squadsPage], note: ["this note", sharedPage], issues: ["the issues", issuesPage] };

addEventListener("beforeunload", e => { if (unsaved() && !now.leaving) e.preventDefault(); });
watchVersion({ db, settle });

const dressed = dress();
let shown;
async function start(user) {
  now.look = await dressed;
  if (onDev && !(user && isOwner(user))) return turnAway(user);
  const path = PATHS.find(p => p.id === page), own = PAGES[page];
  if (!user) return landingPage(path ? `Sign in to open the ${path.name}.` : own ? `Sign in to open ${own[0]}.` : "");
  await meet(user);
  if (!ui.my.data.profile.done) { await ui.my.ready; if (!ui.my.data.profile.done) await welcome(); }
  startBell();
  if (path) await pathPage(path);
  else if (own && (page !== "issues" || ui.owner)) own[1]();
  else homePage();
  if (ui.owner && BOOT.local) { syncIssues(db).catch(() => {}); keepBackup(db, user.uid).catch(() => {}); }
}
if (!configured) dressed.then(look => { now.look = look; landingPage("Sign-in isn't set up yet."); });
else onAuthStateChanged(auth, user => {
  const uid = user ? user.uid : null;
  if (shown !== undefined) { if (shown !== uid) { now.store = now.nb = null; if (onDev && !uid) location.replace(BOOT.root); else location.reload(); } return; }
  shown = uid; start(user);
});
