// The reader's own settings: theme, username and what of theirs is public, their private profile and favourite avatars, the roadmaps they enrolled in, the days they studied, their practice answers, and which notifications they've seen.
// Kept in this browser and in users/{uid}/me/{name}. When Firestore refuses (its rules aren't published yet) the browser's copy still works.
import { collection, doc, getDocFromServer, getDocs, setDoc } from "firebase/firestore";
import { dayOf } from "./streak.js";

export const MY_KEY = "tdp-my:";
const EMPTY = { look: {}, enrolled: {}, days: {}, public: {}, profile: {}, avatars: {}, practice: {}, bell: {} };
const read = uid => { try { return { ...EMPTY, ...JSON.parse(localStorage.getItem(MY_KEY + uid)) }; } catch { return { ...EMPTY }; } };
// Two copies become one: the later look, the earliest enrolment, every day either has, and for each practice question the later code, solved if either is.
const answers = (a, b) => Object.fromEntries([...new Set([...Object.keys(a), ...Object.keys(b)])].map(k => { const x = a[k] || {}, y = b[k] || {}, ok = [x.ok, y.ok].filter(Boolean).sort()[0]; return [k, { ...((y.at || 0) > (x.at || 0) ? y : x), ...(ok ? { ok } : {}) }]; }));
const join = (name, a, b) => name === "practice" ? answers(a, b) : ["look", "public", "profile", "avatars", "bell"].includes(name) ? ((b.at || 0) > (a.at || 0) ? b : a) : name === "enrolled" ? Object.fromEntries([...new Set([...Object.keys(a), ...Object.keys(b)])].map(k => [k, Math.min(a[k] || Infinity, b[k] || Infinity)])) : { ...a, ...b };

export function openMy(db, uid) {
  const data = read(uid), listeners = new Set();
  const store = () => { try { localStorage.setItem(MY_KEY + uid, JSON.stringify(data)); } catch { /* storage may be blocked */ } for (const fn of listeners) fn(); };
  const send = name => setDoc(doc(db, "users", uid, "me", name), data[name]).then(() => { my.synced = true; }, e => { if (e.code === "permission-denied") my.synced = false; });
  const my = {
    data, lost: false, synced: null, // null until it's known
    watch: fn => listeners.add(fn),
    set(name, patch) { data[name] = { ...data[name], ...patch }; store(); return send(name); },
    // Takes over what another browser changed since. True when there was something newer.
    async again(name) { const d = (await getDocFromServer(doc(db, "users", uid, "me", name)).catch(() => null))?.data(); if (!d || (d.at || 0) <= (data[name].at || 0)) return false; data[name] = d; store(); return true; },
    enroll: id => my.set("enrolled", { [id]: Date.now() }),
    studied() { const d = dayOf(); if (!data.days[d]) my.set("days", { [d]: 1 }); },
  };
  my.ready = getDocs(collection(db, "users", uid, "me")).then(s => {
    const cloud = Object.fromEntries(s.docs.map(d => [d.id, d.data()]));
    for (const name of Object.keys(EMPTY)) {
      const all = join(name, data[name], cloud[name] || {}), same = (a, b) => JSON.stringify(Object.entries(a || {}).sort()) === JSON.stringify(Object.entries(b || {}).sort());
      const newer = !same(all, data[name]); data[name] = all;
      if (newer) store();
      if (!same(all, cloud[name]) && Object.keys(all).length) send(name);
    }
  }).catch(e => { my.lost = e.code !== "permission-denied"; });
  return my;
}
