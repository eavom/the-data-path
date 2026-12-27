// Every icon and button of the site. A button is always an icon on the left and words on the right.
const P = {
  roadmaps: '<path d="M4 6h9a3.500 3.500 0 0 1 0 7H9a3 3 0 0 0 0 6h11"/><circle cx="4" cy="6" r="1.500"/><path d="m17 16 3 3-3 3"/>',
  board: '<path d="M4 20V11M10 20V4M16 20v-6M21 20H2"/>',
  search: '<circle cx="11" cy="11" r="6.500"/><path d="m16 16 4.500 4.500"/>',
  notes: '<path d="M5 3.500h14v11l-6 6H5z"/><path d="M19 14.500h-6v6M8.500 8h7M8.500 11.500h4"/>',
  issues: '<circle cx="12" cy="12" r="8.500"/><circle cx="12" cy="12" r="2" fill="currentColor"/>',
  settings: '<path d="M4 7h9M18 7h2M4 17h2M11 17h9"/><circle cx="15.500" cy="7" r="2.500"/><circle cx="8.500" cy="17" r="2.500"/>',
  open: '<path d="m6 9.500 6 6 6-6"/>',
  heart: '<path d="M12 20.200C6.500 16.300 3.500 13 3.500 9.300A4.600 4.600 0 0 1 12 6.900a4.600 4.600 0 0 1 8.500 2.400c0 3.700-3 7-8.500 10.900Z"/>',
  menu: '<path d="M4 6h16M4 12h16M4 18h16"/>', plus: '<path d="M12 5v14M5 12h14"/>', check: '<path d="m4.500 12.500 5 5 10-11"/>', close: '<path d="m6 6 12 12M18 6 6 18"/>',
  go: '<path d="M4 12h15M13 6l6 6-6 6"/>', back: '<path d="M20 12H5M11 6l-6 6 6 6"/>', play: '<path d="M7 4.500v15l12.500-7.500z"/>', pause: '<path d="M8 5v14M16 5v14"/>',
  flame: '<path d="M12 21c-4 0-6.500-2.700-6.500-6.300 0-3.200 2-4.900 3.300-7 .4 1.300 1 2 1.900 2.400C10.500 6.900 11.500 4.500 14 3c0 3 4.500 5.500 4.500 11.200C18.500 18.200 16 21 12 21Z"/>',
  // A coin with a 0 and a 1 on it, in its own colours everywhere.
  bytes: '<circle cx="12" cy="12" r="10.500" fill="#ffc23d" stroke="#6b3d00" stroke-width="1.500"/><rect x="6.300" y="8" width="4.600" height="8" rx="2.300" stroke="#6b3d00"/><path d="m13.900 9.600 2.300-1.600v8" stroke="#6b3d00"/>',
  edit: '<path d="M4 20l1-4.500L16.500 4l3.500 3.500L8.500 19z"/>', trash: '<path d="M4 6.500h16M9 6V3.500h6V6M6.500 6.500 7.500 20.500h9l1-14"/>', copy: '<rect x="8.500" y="8.500" width="12" height="12" rx="2"/><path d="M15.500 5.500v-2h-12v12h2"/>',
  down: '<path d="M12 4v11M7 10.500l5 5 5-5M4 20.500h16"/>', up: '<path d="M12 16V5M7 9.500l5-5 5 5M4 20.500h16"/>', out: '<path d="M10 4H5v16h5M14.500 8l4 4-4 4M9.500 12h9"/>',
  theme: '<path d="M12 3.500a8.500 8.500 0 1 0 0 17c1.500 0 2-1 1.700-2.200-.4-1.600.6-2.800 2.300-2.800h1.500c2 0 3-1.300 3-3.300 0-4.900-3.800-8.700-8.500-8.700Z"/><path d="M7.500 12h.01M10 8h.01M14.500 8h.01"/>',
  user: '<circle cx="12" cy="8" r="4"/><path d="M4.500 20.500c1-4 4-6 7.500-6s6.500 2 7.500 6"/>', lock: '<rect x="5" y="10.500" width="14" height="10" rx="2"/><path d="M8.500 10.500V7a3.500 3.500 0 0 1 7 0v3.500"/>', eye: '<path d="M2.500 12C5 7.500 8.300 5.500 12 5.500s7 2 9.500 6.500c-2.500 4.500-5.800 6.500-9.500 6.500S5 16.500 2.500 12Z"/><circle cx="12" cy="12" r="2.500"/>',
  redo: '<path d="M19.500 12a7.500 7.500 0 1 1-2.200-5.300L20 9.500M20 4v5.500h-5.500"/>', filter: '<path d="M4 6h16M7 12h10M10 18h4"/>', clock: '<circle cx="12" cy="12" r="8.500"/><path d="M12 7v5.500l3.500 2"/>', off: '<path d="M4 12h16"/>', list: '<path d="M9 6h11M9 12h11M9 18h11M4.500 6h.01M4.500 12h.01M4.500 18h.01"/>', tag: '<path d="M3.500 4.500v7L12 20l8-8-8.500-8.500h-7z"/><path d="M8 8h.01"/>', test: '<path d="M6 3.500h12v17H6zM9 8.500l1.200 1.200L12.500 7M9 15l1.200 1.200 2.300-2.700M15 9h.01M15 15.500h.01"/>', book: '<path d="M4 5.500c3-1.300 5.700-1 8 1v13c-2.300-2-5-2.300-8-1zM20 5.500c-3-1.300-5.700-1-8 1v13c2.300-2 5-2.300 8-1z"/>', words: '<path d="M4 19 9 6h1l5 13M6 14.500h7M17 10.500h4M19 10.500V19"/>', chat: '<path d="M4 5h16v11h-9l-4.500 4V16H4z"/>', tool: '<path d="M14.500 6.500a4 4 0 0 1 5-2l-2.500 3 .500 1.500 1.500.500 2.500-2.500a4.300 4.300 0 0 1-6 5L9 18.500A2.300 2.300 0 0 1 5.500 15z"/>', cup: '<path d="M7 4h10v5a5 5 0 0 1-10 0zM12 14v4M8 20.500h8M7 5.500H4c0 3 1 4.500 3.200 4.500M17 5.500h3c0 3-1 4.500-3.200 4.500"/>', calendar: '<rect x="4" y="5.500" width="16" height="15" rx="2"/><path d="M4 10.500h16M8.500 3.500v4M15.500 3.500v4"/>', code: '<path d="m8 7-5 5 5 5M16 7l5 5-5 5M13.500 5l-3 14"/>', help: '<circle cx="12" cy="12" r="8.500"/><path d="M9.500 9.500c.200-3 5-3 5 0 0 2-2.500 2-2.500 4M12 16.500h.01"/>', skip: '<path d="M5 5.500v13l9-6.500zM18 5v14"/>',
};
export const icon = (name, size = 18) => `<svg class="ic" viewBox="0 0 24 24" width="${size}" height="${size}" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${P[name] || P.go}</svg>`;
export const label = (name, text) => `${icon(name)}<span>${text}</span>`;
// attrs: anything that goes in the tag, already escaped. With href it's a link that looks the same.
export const btn = (name, text, attrs = "", href) => href === undefined ? `<button type="button" ${attrs.includes("class=") ? attrs : `class="tb" ${attrs}`}>${label(name, text)}</button>` : `<a ${attrs.includes("class=") ? attrs : `class="tb" ${attrs}`} href="${href}">${label(name, text)}</a>`;
// Changes the words of a button that has an icon, and the icon if a name is given.
export function relabel(b, text, name) { if (name) b.querySelector(".ic").outerHTML = icon(name); b.querySelector("span").textContent = text; }
