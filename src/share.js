// A note that mentions someone. The note itself stays private; shared/{uid}~{note id} holds a copy that only the people it mentions can read.
// They're told once per note: in their own inbox, or for a big Squad through one line that everyone in it reads (calls/{squad}/notes).
import { collection, deleteDoc, doc, getDoc, onSnapshot, query, serverTimestamp, setDoc, where } from "firebase/firestore";
import { isBig, refused } from "./squads.js";

const MOST = { to: 20, squads: 3 };
export const tooMany = to => to.filter(t => t.uid).length > MOST.to ? `Mention up to ${MOST.to} people in one note.` : to.filter(t => t.id).length > MOST.squads ? `Mention up to ${MOST.squads} Squads in one note.` : "";
// Is this name mentioned in the text?
export const says = (text, name) => new RegExp(`(^|[^A-Za-z0-9@])@${name}(?![A-Za-z0-9])`, "i").test(text);
// Who a shared note mentions, the way the editor keeps it: [{ uid, name }] for people, [{ id, name }] for Squads.
export const toOf = s => s ? [...s.to.map((uid, i) => ({ uid, name: s.names[i] })), ...s.squads.map((id, i) => ({ id, name: s.labels[i] }))] : [];

// The reader's own shared notes, by note id. tell(map, sure) after every change; sure: it's the database's answer.
export const ownShared = (db, uid, tell) => onSnapshot(query(collection(db, "shared"), where("by", "==", uid)), s => tell(new Map(s.docs.map(d => [d.data().note, d.data()])), !s.metadata.fromCache), () => { /* the rules don't know it yet */ });

// Shares the note with who it mentions now and tells the new ones. old: how it was shared before. Answers "ok", or "later" when the database refuses.
export async function shareNote(db, uid, note, { title, text, where: at, to }, old) {
  const id = `${uid}~${note}`, ones = to.filter(t => t.uid), squads = to.filter(t => t.id);
  if (!to.length) { if (old) await unshare(db, uid, note, old); return "ok"; }
  const big = squads.filter(s => isBig(s.id)), small = squads.filter(s => !isBig(s.id)), had = old || { to: [], squads: [] };
  try {
    await setDoc(doc(db, "shared", id), { by: uid, note, title, text, where: at.slice(0, 300), to: ones.map(t => t.uid), names: ones.map(t => t.name), squads: squads.map(s => s.id), labels: squads.map(s => s.name), at: serverTimestamp() });
  } catch (e) { if (refused(e)) return "later"; throw e; }
  const tell = new Set(ones.map(t => t.uid).filter(u => !had.to.includes(u)));
  for (const s of small) if (!had.squads.includes(s.id)) for (const m of (await getDoc(doc(db, "squads", s.id)).catch(() => null))?.data()?.members || []) tell.add(m);
  tell.delete(uid);
  // Someone who was told about this note before isn't told again: the rules allow one each.
  const quiet = e => { if (!refused(e)) throw e; };
  await Promise.all([...[...tell].map(who => setDoc(doc(db, "inbox", who, "items", id), { kind: "mention", from: uid, at: serverTimestamp() }).catch(quiet)),
    ...big.filter(s => !had.squads.includes(s.id)).map(s => setDoc(doc(db, "calls", s.id, "notes", id), { from: uid, at: serverTimestamp() }).catch(quiet)),
    ...had.squads.filter(s => isBig(s) && !big.some(b => b.id === s)).map(s => deleteDoc(doc(db, "calls", s, "notes", id)).catch(quiet))]);
  return "ok";
}
export async function unshare(db, uid, note, old) {
  const id = `${uid}~${note}`;
  await Promise.all([deleteDoc(doc(db, "shared", id)), ...old.squads.filter(isBig).map(s => deleteDoc(doc(db, "calls", s, "notes", id)))]).catch(e => { if (!refused(e)) throw e; });
}
// Someone else's note, or null when it isn't shared with this reader any more.
export const readShared = (db, id) => getDoc(doc(db, "shared", id)).then(d => d.exists() ? { ...d.data(), id } : null, e => { if (refused(e)) return null; throw e; });
