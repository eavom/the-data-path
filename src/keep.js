// Carries unfinished work over a reload or a move between Dev and Live, in this tab only.
const KEY = "tdp-kept";
let kept = null;
try { kept = JSON.parse(sessionStorage.getItem(KEY)); sessionStorage.removeItem(KEY); } catch { /* storage may be blocked */ }

// True if it was stored, or if there was nothing to store.
export function keep(what) {
  if (!what.drafts.length && !what.view) return true;
  try { sessionStorage.setItem(KEY, JSON.stringify(what)); return true; } catch { return !what.drafts.length; }
}
export const keptFor = uid => kept && kept.uid === uid ? kept : null;

export const packDrafts = drafts => [...drafts].filter(([, d]) => d.dirty).map(([key, d]) => [key, { title: d.title, text: d.text, name: d.name, tags: [...d.tags], fresh: [...d.fresh || []], spot: d.spot, to: (d.to || []).map(({ id, uid, name, gone }) => id ? { id, name } : { uid, name, gone: gone || !uid }) }]);
export const unpackDrafts = list => new Map(list.map(([key, d]) => [key, { ...d, tags: new Set(d.tags), fresh: new Set(d.fresh), dirty: true }]));
