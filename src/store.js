// Gives a study path the small storage interface it was written against (window.claude.use),
// backed by the signed-in reader's own documents in Firestore.
import { collection, doc, setDoc, deleteDoc, onSnapshot } from "firebase/firestore";

export function makeStore(db, uid, pathId, { onReady, onError, onSave }) {
  let edits = 0, savedEdits = 0, inFlight = 0, ready = false;
  const col = collection(db, "users", uid, pathId);

  const track = run => {
    const at = edits; inFlight++;
    return run.then(() => { savedEdits = Math.max(savedEdits, at); onSave?.(); }).finally(() => { inFlight--; });
  };
  const listen = (target, wrap) => (next, fail) => {
    let first = true;
    return onSnapshot(target, { includeMetadataChanges: true }, s => {
      // Wait for the account's real copy: acting on an empty offline copy could overwrite saved progress.
      if (first && s.metadata.fromCache) return;
      // The page already shows its own unsaved edits.
      if (!first && (s.metadata.hasPendingWrites || s.metadata.fromCache)) return;
      first = false;
      next(wrap(s));
      if (!ready) { ready = true; onReady(); }
    }, e => { if (fail) fail(e); if (!ready) onError(e); });
  };
  const docApi = id => {
    const ref = doc(col, id);
    return {
      set: body => track(setDoc(ref, JSON.parse(JSON.stringify(body)))),
      delete: () => track(deleteDoc(ref)),
      onSnapshot: listen(ref, s => ({ id: s.id, exists: s.exists(), data: () => s.data(), metadata: s.metadata })),
    };
  };
  const api = { doc: docApi, onSnapshot: listen(col, s => ({ docs: s.docs.map(d => ({ id: d.id, data: () => d.data() })), metadata: s.metadata })) };

  return {
    claude: { use: async what => what === "db" ? { collection: () => api } : what === "user" ? { id: async () => uid } : null },
    edited: () => { edits++; },
    unsaved: () => inFlight > 0 || edits > savedEdits,
  };
}
