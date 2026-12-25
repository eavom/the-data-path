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
