// Notes written in the paths' first, untagged note boxes move into the notebook, linked to where they were written.
// Each move is one transaction: the old copy only goes when the new one is saved.
import { collection, deleteField, doc, getDocs, runTransaction } from "firebase/firestore";

const SIZE = 19000; // under the 20,000 characters a note can hold
const TAG = { id: "earlier-notes", name: "Earlier notes", color: 5 };

export async function moveOldNotes(db, uid) {
  const at = (...p) => doc(db, "users", uid, ...p);
  const [road, begin] = await Promise.all(["roadmap", "beginner"].map(c => getDocs(collection(db, "users", uid, c))));
  const old = road.docs.filter(d => d.id.startsWith("n_")).map(d => d.ref), page = begin.docs.find(d => Object.keys(d.data().note || {}).length)?.ref;
  if (!old.length && !page) return;
  await runTransaction(db, async t => {
    const tag = await t.get(at("keywords", TAG.id)), was = [], found = [];
    for (const ref of old) was.push(await t.get(ref));
    const days = page && await t.get(page);
    for (const d of was) if (d.exists()) found.push(["roadmap~" + d.id.slice(2), [d.data().t, d.data().l].filter(Boolean).join("\n"), Date.parse(d.data().u) || Date.now()]);
    for (const [n, text] of Object.entries(days?.data()?.note || {})) found.push(["beginner~day-" + n, String(text), Date.now()]);
    if (!tag.exists() && found.some(f => f[1].trim())) t.set(tag.ref, { name: TAG.name, color: TAG.color });
    for (const [place, text, time] of found) for (let i = 0; text.trim() && i < text.length; i += SIZE)
      t.set(at("notes", `${place}~${doc(collection(db, "users", uid, "notes")).id}`), { title: "", text: text.slice(i, i + SIZE), keywords: [TAG.id], created: time, updated: time });
    for (const d of was) if (d.exists()) t.delete(d.ref);
    if (days?.exists()) t.update(days.ref, { note: deleteField() });
  });
}
