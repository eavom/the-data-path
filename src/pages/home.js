// The home page is the theme's own (src/themes/).
import { draw, now, title, ui } from "../shell.js";
export function homePage() { title(); draw(now.look.home(ui), "", true); now.look.onHome?.(ui); }
