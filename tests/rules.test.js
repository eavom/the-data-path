import { PATHS } from "../src/paths.js";
import { test, before, after } from "node:test";
import { readFileSync } from "node:fs";
import { initializeTestEnvironment, assertFails, assertSucceeds } from "@firebase/rules-unit-testing";
import { doc, getDoc, setDoc, deleteDoc, collection, getDocs, serverTimestamp } from "firebase/firestore";

let env;
const github = id => ({ firebase: { sign_in_provider: "github.com", identities: { "github.com": [id] } } });
const as = (uid, token) => env.authenticatedContext(uid, token).firestore();

before(async () => {
  env = await initializeTestEnvironment({ projectId: "demo-tdp-rules", firestore: { rules: readFileSync("firestore.rules", "utf8"), host: "127.0.0.1", port: 8080 } });
  await env.withSecurityRulesDisabled(async c => {
    await setDoc(doc(c.firestore(), "content/key"), { html: "x" });
    await setDoc(doc(c.firestore(), "users/ann/roadmap/progress"), { done: {} });
  });
});
after(() => env.cleanup());

test("signed-out visitors read nothing", async () => {
  const db = env.unauthenticatedContext().firestore();
  await assertFails(getDoc(doc(db, "content/key")));
  await assertFails(getDoc(doc(db, "users/ann/roadmap/progress")));
});
test("an account that didn't come through GitHub reads nothing", async () => {
  const db = as("bob", { firebase: { sign_in_provider: "password", identities: {} } });
  await assertFails(getDoc(doc(db, "content/key")));
  await assertFails(setDoc(doc(db, "users/bob/roadmap/progress"), {}));
});
test("a GitHub reader gets the key but can't change it", async () => {
  const db = as("ann", github("1"));
  await assertSucceeds(getDoc(doc(db, "content/key")));
  await assertFails(setDoc(doc(db, "content/key"), { jwk: "changed" }));
});
test("readers reach only their own progress", async () => {
  const ann = as("ann", github("1")), bob = as("bob", github("2"));
  await assertSucceeds(setDoc(doc(ann, "users/ann/roadmap/n_w1d1"), { t: "note" }));
  for (const { id, doc: progress } of PATHS) await assertSucceeds(setDoc(doc(ann, `users/ann/${id}/${progress}`), { done: {} }));
  await assertSucceeds(getDocs(collection(ann, "users/ann/roadmap")));
  await assertFails(getDocs(collection(bob, "users/ann/roadmap")));
  await assertFails(setDoc(doc(bob, "users/ann/roadmap/progress"), {}));
  await assertFails(deleteDoc(doc(bob, "users/ann/roadmap/progress")));
  await assertFails(setDoc(doc(ann, "users/ann/other/x"), {}));
});
test("the owner sets the key once and still can't see a reader's progress", async () => {
  const db = as("own", github("23267418")), ann = as("ann", github("1")), out = env.unauthenticatedContext().firestore();
  await assertFails(setDoc(doc(ann, "public/key"), { jwk: "x" }));
  await assertSucceeds(setDoc(doc(db, "public/key"), { jwk: "x" }));
  await assertSucceeds(getDoc(doc(out, "public/key")));
  await assertFails(setDoc(doc(db, "content/key"), { jwk: "replaced" }));
  await assertFails(deleteDoc(doc(db, "content/key")));
  await assertFails(getDoc(doc(db, "users/ann/roadmap/progress")));
});
test("a note needs a tag, and notes are private", async () => {
  const ann = as("ann", github("1")), bob = as("bob", github("2"));
  const note = { title: "t", text: "x", keywords: ["k1"], created: 1, updated: 1 };
  await assertSucceeds(setDoc(doc(ann, "users/ann/keywords/k1"), { name: "SQL", color: 5 }));
  await assertSucceeds(setDoc(doc(ann, "users/ann/notes/n1"), note));
  await assertFails(setDoc(doc(ann, "users/ann/notes/n2"), { ...note, keywords: [] }));
  await assertFails(setDoc(doc(ann, "users/ann/keywords/k2"), { name: "", color: 5 }));
  await assertFails(getDocs(collection(bob, "users/ann/notes")));
  await assertFails(getDocs(collection(bob, "users/ann/keywords")));
});
test("only the owner names the release Live shows, and everyone can read it", async () => {
  const own = as("own", github("23267418")), ann = as("ann", github("1")), good = { id: "0123456789", at: serverTimestamp() };
  await assertFails(setDoc(doc(ann, "site/live"), good));
  await assertFails(setDoc(doc(own, "site/live"), { ...good, id: "../elsewhere" }));
  await assertFails(setDoc(doc(own, "site/live"), { ...good, at: new Date(4e12) }));
  await assertSucceeds(setDoc(doc(own, "site/live"), good)); await assertSucceeds(setDoc(doc(own, "site/live"), good));
  await assertSucceeds(getDoc(doc(env.unauthenticatedContext().firestore(), "site/live")));
});
test("a roadmap that isn't for everyone, and its key, open only for the people let in", async () => {
  const own = as("own", github("23267418")), ann = as("ann", github("1")), bob = as("bob", github("2")), out = env.unauthenticatedContext().firestore();
  await assertSucceeds(getDoc(doc(ann, "roadmaps/beginner"))); await assertFails(getDoc(doc(out, "roadmaps/beginner")));
  await assertFails(setDoc(doc(ann, "roadmaps/beginner"), { who: "all", ids: [] })); await assertFails(setDoc(doc(own, "roadmaps/beginner"), { who: "anyone", ids: [] }));
  await assertSucceeds(setDoc(doc(own, "content/key-beginner"), { jwk: "x" })); await assertFails(setDoc(doc(own, "content/key-beginner"), { jwk: "y" })); await assertFails(setDoc(doc(ann, "content/key-roadmap"), { jwk: "y" }));
  await assertSucceeds(getDoc(doc(ann, "content/key-beginner")));
  await assertSucceeds(setDoc(doc(own, "roadmaps/beginner"), { who: "some", ids: ["1"] }));
  await assertSucceeds(getDoc(doc(ann, "content/key-beginner"))); await assertSucceeds(getDoc(doc(ann, "roadmaps/beginner")));
  await assertFails(getDoc(doc(bob, "content/key-beginner"))); await assertFails(getDoc(doc(bob, "roadmaps/beginner"))); await assertFails(getDocs(collection(ann, "roadmaps")));
  await assertSucceeds(setDoc(doc(own, "roadmaps/beginner"), { who: "me", ids: ["1"] }));
  await assertFails(getDoc(doc(ann, "content/key-beginner"))); await assertSucceeds(getDoc(doc(own, "content/key-beginner"))); await assertSucceeds(getDocs(collection(own, "roadmaps")));
});
test("asking for access carries only what GitHub said about the person", async () => {
  const own = as("own", github("23267418")), ann = as("ann", { ...github("1"), email: "ann@example.com" });
  const ask = { path: "roadmap", id: "1", name: "Ann", email: "ann@example.com", at: serverTimestamp() };
  await assertSucceeds(setDoc(doc(ann, "requests/ann~roadmap"), ask));
  await assertFails(setDoc(doc(ann, "requests/ann~roadmap"), { ...ask, id: "2" })); await assertFails(setDoc(doc(ann, "requests/ann~roadmap"), { ...ask, email: "boss@example.com" })); await assertFails(setDoc(doc(ann, "requests/bob~roadmap"), ask));
  await assertFails(getDocs(collection(ann, "requests"))); await assertSucceeds(getDocs(collection(own, "requests"))); await assertSucceeds(deleteDoc(doc(own, "requests/ann~roadmap")));
  await assertFails(setDoc(doc(ann, "people/1"), { name: "x" })); await assertSucceeds(setDoc(doc(own, "people/1"), { name: "Ann" })); await assertFails(getDoc(doc(ann, "people/1")));
});
test("issues belong to the owner, and can't be deleted or renumbered", async () => {
  const own = as("own", github("23267418")), ann = as("ann", github("1")), issue = { n: 1, title: "t", body: "b", status: "open", kind: "idea", sum: "", created: 1, updated: 1 };
  await assertSucceeds(setDoc(doc(own, "issues/1"), issue)); await assertFails(setDoc(doc(own, "issues/2"), issue)); await assertFails(deleteDoc(doc(own, "issues/1")));
  await assertFails(getDoc(doc(ann, "issues/1"))); await assertFails(getDocs(collection(ann, "issues"))); await assertFails(setDoc(doc(ann, "issues/3"), { ...issue, n: 3 }));
});
test("a reader's own settings are theirs, and only the known ones", async () => {
  const ann = as("ann", github("1")), bob = as("bob", github("2"));
  for (const name of ["look", "enrolled", "days"]) await assertSucceeds(setDoc(doc(ann, "users/ann/me", name), { a: 1 }));
  await assertFails(setDoc(doc(ann, "users/ann/me/other"), {}));
  const me = { first: "Ann", last: "", gender: "woman", email: "", mobile: "", done: 1, at: 1 }; await assertSucceeds(setDoc(doc(ann, "users/ann/me/profile"), me));
  for (const bad of [{ ...me, gender: "x" }, { ...me, extra: 1 }, { ...me, first: "a".repeat(101) }, { ...me, mobile: 5 }]) await assertFails(setDoc(doc(ann, "users/ann/me/profile"), bad));
  const code = "abcdefghij"; for (const fav of [[], [code], Array(60).fill(code)]) await assertSucceeds(setDoc(doc(ann, "users/ann/me/avatars"), { fav, at: 1 }));
  for (const bad of [{ fav: ["<b>"], at: 1 }, { fav: Array(61).fill(code), at: 1 }, { fav: code, at: 1 }, { fav: [], at: 1, x: 1 }]) await assertFails(setDoc(doc(ann, "users/ann/me/avatars"), bad));
  await assertFails(getDoc(doc(bob, "users/ann/me/avatars")));
  await assertFails(getDoc(doc(bob, "users/ann/me/profile"))); await assertFails(getDoc(doc(as("own", github("23267418")), "users/ann/me/profile"))); await assertFails(getDocs(collection(bob, "users/ann/me")));
});
test("a ranking line belongs to whoever holds its key, an anonymous one says nothing but Bytes, and keys keep their owner to themselves", async () => {
  const ann = as("ann", github("1")), bob = as("bob", github("2")), out = env.unauthenticatedContext().firestore(), hidden = "~abcdefghij0123456789", line = { bytes: 64, name: "Ann1", avatar: "abcdefghij" };
  await assertSucceeds(getDoc(doc(ann, "names/-")));
  await assertFails(setDoc(doc(ann, "ranking/ann1"), line)); // not hers yet
  await assertSucceeds(setDoc(doc(ann, "names/ann1"), { uid: "ann" })); await assertSucceeds(setDoc(doc(ann, "ranking/ann1"), line));
  for (const bad of [{ ...line, name: "Bob" }, { ...line, bytes: -1 }, { ...line, bytes: "9" }, { ...line, email: "x" }, { ...line, avatar: "<b>" }, { bytes: 1 }]) await assertFails(setDoc(doc(ann, "ranking/ann1"), bad));
  await assertFails(setDoc(doc(bob, "names/ann1"), { uid: "bob" })); await assertFails(getDoc(doc(bob, "names/ann1"))); await assertFails(getDocs(collection(bob, "names"))); await assertFails(deleteDoc(doc(bob, "names/ann1")));
  for (const bad of ["Bob", "b-b", "bo", "b".repeat(21)]) await assertFails(setDoc(doc(bob, "names/" + bad), { uid: "bob" }));
  await assertFails(setDoc(doc(bob, "names/bob"), { uid: "ann" }));
  await assertSucceeds(getDocs(collection(bob, "ranking"))); await assertFails(getDocs(collection(out, "ranking")));
  await assertFails(setDoc(doc(bob, "ranking/ann1"), line)); await assertFails(deleteDoc(doc(bob, "ranking/ann1")));
  await assertSucceeds(setDoc(doc(ann, "names/" + hidden), { uid: "ann" })); await assertSucceeds(setDoc(doc(ann, "ranking/" + hidden), { bytes: 64 })); await assertFails(setDoc(doc(ann, "ranking/" + hidden), line)); await assertFails(getDoc(doc(bob, "names/" + hidden)));
  await assertSucceeds(deleteDoc(doc(ann, "ranking/ann1")));
});
test("practice answers are saved for their reader only", async () => {
  const ann = as("ann", github("1")), bob = as("bob", github("2")), own = as("own", github("23267418")), d = { "sql-spend": { code: "SELECT 1", at: 1, ok: "2026-12-30" } };
  await assertSucceeds(setDoc(doc(ann, "users/ann/me/practice"), d)); await assertSucceeds(getDoc(doc(ann, "users/ann/me/practice")));
  for (const other of [bob, own]) { await assertFails(getDoc(doc(other, "users/ann/me/practice"))); await assertFails(setDoc(doc(other, "users/ann/me/practice"), d)); }
});
