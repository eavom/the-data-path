// Avatars: people drawn from ten parts. Only one letter for each part is stored, such as "cbdaaebacf", and the drawings are our own.
// In order: ground, skin, hair, its colour, eyes, mouth, glasses or headphones, beard or earrings, clothes, their colour.
const GROUND = [["#eef4fd", "#c3d6f3"], ["#fff5e2", "#f3d9a8"], ["#f3efff", "#d2c5f6"], ["#eaf7f0", "#bfe0cd"], ["#fff0f0", "#f4c9cd"], ["#e6f7fa", "#b2dfe8"], ["#fbf6e9", "#d9dfb4"], ["#f2f3f6", "#c9cfda"]];
const SKIN = ["#ffdcc2", "#f6c7a2", "#eab38a", "#d99c6c", "#c08150", "#a0673e", "#7f4e30", "#5d3825"];
const HAIR = ["#251b1c", "#43291f", "#6b4028", "#98622f", "#cf9d52", "#ecd9a6", "#b5482a", "#8f929b"];
const CLOTH = ["#2f6fdf", "#0f8579", "#ee6352", "#7a4fd0", "#f0b429", "#e0528f", "#26344f", "#f1f3f7", "#4aa564", "#6fc0e8"];
const mix = (a, b, k) => "#" + [1, 3, 5].map(i => Math.round(parseInt(a.slice(i, i + 2), 16) * (1 - k) + parseInt(b.slice(i, i + 2), 16) * k).toString(16).padStart(2, "0")).join("");
const light = (c, k) => mix(c, "#ffffff", k), dark = (c, k) => mix(c, "#1a0d12", k);
const line = (d, c, w = 1.8) => `<path d="${d}" fill="none" stroke="${c}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`;
const p = (d, f = "url(#h)") => `<path d="${d}" fill="${f}"/>`, dots = (list, f = "url(#h)") => list.map(([x, y, r]) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${f}"/>`).join("");

const CAP = "M30.5 47C27 26 37 17 50 17s23 9 19.5 30C68 37 62 30.5 50 30.500S32 37 30.5 47Z", PART = "M30 50c1-13 9-17 20-24 11 7 19 11 20 24 5-20-3-34-20-34S25 30 30 50Z", LONG = "M50 14c-19 0-26 15-25 33 0 14-1 27-4 41h58c-3-14-4-27-4-41 1-18-6-33-25-33Z";
// [behind the head, in front of it]. The first ten are offered to women, the others to men; "browse all" has both. f: the colour of a scarf, turban or hat.
const STYLE = [
  () => [p(LONG), p(PART)],
  () => [p("M50 14c-18 0-27 14-27 33 0 8-1 13-3 18 6 5 14 5 19 3h22c5 2 13 2 19-3-2-5-3-10-3-18 0-19-9-33-27-33Z"), p("M29.5 45C28 27 37 18.5 50 18.500S72 27 70.5 45c-5-6-11-8-20.5-8s-15.5 2-20.5 8Z")],
  () => [dots([[29, 27, 12], [40, 18, 12], [53, 15, 12], [66, 21, 12], [74, 34, 12], [76, 49, 12], [71, 62, 11], [24, 41, 12], [24, 55, 12], [31, 65, 10]]) + p("M28 25h44v42H28Z"), dots([[34, 31, 6.5], [42, 26, 7], [51, 24, 7.5], [60, 27, 7], [67, 33, 6]])],
  () => [dots([[50, 10, 9]]), p(CAP) + line("M44 16c3 2 9 2 12 0", "url(#d)", 2)],
  () => [p("M62 20c18-5 25 14 21 32-2 10-1 16 2 22-9 2-15-5-14-16 1-13-1-20-9-26Z"), p("M30 47c-4-19 5-30 21-30s23 11 19 30c-1-9-5-14-11-17-9 6-22 4-29 17Z")],
  () => [p("M50 14c-20 0-27 13-26 27 0 7-5 9-4 17 0 6-4 9-1 16 2 6 0 9 3 13h56c3-4 1-7 3-13 3-7-1-10-1-16 1-8-4-10-4-17 1-14-6-27-26-27Z"), p("M29.5 48C25 28 38 15 54 17c14 2 20 14 16 31-1-9-7-13-13-20-6 8-22 8-27.5 20Z")],
  () => ["", p("M29.5 47c-6-18 5-33 23-32 17 1 23 16 18 33-1-6-3-10-6-13-10 3-19 1-25-5-3 6-8 9-10 17Z")],
  () => [p("M30 24h40v26H30Z"), p(PART) + [27, 73].map(x => [54, 62, 70, 78].map((y, i) => `<ellipse cx="${x}" cy="${y}" rx="${5.4 - i * 0.5}" ry="5" fill="url(#h)"/>`).join("") + `<rect x="${x - 3}" y="82" width="6" height="3" rx="1.5" fill="#f0b429"/>`).join("")],
  f => [p("M50 12c-19 0-28 15-27 34 0 17-5 27-10 38h74c-5-11-10-21-10-38 1-19-8-34-27-34Z", f), `<path fill-rule="evenodd" d="M50 13c-18 0-26 13-25 32 0 18 7 32 25 36 18-4 25-18 25-36 1-19-7-32-25-32Zm0 13c11 0 17 8 17 21 0 14-7 22-17 22s-17-8-17-22c0-13 6-21 17-21Z" fill="${f}"/>` + line("M34 71c8 7 24 9 37 3M29 32c4-9 11-13 20-14", dark(f, 0.22), 1.4)],
  () => [dots([[29, 19, 10.5], [71, 19, 10.5]]), p(PART)],
  () => ["", p("M31 43c-3-14 2-24 19-24s22 10 19 24c-1-6-2-9-4-12-10-3-20-3-30 0-2 3-3 6-4 12Z")],
  () => ["", p("M31 45c-5-9-4-19 4-23 5-10 32-15 36 1 3 6 1 15-2 22 0-7-2-11-5-14-9 3-19 2-26-1-4 4-6 8-7 15Z") + line("M42 20c8-4 17-4 23 1", "url(#d)", 1.5)],
  () => ["", dots([[33, 34, 5.5], [34, 26, 7], [42, 20, 7.5], [52, 18, 8], [61, 21, 7.5], [67, 28, 6.5], [68, 36, 4.5], [47, 27, 6], [57, 27, 6]])],
  () => ["", p("M30.5 46C25 28 36 15 53 16.500c15 1 21 13 16.5 29.5-1-7-3-11-6-14-8 0-17-1-23-7-1 7-8 10-10 21Z")],
  () => ["", `<ellipse cx="43" cy="29" rx="8" ry="3.5" fill="#fff" opacity=".22" transform="rotate(-18 43 29)"/>`],
  () => ["", p("M31 45c-4-9-4-17-1-22l-3-5 7 1 2-6 6 4 4-7 6 6 7-5 2 7 7-2-1 7 5 2-3 5c2 5 1 10-1 15-1-6-3-10-6-13l-5 3-5-4-6 4-5-4-6 4c-2 3-3 6-4 10Z")],
  f => ["", p("M29 40C22 20 36 8 51 9c17-1 28 14 20 31-5-9-12-13-21-10-9-3-16 1-21 10Z", f) + line("M50 30c-3-8-1-15 6-20M50 30c8-7 14-9 21-6M50 30c-7-7-13-9-21-5M36 13c4 3 9 8 14 17", dark(f, 0.24), 1.4)],
  () => [dots([[50, 11, 6.5]]), p("M31 44c-4-16 3-27 19-27s23 11 19 27c-2-8-7-13-19-13s-17 5-19 13Z") + line("M41 21c2 3 3 6 3 10M59 21c-2 3-3 6-3 10", "url(#d)", 1.2)],
  () => [p("M50 15c-18 0-25 12-24 27 1 9-2 15-4 21 5 3 11 3 15 0h26c4 3 10 3 15 0-2-6-5-12-4-21 1-15-6-27-24-27Z"), p("M30 48c0-12 5-17 17-23 2 6 16 8 23 23 4-20-4-32-20-32S26 28 30 48Z")],
  f => ["", p("M29 36c-3-17 6-25 21-25s24 8 21 25Z", f) + `<rect x="27" y="30" width="46" height="9.5" rx="4.7" fill="${dark(f, 0.2)}"/>` + line("M36 31v7M43 31v7M50 31v7M57 31v7M64 31v7", light(f, 0.12), 1)],
];
const COVER = [8, 16, 19]; // these hide the ears or the forehead, so hair colour shows only in brows and beard
const INK = "#2a1a20";
const eye = x => `<circle cx="${x}" cy="47" r="2.7" fill="${INK}"/><circle cx="${x + 0.9}" cy="46" r=".9" fill="#fff"/>`, shut = x => line(`M${x - 3.2} 48q3.2-4 6.4 0`, INK, 1.9), lash = x => line(x < 50 ? `M${x - 2.4} 45.500l-2-1.2` : `M${x + 2.4} 45.500l2-1.2`, INK, 1.2);
const EYES = [() => eye(42) + eye(58), () => shut(42) + shut(58), () => eye(42) + shut(58), () => eye(42) + eye(58) + lash(42) + lash(58), s => [42, 58].map(x => `<ellipse cx="${x}" cy="47" rx="4" ry="3.4" fill="#fff"/><circle cx="${x + 0.6}" cy="47.2" r="2.3" fill="${INK}"/>` + line(`M${x - 4} 45.600q4-3 8 0`, dark(s, 0.55), 1.3)).join(""), () => [42, 58].map(x => `<circle cx="${x + 0.8}" cy="47" r="2.6" fill="${INK}"/><circle cx="${x + 1.8}" cy="46.2" r=".8" fill="#fff"/>`).join("")];
const open = (d, teeth, tongue) => `<clipPath id="m"><path d="${d}"/></clipPath><path d="${d}" fill="#6b1f2c"/><g clip-path="url(#m)"><path d="${teeth}" fill="#fff"/><ellipse cx="50" cy="${tongue}" rx="5" ry="3" fill="#ee7482"/></g>`;
const MOUTH = [s => line("M44.5 58q5.5 4.5 11 0", dark(s, 0.55), 1.8), () => open("M43 56.500h14c0 5-3 7.5-7 7.500s-7-2.5-7-7.500Z", "M42 56h16v2.600H42Z", 64), () => open("M45.5 57h9c0 3.5-2 5.5-4.5 5.500S45.5 60.5 45.5 57Z", "", 62.5), s => line("M45 59.500q5 1.5 10-2", dark(s, 0.55), 1.8), () => `<path d="M43 56.500q7 2.5 14 0c0 4-3 6-7 6s-7-2-7-6Z" fill="#fff" stroke="#8b4a4a" stroke-width=".9"/>`, s => line("M46 58.500q4 2.5 8 0", dark(s, 0.55), 1.8)];
const frame = (d, c = "#2b3344", f = "#ffffff30") => `<g fill="${f}" stroke="${c}" stroke-width="1.7">${d}</g>` + line("M48.2 46q1.8-1.5 3.6 0M34.5 45.500l-3.5-1M65.5 45.500l3.5-1", c, 1.5);
const EXTRA = ["", "", frame('<circle cx="42" cy="47" r="6.6"/><circle cx="58" cy="47" r="6.6"/>', "#8a5a2b"), frame('<rect x="35" y="41.5" width="13.4" height="10.5" rx="3"/><rect x="51.6" y="41.5" width="13.4" height="10.5" rx="3"/>'), line("M29 44C27 6 73 6 71 44", "#2b3344", 3.2) + '<rect x="24.5" y="41" width="8" height="14" rx="4" fill="#ee6352"/><rect x="67.5" y="41" width="8" height="14" rx="4" fill="#ee6352"/>', frame('<path d="M35 42h13.500v4.500a6 6 0 0 1-6 6h-1.500a6 6 0 0 1-6-6ZM51.5 42H65v4.500a6 6 0 0 1-6 6h-1.500a6 6 0 0 1-6-6Z"/>', "#20242e", "#20242e")];
const FULL = "M31 47c0 17 5 26 19 26s19-9 19-26c-2 5-4 7-7 7-4-2-8-2-12 0-4-2-8-2-12 0-3 0-5-2-7-7Z", STACHE = "M50 53.500c-4-2-9 0-10 3.5 4 .5 7 0 10-1.5 3 1.5 6 2 10 1.5-1-3.5-6-5.5-10-3.500Z";
const BEARD = [() => "", () => "", h => `<path d="${FULL}" fill="${h}" opacity=".26"/>`, h => p(FULL, h) + "MOUTH", h => "MOUTH" + p(STACHE, h), h => p("M43 63c1-3 13-3 14 0 1 6-2 10.5-7 10.500S42 69 43 63Z", h) + p(STACHE, h) + "MOUTH"];
const both = t => [31, 69].map(x => t.replaceAll("X", x)).join(""), EARS = ["", "", both('<circle cx="X" cy="56.5" r="3.4" fill="none" stroke="#e8ad2e" stroke-width="1.4"/>'), both('<circle cx="X" cy="53.5" r="1.5" fill="#fff" stroke="#c9d1da" stroke-width=".4"/>'), both('<path d="M X 53 l1.8 4.500h-3.600Z" fill="#e0528f"/>'), ""];
const BODY = "M11 101c0-15 10-21 28-24 4 6 18 6 22 0 18 3 28 9 28 24Z";
const WEAR = [
  c => p(BODY, "url(#c)") + line("M38.5 77c4 7.5 19 7.5 23 0", dark(c, 0.22), 2.2),
  c => p(BODY, "url(#c)") + p("M36 77c-4 1-6 4-5 7 9 8 29 8 38 0 1-3-1-6-5-7-5 7-23 7-28 0Z", dark(c, 0.16)) + line("M43 87v8M57 87v8", light(c, 0.75), 1.8),
  c => p(BODY, "url(#c)") + p("M40 74.5 50 85l-8 6-6.5-13ZM60 74.5 50 85l8 6 6.5-13Z", light(c, 0.55)) + line("M50 87v14", dark(c, 0.25), 1.2),
  c => p(BODY, c === "#f1f3f7" ? "#26344f" : "#f7f8fb") + p("M11 101c0-15 10-21 27-24l6 24ZM89 101c0-15-10-21-27-24l-6 24Z", "url(#c)") + p("M38 77l-6 6 5 3-3 4 10 11ZM62 77l6 6-5 3 3 4-10 11Z", dark(c, 0.2)),
  (c, s) => p(BODY, "url(#c)") + p("M39.5 76 50 90l10.5-14Z", s) + line("M39 77l11 14 11-14", dark(c, 0.25), 2),
  c => p(BODY, "url(#c)") + p("M39 74.500c5 5 17 5 22 0l1.5 4.500c-7 5-18 5-25 0Z", dark(c, 0.2)) + line("M50 82v19", dark(c, 0.25), 1.2) + dots([[50, 87, 1.1], [50, 93, 1.1]], light(c, 0.6)),
];
const SIZES = [GROUND, SKIN, STYLE, HAIR, EYES, MOUTH, EXTRA, BEARD, WEAR, CLOTH].map(s => s.length), HALF = STYLE.length / 2;

export const AVATAR = /^[a-t]{10}$/;
// who: "woman" or "man" for the ones drawn that way, anything else for all of them.
export function randomAvatar(who) {
  const n = SIZES.map(s => Math.floor(Math.random() * s));
  if (who === "woman" || who === "man") n[2] = n[2] % HALF + (who === "man" ? HALF : 0);
  if (n[2] < HALF && n[1] > 5 && n[3] === 5) n[3] = 0;
  if (n[7] === 2 && n[2] < HALF) n[7] = 3;
  if (n[6] === 4 && COVER.includes(n[2])) n[6] = 0; // no headphones over a scarf or a hat
  return n.map(i => String.fromCharCode(97 + i)).join("");
}
const image = (box, svg, size) => `<img class="av" src="data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="${box}">${svg}</svg>`).replace(/'/g, "%27")}" alt="" width="${size}" height="${size}">`;
const fade = (id, a, b, more = "") => `<linearGradient id="${id}" ${more || 'x1="0" y1="0" x2="0" y2="1"'}><stop stop-color="${a}"/><stop offset="1" stop-color="${b}"/></linearGradient>`;
// Anything that isn't ten letters of ours is drawn as the mask that anonymous readers wear.
export function avatar(code, size = 40) {
  if (!AVATAR.test(code || "")) return image("0 0 64 64", `<rect width="64" height="64" fill="#8893a0"/><path d="M8 25c8-4 17-3 24 1 7-4 16-5 24-1 1 12-4 20-13 20-5 0-8-3-11-6-3 3-6 6-11 6-9 0-14-8-13-20Z" fill="#131a22"/><path d="M15 33q6-5 12 0-6 5-12 0ZM37 33q6-5 12 0-6 5-12 0Z" fill="#fff"/>`, size);
  const n = [...code].map((x, i) => (x.charCodeAt(0) - 97) % SIZES[i]), s = SKIN[n[1]], h = HAIR[n[3]], c = CLOTH[n[9]], [g1, g2] = GROUND[n[0]], man = n[2] >= HALF, trim = COVER.includes(n[2]) ? HAIR[n[3] % 3] : h;
  const [back, front] = STYLE[n[2]](CLOTH[(n[9] + 3) % CLOTH.length]), mouth = MOUTH[n[5]](s), beard = man ? BEARD[n[7]](dark(trim, 0.12)) : "", brow = n[1] > 5 && n[3] < 2 ? "#160d0e" : dark(trim, 0.18);
  return image("0 0 100 100", `<defs>${fade("g", g1, g2, 'x1="0" y1="0" x2="1" y2="1"')}${fade("h", light(h, 0.13), dark(h, 0.3))}${fade("d", dark(h, 0.35), dark(h, 0.35))}${fade("c", light(c, 0.1), dark(c, 0.14))}<radialGradient id="s" cx=".38" cy=".3" r=".85"><stop stop-color="${light(s, 0.2)}"/><stop offset=".6" stop-color="${s}"/><stop offset="1" stop-color="${dark(s, 0.16)}"/></radialGradient></defs>`
    + `<rect width="100" height="100" fill="url(#g)"/>${back}<path d="M41 60h18v17c-4 6-14 6-18 0Z" fill="${dark(s, 0.12)}"/><path d="M41 68c5 5 13 5 18 0v-5H41Z" fill="${dark(s, 0.26)}"/>${WEAR[n[8]](c, dark(s, 0.08))}`
    + (n[2] === 8 ? "" : `<circle cx="31" cy="49" r="4.5" fill="${dark(s, 0.08)}"/><circle cx="69" cy="49" r="4.5" fill="${dark(s, 0.1)}"/>`)
    + `<path d="M50 23c-13 0-19 9-19 23 0 16 8 26 19 26s19-10 19-26c0-14-6-23-19-23Z" fill="url(#s)"/><ellipse cx="37.5" cy="55" rx="4" ry="2.8" fill="#f0506a" opacity=".2"/><ellipse cx="62.5" cy="55" rx="4" ry="2.8" fill="#f0506a" opacity=".2"/>`
    + (beard.includes("MOUTH") ? beard.replace("MOUTH", mouth) : beard + mouth) + line("M48.3 52.500q1.7 1.3 3.4 0", dark(s, 0.34), 1.6) + EYES[n[4]](s) + line("M38 41q4-2.8 8-.8M54 40.200q4-2 8 .8", brow, man ? 2.3 : 1.7)
    + front + (man || n[2] === 8 ? "" : EARS[n[7]]) + EXTRA[n[6]], size);
}
