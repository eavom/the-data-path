// Text going into a page: esc makes any text safe there.
export const esc = v => String(v == null ? "" : v).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

// Plain text with a few marks, as in an issue: ## heading, - point, - [ ] box, **bold**, `code` and links.
const inline = t => esc(t).replace(/`([^`]+)`/g, "<code>$1</code>").replace(/\*\*([^*]+)\*\*/g, "<b>$1</b>").replace(/(https:\/\/[^\s<>"]+[^\s<>".,;:!?)\]])/g, '<a href="$1" target="_blank" rel="noopener">$1</a>');
export function textToHtml(text) {
  const out = []; let list = null, para = [];
  const end = () => { if (para.length) out.push(`<p>${para.map(inline).join("<br>")}</p>`); if (list) out.push(`<ul>${list.join("")}</ul>`); para = []; list = null; };
  for (const line of text.split("\n")) {
    const h = line.match(/^#{1,4} (.+)/), p = line.match(/^\s*[-*] (?:\[( |x|X)\] )?(.+)/);
    if (h) { end(); out.push(`<h3>${inline(h[1])}</h3>`); }
    else if (p) { if (para.length) end(); (list ??= []).push(p[1] === undefined ? `<li>${inline(p[2])}</li>` : `<li class="box${p[1] === " " ? "" : " on"}">${inline(p[2])}</li>`); }
    else if (!line.trim()) end();
    else { if (list) end(); para.push(line); }
  }
  end(); return out.join("");
}
