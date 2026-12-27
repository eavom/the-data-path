// The theme (src/themes/) and light or dark. The choice is known before anything is drawn; my.js carries it to other browsers.
import { BOOT } from "./env.js";
import * as datastreak from "./themes/datastreak.js";
import * as focus from "./themes/focus.js";
import * as trail from "./themes/trail.js";
import * as workbook from "./themes/workbook.js";
import * as skyline from "./themes/skyline.js";
import * as player from "./themes/player.js";
import * as book from "./themes/book.js";
import * as orbit from "./themes/orbit.js";
import * as board from "./themes/board.js";
import * as desktop from "./themes/desktop.js";
import * as departures from "./themes/departures.js";
import * as chat from "./themes/chat.js";
import * as arcade from "./themes/arcade.js";

export const THEMES = [
  ["datastreak", "DataStreak", "The main look. Code lettering and one block of colour per roadmap.", datastreak],
  ["focus", "Focus", "One big colour block with only your next step on it.", focus],
  ["trail", "Trail", "A trail map with a marker where you are.", trail],
  ["workbook", "Workbook", "A spreadsheet with a cell for every day.", workbook],
  ["skyline", "Skyline", "A city whose windows light up as you finish.", skyline],
  ["player", "Player", "A music app with a play bar on every page.", player],
  ["book", "Book", "An open book with coloured tabs.", book],
  ["orbit", "Orbit", "The whole roadmap as one ring.", orbit],
  ["board", "Board", "Sticky notes: done, today, next and later.", board],
  ["desktop", "Desktop", "A desktop with windows you can move.", desktop],
  ["departures", "Departures", "An airport board and a boarding pass.", departures],
  ["chat", "Chat", "A guide who talks you through it.", chat],
  ["arcade", "Arcade", "A pixel game where every day is a level.", arcade],
].map(([id, name, about, look]) => ({ id, name, about, look }));

const KEY = "tdp-look";
const read = () => { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch { return {}; } };
export const chosen = () => { const s = read(); return { theme: THEMES.some(t => t.id === s.theme) ? s.theme : "datastreak", mode: ["light", "dark"].includes(s.mode) ? s.mode : "auto" }; };
export const choose = v => { try { localStorage.setItem(KEY, JSON.stringify({ ...chosen(), ...v })); } catch { /* storage may be blocked */ } };
export function showMode() { const { mode } = chosen(), e = document.documentElement; if (mode === "auto") delete e.dataset.theme; else e.dataset.theme = mode; }

// Resolves with the theme's pages once its styles are here.
export async function dress() {
  const { theme } = chosen(); showMode();
  document.documentElement.dataset.look = theme;
  await new Promise(ok => { const l = Object.assign(document.createElement("link"), { rel: "stylesheet", href: `${BOOT.base}themes/${theme}.css`, onload: ok, onerror: ok }); document.head.append(l); });
  return { ...THEMES.find(t => t.id === theme).look };
}
