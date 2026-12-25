import { test, before, after } from "node:test";
import { readFileSync } from "node:fs";
import { initializeTestEnvironment, assertFails, assertSucceeds } from "@firebase/rules-unit-testing";
import { doc, getDoc, setDoc, deleteDoc, collection, getDocs } from "firebase/firestore";

let env;
const github = id => ({ firebase: { sign_in_provider: "github.com", identities: { "github.com": [id] } } });
const as = (uid, token) => env.authenticatedContext(uid, token).firestore();

before(async () => {
  env = await initializeTestEnvironment({ projectId: "demo-tdp-rules", firestore: { rules: readFileSync("firestore.rules", "utf8"), host: "127.0.0.1", port: 8080 } });
  await env.withSecurityRulesDisabled(async c => {
    await setDoc(doc(c.firestore(), "content/roadmap"), { html: "x" });
    await setDoc(doc(c.firestore(), "users/ann/roadmap/progress"), { done: {} });
  });
});
after(() => env.cleanup());

test("signed-out visitors read nothing", async () => {
  const db = env.unauthenticatedContext().firestore();
  await assertFails(getDoc(doc(db, "content/roadmap")));
  await assertFails(getDoc(doc(db, "users/ann/roadmap/progress")));
});
test("an account that didn't come through GitHub reads nothing", async () => {
  const db = as("bob", { firebase: { sign_in_provider: "password", identities: {} } });
  await assertFails(getDoc(doc(db, "content/roadmap")));
  await assertFails(setDoc(doc(db, "users/bob/roadmap/progress"), {}));
});
test("a GitHub reader reads paths but can't publish them", async () => {
  const db = as("ann", github("1"));
  await assertSucceeds(getDoc(doc(db, "content/roadmap")));
  await assertFails(setDoc(doc(db, "content/roadmap"), { html: "changed" }));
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
test("the owner publishes paths and still can't see a reader's progress", async () => {
  const db = as("own", github("23267418"));
  await assertSucceeds(setDoc(doc(db, "content/roadmap"), { html: "x" }));
  await assertFails(getDoc(doc(db, "users/ann/roadmap/progress")));
});
