// Avatars drawn from six letters: ground, shape, its colour, eyes, mouth and what's on top. Only the letters are stored.
const GROUND = ["#ffd166", "#9ad7c9", "#b9c8ff", "#ffb4a2", "#d7f08a", "#e3c1f5", "#8fd3f4", "#f3e2c7", "#2b3a55", "#5a2a4a"], SKIN = ["#ff6b4a", "#1c64d9", "#00807e", "#7b3fc4", "#e0428a", "#131a22", "#f5f1e8", "#f0a500", "#3f8f3a", "#8a4b2a"];
const SHAPE = ['<circle cx="32" cy="38" r="19"/>', '<rect x="13" y="20" width="38" height="36" rx="9"/>', '<path d="M32 17c15 0 21 14 21 26 0 9-6 14-21 14s-21-5-21-14c0-12 6-26 21-26Z"/>', '<path d="M32 16 53 28v20L32 60 11 48V28z" stroke-width="5" stroke-linejoin="round"/>', '<path d="M12 58V36a20 20 0 0 1 40 0v22l-7-6-6 6-7-6-7 6-6-6z"/>', '<path d="M10 40a22 17 0 1 1 44 0 22 17 0 1 1-44 0Z"/>'];
const w = (x, y, r) => `<circle cx="${x}" cy="${y}" r="${r}" fill="#fff"/>`, d = (x, y, r) => `<circle cx="${x}" cy="${y}" r="${r}" fill="#131a22"/>`, line = (p, c = "#131a22") => `<path d="${p}" fill="none" stroke="${c}" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>`;
const EYES = [w(24, 36, 6) + w(40, 36, 6) + d(25, 37, 3) + d(41, 37, 3), w(32, 35, 9) + d(33, 36, 4.5), `<rect x="16" y="30" width="32" height="12" rx="6" fill="#fff"/>` + d(25, 36, 3) + d(39, 36, 3), w(24, 36, 6) + w(40, 36, 6) + line("M20.5 37q3.5-4 7 0M36.5 37q3.5-4 7 0"), `<path d="M15 30h15v8a4 4 0 0 1-4 4h-7a4 4 0 0 1-4-4zM34 30h15v8a4 4 0 0 1-4 4h-7a4 4 0 0 1-4-4zM29 32h6" fill="#131a22" stroke="#fff" stroke-width="2"/>`, w(22, 35, 5) + w(32, 33, 5) + w(42, 35, 5) + d(22, 36, 2.4) + d(32, 34, 2.4) + d(42, 36, 2.4)];
const MOUTH = [line("M26 47q6 5 12 0", "#fff"), `<path d="M25 46h14a7 6 0 0 1-14 0Z" fill="#fff"/>`, line("M27 48h10", "#fff"), `<circle cx="32" cy="48" r="3.5" fill="#fff"/>`, line("m24 47 4 3 4-3 4 3 4-3", "#fff"), `<rect x="25" y="45" width="14" height="6" rx="2" fill="#fff"/><path d="M29.5 45v6M34.5 45v6" stroke="#131a22" stroke-width="1.5"/>`];
const TOP = ["", `<path d="M32 18V8" stroke="C" stroke-width="3"/><circle cx="32" cy="7" r="4" fill="C"/>`, `<path d="m14 28-1-17 13 9zM50 28l1-17-13 9z" fill="C"/>`, `<path d="M14 24a18 13 0 0 1 36 0h9v4H14z" fill="#131a22" stroke="#fff" stroke-width="1.5"/>`, `<path d="M20 20v-6M28 18V8M36 18v-8M44 20V5" stroke="C" stroke-width="4.5" stroke-linecap="round"/>`, `<path d="m19 21-2-13 8 5 7-8 7 8 8-5-2 13z" fill="#ffc23d" stroke="#6b3d00" stroke-width="1.5"/>`];
const SETS = [GROUND, SHAPE, SKIN, EYES, MOUTH, TOP];

export const AVATAR = /^[a-j]{6}$/;
export function randomAvatar() {
  const p = SETS.map(s => Math.floor(Math.random() * s.length));
  if (p[2] === 5 && p[0] > 7) p[0] -= 8; // dark on dark
  if (p[2] === 6 && p[0] < 8) p[2] = 3; // white eyes and mouth need a colour behind them
  return p.map(n => String.fromCharCode(97 + n)).join("");
}
const image = (svg, size, cls) => `<img class="${cls}" src="data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">${svg}</svg>`).replace(/'/g, "%27")}" alt="" width="${size}" height="${size}">`;
// Anything that isn't six letters of ours is drawn as the mask that anonymous readers wear.
export function avatar(code, size = 40) {
  if (!AVATAR.test(code || "")) return image(`<rect width="64" height="64" fill="#8893a0"/><path d="M8 25c8-4 17-3 24 1 7-4 16-5 24-1 1 12-4 20-13 20-5 0-8-3-11-6-3 3-6 6-11 6-9 0-14-8-13-20Z" fill="#131a22"/><path d="M15 33q6-5 12 0-6 5-12 0ZM37 33q6-5 12 0-6 5-12 0Z" fill="#fff"/>`, size, "av");
  const [g, s, c, e, m, t] = [...code].map((x, i) => SETS[i][(x.charCodeAt(0) - 97) % SETS[i].length]);
  return image(`<rect width="64" height="64" fill="${g}"/>${t.replaceAll("C", c)}<g fill="${c}" stroke="${c}" stroke-width="0">${s}</g>${m}${e}`, size, "av");
}
