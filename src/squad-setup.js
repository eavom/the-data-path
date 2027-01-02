// What the owner changed about the Squads that come by themselves: one document, site/squads, that every page reads once.
// { names: { id: { name, about } }, low: { id: name in small letters }, out: { id: { uid: when } }, in: { id: { uid: when } } }
// out: removed by the owner, and signing in or enrolling doesn't bring them back. in: added by the owner, enrolled or not.
// firestore.rules reads "out" and "low" too. Mentions keep a Squad's id, so a new name never breaks an old one.
import { deleteField, doc, getDocFromServer, setDoc } from "firebase/firestore";

export const refused = e => e.code === "permission-denied";
const place = db => doc(db, "site", "squads");
let setup = {}, loading, known = false;
// Does the database take changes here? Not before the rules are published.
export const canManage = () => known;
// Without it (older rules, offline) the Squads are as they come.
export const loadSetup = (db, again) => loading && !again ? loading : loading = getDocFromServer(place(db)).then(d => { setup = d.data() || {}; known = true; }, e => { if (!refused(e)) loading = null; });
export const named = s => ({ ...s, ...setup.names?.[s.id] });
export const isOut = (id, uid) => !!setup.out?.[id]?.[uid];
export const addedAt = (id, uid) => setup.in?.[id]?.[uid] || 0;
export const outOf = id => Object.keys(setup.out?.[id] || {});

export const rename = (db, id, name, about) => setDoc(place(db), { names: { [id]: { name, about } }, low: { [id]: name.toLowerCase() } }, { merge: true }).then(() => loadSetup(db, true));
// Adds to a batch: who is in or out of a Squad from now on.
export const move = (batch, db, id, who, isIn) => batch.set(place(db), { in: { [id]: { [who]: isIn ? Date.now() : deleteField() } }, out: { [id]: { [who]: isIn ? deleteField() : Date.now() } } }, { merge: true });
