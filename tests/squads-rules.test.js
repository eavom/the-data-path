// Who may read and write Squads, shared notes and notifications.
import { test, before, after } from "node:test";
import { readFileSync } from "node:fs";
import { initializeTestEnvironment, assertFails, assertSucceeds } from "@firebase/rules-unit-testing";
import { collection, deleteDoc, deleteField, doc, getDoc, getDocs, limit, orderBy, query, serverTimestamp, setDoc, updateDoc, where } from "firebase/firestore";

let env; const github = id => ({ firebase: { sign_in_provider: "github.com", identities: { "github.com": [id] } } });
const as = (uid, id = uid) => env.authenticatedContext(uid, github(id)).firestore(), T = "Team56789012345678ab", now = serverTimestamp;
let own, ann, bob, cat, out;
before(async () => {
  env = await initializeTestEnvironment({ projectId: "demo-tdp-squads", firestore: { rules: readFileSync("firestore.rules", "utf8"), host: "127.0.0.1", port: 8080 } });
  [own, ann, bob, cat] = [as("own", "23267418"), as("ann", "1"), as("bob", "2"), as("cat", "3")]; out = env.unauthenticatedContext().firestore();
  await env.withSecurityRulesDisabled(async c => { const d = (p, v) => setDoc(doc(c.firestore(), p), v);
    for (const n of ["ann", "bob"]) { await d("names/" + n, { uid: n }); await d("ranking/" + n, { bytes: 1, name: n, avatar: "abcdefghij" }); }
    await d("names/cat", { uid: "cat" }); await d("roadmaps/terraform", { who: "some", ids: ["1"] }); });
});
after(() => env.cleanup());
const note = (by, id, more) => ({ by, note: id, title: "", text: "x", where: "", to: [], names: [], squads: [], labels: [], at: now(), ...more });
const share = (db, by, id, more) => setDoc(doc(db, "shared", `${by}~${id}`), note(by, id, more)), mention = by => ({ kind: "mention", from: by, at: now() });

test("a username leads to its account only while its reader shows it", async () => {
  await assertSucceeds(setDoc(doc(ann, "handles/ann"), { uid: "ann" })); await assertSucceeds(setDoc(doc(ann, "cards/ann"), { key: "ann" }));
  await assertFails(setDoc(doc(bob, "handles/ann"), { uid: "bob" })); await assertFails(setDoc(doc(bob, "cards/ann"), { key: "bob" })); await assertFails(setDoc(doc(ann, "handles/zoe"), { uid: "ann" }));
  await assertSucceeds(getDoc(doc(bob, "handles/ann"))); await assertSucceeds(getDoc(doc(bob, "cards/ann"))); await assertSucceeds(getDoc(doc(bob, "handles/nobody"))); await assertFails(getDoc(doc(out, "handles/ann"))); await assertFails(getDocs(collection(bob, "handles"))); await assertFails(getDocs(collection(bob, "cards")));
  // Cat is anonymous: no line under the username. What an older browser left behind says nothing.
  await assertSucceeds(setDoc(doc(cat, "handles/cat"), { uid: "cat" })); await assertSucceeds(setDoc(doc(cat, "cards/cat"), { key: "cat" }));
  await assertFails(getDoc(doc(bob, "handles/cat"))); await assertFails(getDoc(doc(bob, "cards/cat")));
  // A card that names someone else's username isn't believed.
  await assertSucceeds(setDoc(doc(cat, "cards/cat"), { key: "ann" })); await assertFails(getDoc(doc(bob, "cards/cat")));
  await assertSucceeds(setDoc(doc(cat, "cards/cat"), { key: "" })); await assertSucceeds(getDoc(doc(bob, "cards/cat")));
});
test("nobody can take a Squad's name as a username", async () => {
  for (const n of ["creator", "alldatastreakusers", "terraformsquad"]) await assertFails(setDoc(doc(ann, "names", n), { uid: "ann" }));
  await assertSucceeds(setDoc(doc(ann, "names/squadron"), { uid: "ann" }));
});
test("a reader's Squad is seen by its members, changed by who made it, and left by anyone", async () => {
  const s = { name: "Team", by: "ann", members: ["ann"], at: 1 }, ref = db => doc(db, "squads", T);
  await assertFails(setDoc(ref(bob), s)); await assertFails(setDoc(doc(ann, "squads/path-beginner"), s)); await assertFails(setDoc(doc(ann, "squads/creator"), { ...s, name: "creator" })); await assertFails(setDoc(ref(ann), { ...s, name: "Creator" })); await assertFails(setDoc(ref(ann), { ...s, name: "a b" }));
  await assertSucceeds(setDoc(ref(ann), s)); await assertFails(getDoc(ref(bob))); await assertFails(updateDoc(ref(bob), { members: ["ann", "bob"] }));
  await assertSucceeds(updateDoc(ref(ann), { members: ["ann", "bob", "cat"] })); await assertSucceeds(getDoc(ref(bob)));
  await assertSucceeds(getDocs(query(collection(bob, "squads"), where("members", "array-contains", "bob")))); await assertFails(getDocs(collection(bob, "squads")));
  await assertFails(updateDoc(ref(bob), { members: ["ann", "bob"] })); await assertFails(updateDoc(ref(bob), { by: "bob" })); await assertFails(updateDoc(ref(ann), { members: ["bob"] })); await assertFails(updateDoc(ref(ann), { members: ["ann", ...Array(50).fill("x")] })); await assertFails(deleteDoc(ref(bob)));
  await assertSucceeds(updateDoc(ref(cat), { members: ["ann", "bob"] })); await assertFails(getDoc(ref(cat)));
  await assertSucceeds(setDoc(doc(own, "squads/creator"), { name: "creator", by: "own", members: ["own"], at: 1 })); await assertSucceeds(getDoc(doc(cat, "squads/creator"))); await assertFails(updateDoc(doc(ann, "squads/creator"), { members: ["ann"] }));
});
test("a roadmap's Squad takes only readers who may see the roadmap, each for themselves", async () => {
  const at = { at: 1 }, m = (db, id, uid) => doc(db, "squads", id, "members", uid);
  await assertFails(getDocs(collection(ann, "squads/path-beginner/members")));
  await assertSucceeds(setDoc(m(ann, "path-beginner", "ann"), at)); await assertSucceeds(setDoc(m(bob, "path-beginner", "bob"), at)); await assertFails(setDoc(m(ann, "path-beginner", "cat"), at)); await assertFails(setDoc(m(ann, "path-other", "ann"), at)); await assertFails(setDoc(m(ann, T, "ann"), at));
  await assertSucceeds(getDocs(query(collection(ann, "squads/path-beginner/members"), orderBy("at"), limit(30)))); await assertFails(getDocs(collection(cat, "squads/path-beginner/members")));
  await assertSucceeds(setDoc(m(ann, "path-terraform", "ann"), at)); await assertFails(setDoc(m(bob, "path-terraform", "bob"), at));
});
test("a shared note is read by who it mentions, and by nobody else", async () => {
  const read = (db, id) => getDoc(doc(db, "shared", id));
  await assertSucceeds(share(ann, "ann", "n1", { to: ["bob"], names: ["bob"] })); await assertSucceeds(read(bob, "ann~n1")); await assertFails(read(cat, "ann~n1")); await assertFails(read(own, "ann~n1")); await assertFails(getDocs(collection(bob, "shared"))); await assertSucceeds(getDocs(query(collection(ann, "shared"), where("by", "==", "ann"))));
  await assertSucceeds(read(cat, "ann~none"));
  await assertFails(share(bob, "ann", "n1", { to: ["cat"], names: ["cat"] })); await assertFails(share(ann, "ann", "n2", {})); await assertFails(share(ann, "ann", "n2", { to: ["bob"], names: [] })); await assertFails(deleteDoc(doc(bob, "shared/ann~n1")));
  await assertSucceeds(share(ann, "ann", "n3", { squads: [T], labels: ["Team"] })); await assertSucceeds(read(bob, "ann~n3")); await assertFails(read(cat, "ann~n3")); await assertFails(share(cat, "cat", "n1", { squads: [T], labels: ["Team"] }));
  await assertSucceeds(share(cat, "cat", "n1", { squads: ["creator"], labels: ["creator"] })); await assertSucceeds(read(own, "cat~n1")); await assertFails(read(bob, "cat~n1"));
});
test("a roadmap's Squad is mentioned only in that roadmap's notes, and everyone only by the owner", async () => {
  const b = { squads: ["path-beginner"], labels: ["30DaysBeginnerPathSquad"] }, all = { squads: ["alldatastreakusers"], labels: ["alldatastreakusers"] }, call = (db, s, id, from) => setDoc(doc(db, "calls", s, "notes", id), { from, at: now() });
  await assertSucceeds(share(ann, "ann", "beginner~step-a~1", b)); await assertFails(share(ann, "ann", "roadmap~week-1~1", b)); await assertFails(share(ann, "ann", "1", b)); await assertFails(share(cat, "cat", "beginner~step-a~1", b));
  await assertSucceeds(getDoc(doc(bob, "shared/ann~beginner~step-a~1"))); await assertFails(getDoc(doc(cat, "shared/ann~beginner~step-a~1")));
  await assertSucceeds(call(ann, "path-beginner", "ann~beginner~step-a~1", "ann")); await assertFails(call(bob, "path-beginner", "ann~beginner~step-a~1", "bob")); await assertFails(call(ann, "path-beginner", "ann~n1", "ann")); await assertFails(call(ann, "alldatastreakusers", "ann~beginner~step-a~1", "ann"));
  const hear = (db, s) => getDocs(query(collection(db, "calls", s, "notes"), orderBy("at", "desc"), limit(5))); await assertSucceeds(hear(bob, "path-beginner")); await assertFails(hear(cat, "path-beginner"));
  await assertFails(share(ann, "ann", "n4", all)); await assertSucceeds(share(own, "own", "n4", all)); await assertSucceeds(call(own, "alldatastreakusers", "own~n4", "own")); await assertSucceeds(hear(cat, "alldatastreakusers")); await assertSucceeds(getDoc(doc(cat, "shared/own~n4"))); await assertFails(hear(out, "alldatastreakusers"));
});
test("an inbox takes one notification per note, and only from who mentions its reader", async () => {
  const put = (db, to, id, v) => setDoc(doc(db, "inbox", to, "items", id), v);
  await assertSucceeds(put(ann, "bob", "ann~n1", mention("ann"))); await assertFails(put(ann, "bob", "ann~n1", mention("ann"))); await assertFails(put(ann, "cat", "ann~n1", mention("ann"))); await assertFails(put(cat, "bob", "ann~n1", mention("cat"))); await assertFails(put(ann, "bob", "ann~n9", mention("ann"))); await assertFails(put(bob, "ann", "ann~n1", mention("ann")));
  await assertSucceeds(put(ann, "bob", "ann~n3", mention("ann"))); await assertFails(put(ann, "cat", "ann~n3", mention("ann"))); await assertSucceeds(put(cat, "own", "cat~n1", mention("cat")));
  const added = { kind: "added", from: "ann", squad: T, name: "Team", at: now() };
  await assertSucceeds(put(ann, "bob", "added-" + T, added)); await assertFails(put(ann, "cat", "added-" + T, added)); await assertFails(put(bob, "ann", "added-" + T, { ...added, from: "bob" })); await assertFails(put(ann, "bob", "added-" + T + "x", added));
  await assertSucceeds(getDocs(query(collection(bob, "inbox/bob/items"), orderBy("at", "desc"), limit(20)))); await assertFails(getDocs(collection(ann, "inbox/bob/items"))); await assertSucceeds(deleteDoc(doc(bob, "inbox/bob/items/ann~n1")));
});
test("the owner manages every Squad, and nobody else touches the ones that come by themselves", async () => {
  const setup = db => doc(db, "site/squads"), m = (db, uid) => doc(db, "squads/path-beginner/members", uid), ref = db => doc(db, "squads", T), put = (db, v) => setDoc(setup(db), v, { merge: true });
  await assertSucceeds(getDocs(query(collection(own, "squads"), limit(500)))); await assertFails(getDocs(query(collection(ann, "squads"), limit(500)))); await assertSucceeds(getDoc(setup(bob))); await assertFails(getDoc(setup(out)));
  await assertFails(put(ann, { names: {} })); await assertFails(put(own, { other: 1 })); await assertSucceeds(put(own, { names: { "path-beginner": { name: "Starters", about: "x" } }, low: { "path-beginner": "starters" } }));
  await assertFails(setDoc(doc(cat, "names/starters"), { uid: "cat" })); await assertSucceeds(setDoc(doc(cat, "names/starter"), { uid: "cat" }));
  // A reader's Squad: renamed and changed by the owner, but its maker stays.
  await assertSucceeds(updateDoc(ref(own), { name: "Crew", about: "Night work", members: ["ann", "bob", "cat"] })); await assertFails(updateDoc(ref(bob), { name: "Mine" })); await assertFails(updateDoc(ref(own), { members: ["bob"] })); await assertFails(updateDoc(ref(own), { by: "own" })); await assertFails(updateDoc(ref(own), { about: "x".repeat(161) }));
  await assertSucceeds(setDoc(doc(own, "inbox/cat/items/added-" + T), { kind: "added", from: "own", squad: T, name: "Crew", at: now() }));
  await assertFails(share(own, "own", "n5", { squads: [T], labels: ["Crew"] })); await assertFails(getDoc(doc(own, "shared/ann~n3")));
  // @creator with more people; they can leave, and can't change it.
  await assertSucceeds(updateDoc(doc(own, "squads/creator"), { members: ["own", "bob"] })); await assertFails(updateDoc(doc(bob, "squads/creator"), { members: ["own", "bob", "cat"] })); await assertSucceeds(getDoc(doc(bob, "shared/cat~n1"))); await assertSucceeds(updateDoc(doc(bob, "squads/creator"), { members: ["own"] })); await assertFails(getDoc(doc(bob, "shared/cat~n1"))); await assertFails(updateDoc(doc(own, "squads/creator"), { members: ["bob"] }));
  // Removed from a roadmap's Squad: enrolling again doesn't bring them back.
  await assertSucceeds(getDoc(doc(bob, "shared/ann~beginner~step-a~1"))); await assertFails(deleteDoc(m(ann, "bob"))); await assertSucceeds(deleteDoc(m(own, "bob"))); await assertSucceeds(put(own, { out: { "path-beginner": { bob: 1 } } }));
  await assertFails(setDoc(m(bob, "bob"), { at: 2 })); await assertFails(getDoc(doc(bob, "shared/ann~beginner~step-a~1"))); await assertSucceeds(setDoc(m(own, "bob"), { at: 2 })); await assertSucceeds(getDoc(doc(bob, "shared/ann~beginner~step-a~1")));
  // Removed from everyone: they don't hear what everyone is told.
  const hear = db => getDocs(query(collection(db, "calls/alldatastreakusers/notes"), limit(5))); await assertSucceeds(hear(cat)); await assertSucceeds(put(own, { out: { alldatastreakusers: { cat: 1 } } })); await assertFails(hear(cat)); await assertFails(getDoc(doc(cat, "shared/own~n4"))); await assertSucceeds(hear(bob));
  await assertSucceeds(put(own, { out: { alldatastreakusers: { cat: deleteField() } } })); await assertSucceeds(hear(cat));
  await assertSucceeds(deleteDoc(ref(own)));
});
