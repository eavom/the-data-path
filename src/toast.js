// A short message at the bottom that goes away by itself, for something that happened while the reader looks elsewhere.
import { esc } from "./firebase.js";
let gone;
export function toast(text) {
  document.querySelector("#tdp-toast")?.remove(); clearTimeout(gone);
  const e = document.createElement("div"); e.id = "tdp-toast"; e.setAttribute("role", "status"); document.body.append(e);
  e.innerHTML = esc(text); gone = setTimeout(() => e.remove(), 5000);
}
