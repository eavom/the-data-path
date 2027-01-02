// Squads: groups of readers that a note can mention. Three come by themselves and nobody has to join them:
// @creator is the owner, @alldatastreakusers is everyone who signed up (the ranking's lines are its members), and each roadmap has one for
// everyone enrolled in it, which only notes written in that roadmap can mention. The others are made by readers and seen only by who's in them.
// The owner manages all of them: src/squad-setup.js has what they changed about the first three kinds. Who may do what is decided in firestore.rules. Accounts are named by their uid here; person() turns one into a username and avatar, or into nobody for an anonymous reader.
import { arrayRemove, arrayUnion, collection, deleteDoc, doc, documentId, endAt, getCountFromServer, getDoc, getDocFromServer, getDocs, limit, orderBy, query, serverTimestamp, setDoc, startAfter, startAt, updateDoc, where, writeBatch } from "firebase/firestore";
import { addedAt, isOut, loadSetup, move, named, outOf, refused, rename } from "./squad-setup.js";
export { refused };

export const ALL = "alldatastreakusers", CREATOR = "creator", LINK_KEY = "tdp-link:", MOST = 50, PAGE = 30;
export const SQUAD_NAME = /^[A-Za-z0-9]{3,30}$/;
// Who may mention everyone on the site. firestore.rules has the same rule in mayTellAll(), and that one counts.
const MAY_TELL_ALL = ui => ui.owner;
export const ofPath = p => named({ id: "path-" + p.id, name: p.squad, path: p.id, about: `Everyone enrolled in ${p.name}` });
const everyone = () => named({ id: ALL, name: ALL, about: "Everyone who signed up for DataStreak" }), creator = () => named({ id: CREATOR, name: CREATOR, about: "The person who makes DataStreak" });
// One notification for a big Squad is written once and read by all. A small one's people each get their own.
export const isBig = id => id === ALL || id.startsWith("path-");
export const taken = name => /^(creator|alldatastreakusers)$/i.test(name);

// The Squads this reader is in without doing anything.
export const given = ui => [everyone(), ...(ui.owner ? [creator()] : []), ...ui.paths.map(ofPath).filter(s => ui.my.data.enrolled[s.path] || addedAt(s.id, ui.user.uid))].filter(s => !isOut(s.id, ui.user.uid));
export const allFixed = ui => [everyone(), creator(), ...ui.paths.map(ofPath)];
export const fixed = (ui, id) => allFixed(ui).find(s => s.id === id);
// Since when they're in one of those, and the name its notification has: someone the owner adds is told, also if they were in it before.
export const since = (ui, s) => Math.max(addedAt(s.id, ui.user.uid), (s.path ? ui.my.data.enrolled[s.path] : ui.my.data.profile.done) || 0);
export const inKey = (ui, s) => "in-" + s.id + (addedAt(s.id, ui.user.uid) ? "-" + addedAt(s.id, ui.user.uid) : "");

// Puts the reader where others can find them: their username, the Squads of the roadmaps they enrolled in, and @creator for the owner.
// It writes only what changed since this browser last did. Older rules refuse it, and the next page tries again.
export async function link(db, ui) {
  const uid = ui.user.uid, p = ui.my.data.public, name = p.keys?.length ? p.name.toLowerCase() : "", want = p.anon ? "~" : name;
  let was; try { was = JSON.parse(localStorage.getItem(LINK_KEY + uid)) || {}; } catch { was = {}; }
  const keep = patch => { Object.assign(was, patch); try { localStorage.setItem(LINK_KEY + uid, JSON.stringify(was)); } catch { /* storage may be blocked */ } };
  const jobs = []; await loadSetup(db);
  if (name && (was.as !== want || was.name !== name)) {
    const b = writeBatch(db); b.set(doc(db, "cards", uid), { key: p.anon ? "" : name });
    if (p.anon) b.delete(doc(db, "handles", name)); else b.set(doc(db, "handles", name), { uid });
    if (was.name && was.name !== name) b.delete(doc(db, "handles", was.name));
    jobs.push(b.commit().then(() => keep({ as: want, name })));
  }
  for (const { id } of ui.paths) if (ui.my.data.enrolled[id] && !was[id] && !isOut("path-" + id, uid)) jobs.push(setDoc(doc(db, "squads", "path-" + id, "members", uid), { at: ui.my.data.enrolled[id] }).then(() => keep({ [id]: 1 })));
  if (ui.owner && !was.creator) jobs.push(getDoc(doc(db, "squads", CREATOR)).then(d => d.data()?.by === uid || setDoc(d.ref, { name: CREATOR, by: uid, members: [uid], at: Date.now() })).then(() => keep({ creator: 1 })));
  await Promise.allSettled(jobs);
}

// Who an account is to others: { name, avatar }, or null for an anonymous reader or one who left.
const known = new Map();
export function person(db, uid) {
  if (!known.has(uid)) known.set(uid, (async () => {
    const key = (await getDoc(doc(db, "cards", uid))).data()?.key; if (!key) return null;
    const r = (await getDoc(doc(db, "ranking", key))).data(); return r?.name ? { name: r.name, avatar: r.avatar } : null;
  })().catch(e => { if (!refused(e)) known.delete(uid); return null; }));
  return known.get(uid);
}
// The account behind a username, or null when nobody shows that name or they haven't been here since mentions exist.
export const accountOf = (db, name) => getDoc(doc(db, "handles", name.toLowerCase())).then(d => d.data()?.uid || null, e => { if (refused(e)) return null; throw e; });
// Readers whose username starts with q.
export async function findPeople(db, q, most = 6) {
  const s = await getDocs(query(collection(db, "ranking"), orderBy(documentId()), startAt(q.toLowerCase() || "0"), endAt((q.toLowerCase() || "z") + "\uf8ff"), limit(most))).catch(e => { if (refused(e)) return { docs: [] }; throw e; });
  return s.docs.map(d => d.data()).filter(r => r.name);
}

// The Squads readers made that this one is in, and @creator for someone the owner added to it. null while the rules don't know Squads yet.
const listed = s => s.docs.map(d => d.id === CREATOR ? { ...d.data(), ...creator() } : { ...d.data(), id: d.id }).sort((a, b) => a.name.localeCompare(b.name));
let own;
export const mine = (db, uid, again) => own && !again ? own : own = getDocs(query(collection(db, "squads"), where("members", "array-contains", uid)))
  .then(s => listed(s).filter(x => x.id !== CREATOR || x.by !== uid), e => { own = null; if (refused(e)) return null; throw e; });
// The ones a note can mention. path: the roadmap it's written in, if any.
export async function mentionable(db, ui, path) {
  await loadSetup(db); const p = path && given(ui).find(s => s.path === path), made = (await mine(db, ui.user.uid).catch(() => null) || []).filter(s => s.id !== CREATOR);
  return [...(p ? [p] : []), ...made.map(s => ({ id: s.id, name: s.name, about: s.members.length === 1 ? "Only you so far" : `${s.members.length} people` })), ...(ui.owner ? [] : [creator()]), ...(MAY_TELL_ALL(ui) ? [everyone()] : [])];
}

// One page of a Squad's members: { list: [{ uid?, name, avatar }], count, more }. A member without a name is anonymous. null while the rules don't know Squads yet.
export async function members(db, id, after) {
  const next = s => s.docs.length === PAGE ? s.docs[PAGE - 1] : null, from = after ? [startAfter(after)] : [];
  try {
    if (id === ALL) { const all = collection(db, "ranking"), [s, n, gone] = await Promise.all([getDocs(query(all, orderBy("bytes", "desc"), ...from, limit(PAGE))), getCountFromServer(all), removed(db, ALL)]);
      const hide = gone.filter(p => p.name).map(p => p.name.toLowerCase()); return { list: s.docs.filter(d => !hide.includes(d.id)).map(d => ({ key: d.id, name: d.data().name, avatar: d.data().avatar })), count: n.data().count - hide.length, more: next(s) }; }
    if (isBig(id)) { const all = collection(db, "squads", id, "members"), [s, n] = await Promise.all([getDocs(query(all, orderBy("at"), ...from, limit(PAGE))), getCountFromServer(all)]); return { list: await Promise.all(s.docs.map(async d => ({ uid: d.id, ...await person(db, d.id) }))), count: n.data().count, more: next(s) }; }
    const s = (await getDocFromServer(doc(db, "squads", id))).data(); if (!s) return null;
    return { squad: { ...s, id }, list: await Promise.all(s.members.map(async uid => ({ uid, ...await person(db, uid) }))), count: s.members.length, more: null };
  } catch (e) { if (refused(e)) return null; throw e; }
}

// Who the owner removed from a Squad that comes by itself: [{ uid, name?, avatar? }].
export const removed = (db, id) => Promise.all(outOf(id).map(async uid => ({ uid, ...await person(db, uid) })));
export const sizeOf = (db, id) => getCountFromServer(id === ALL ? collection(db, "ranking") : collection(db, "squads", id, "members")).then(n => n.data().count, () => null);
// Every Squad readers made, for the owner. null while the rules don't let them.
export const made = db => getDocs(query(collection(db, "squads"), limit(500))).then(s => listed(s).filter(x => x.id !== CREATOR), e => { if (refused(e)) return null; throw e; });

// Does another Squad, or a reader, have this name? s: the Squad that wants it.
export async function nameTaken(db, ui, name, s) {
  const low = name.toLowerCase(), others = [...allFixed(ui), ...(ui.owner ? await made(db) : await mine(db, ui.user.uid)) || []].filter(x => x.id !== s?.id);
  if ((taken(name) && s?.id !== low) || others.some(x => x.name.toLowerCase() === low)) return true;
  return getDocFromServer(doc(db, "names", low)).then(d => d.exists(), e => { if (refused(e)) return true; throw e; });
}
export async function edit(db, id, name, about) { if (isBig(id) || id === CREATOR) await rename(db, id, name, about); else await updateDoc(doc(db, "squads", id), { name, about }); own = null; }
export async function isIn(db, id, who) {
  return id === ALL ? !isOut(id, who) : isBig(id) ? (await getDocFromServer(doc(db, "squads", id, "members", who))).exists() : !!(await getDocFromServer(doc(db, "squads", id))).data()?.members.includes(who);
}
// For the Squads that come by themselves, only the owner adds and removes, and that stays.
async function moveTo(db, id, who, isIn) {
  const b = writeBatch(db), at = doc(db, "squads", id, "members", who); move(b, db, id, who, isIn);
  if (id !== ALL) { if (isIn) b.set(at, { at: Date.now() }); else b.delete(at); }
  await b.commit(); await loadSetup(db, true);
}
export async function make(db, uid, name) {
  const ref = doc(collection(db, "squads")); await setDoc(ref, { name, by: uid, members: [uid], at: Date.now() }); own = null; return ref.id;
}
export async function addTo(db, uid, squad, who) {
  if (isBig(squad.id)) return moveTo(db, squad.id, who, true);
  await updateDoc(doc(db, "squads", squad.id), { members: arrayUnion(who) }); own = null;
  await setDoc(doc(db, "inbox", who, "items", "added-" + squad.id), { kind: "added", from: uid, squad: squad.id, name: squad.id === CREATOR ? CREATOR : squad.name, at: serverTimestamp() }).catch(e => { if (!refused(e)) throw e; /* they were told when they were added before */ });
}
export async function removeFrom(db, squad, who) { if (isBig(squad.id)) return moveTo(db, squad.id, who, false); await updateDoc(doc(db, "squads", squad.id), { members: arrayRemove(who) }); own = null; }
export async function disband(db, id) { await deleteDoc(doc(db, "squads", id)); own = null; }

// Before an account is deleted: nothing of it stays in a Squad, a shared note or an inbox.
export async function forget(db, ui) {
  const uid = ui.user.uid, name = ui.my.data.public.name?.toLowerCase(), all = q => getDocs(q).then(s => s.docs), jobs = [];
  try {
    for (const s of await mine(db, uid, true) || []) jobs.push(s.by === uid ? disband(db, s.id) : removeFrom(db, s, uid));
    for (const d of await all(query(collection(db, "shared"), where("by", "==", uid)))) { for (const s of d.data().squads.filter(isBig)) jobs.push(deleteDoc(doc(db, "calls", s, "notes", d.id))); jobs.push(deleteDoc(d.ref)); }
    for (const d of await all(collection(db, "inbox", uid, "items"))) jobs.push(deleteDoc(d.ref));
    for (const { id } of ui.paths) jobs.push(deleteDoc(doc(db, "squads", "path-" + id, "members", uid)));
    jobs.push(deleteDoc(doc(db, "cards", uid))); if (name) jobs.push(deleteDoc(doc(db, "handles", name)).catch(e => { if (!refused(e)) throw e; }));
    if (ui.owner) jobs.push(deleteDoc(doc(db, "squads", CREATOR)));
    await Promise.all(jobs);
  } catch (e) { await Promise.allSettled(jobs); if (!refused(e)) throw e; }
}
