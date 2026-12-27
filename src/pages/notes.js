import { db } from "../firebase.js";
import { moveOldNotes } from "../migrate.js";
import { openNotebook } from "../notebook.js";
import { openNotes } from "../notes.js";
import { draw, now, params, title, ui } from "../shell.js";
export function notesPage() {
  title("Notes"); draw('<div id="tdp-notes"></div>');
  moveOldNotes(db, ui.user.uid).catch(() => {}); // tried again on the next visit
  now.nb = openNotebook(db, ui.user.uid);
  openNotes(db, now.nb, document.querySelector("#tdp-notes"), params, ui.paths);
}
