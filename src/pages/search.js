import { db } from "../firebase.js";
import { moveOldNotes } from "../migrate.js";
import { openSearch } from "../search.js";
import { draw, title, ui } from "../shell.js";
export function searchPage() {
  title("Search"); draw('<div id="tdp-search"></div>');
  moveOldNotes(db, ui.user.uid).catch(() => {}).then(() => openSearch(db, ui.user.uid, document.querySelector("#tdp-search"), ui.paths));
}
