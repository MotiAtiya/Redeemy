// Security rules tests. They need the Firebase CLI and Java, and talk only to the
// local emulator (project id demo-redeemy): npm run test:rules
import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { initializeApp, deleteApp } from 'firebase/app';
import {
  Timestamp, collection, connectFirestoreEmulator, deleteDoc, deleteField, doc, getDoc, getDocs,
  getFirestore, limit, onSnapshot, query, runTransaction, serverTimestamp, setDoc, setLogLevel,
  updateDoc, where, writeBatch,
} from 'firebase/firestore';
import {
  connectStorageEmulator, deleteObject, getBytes, getStorage, listAll, ref, uploadBytes,
} from 'firebase/storage';

const PROJECT = 'demo-redeemy';
const [fsHost, fsPort] = (process.env.FIRESTORE_EMULATOR_HOST ?? '127.0.0.1:28080').split(':');
const [stHost, stPort] = (process.env.FIREBASE_STORAGE_EMULATOR_HOST ?? '127.0.0.1:29199').split(':');
const ITEM_TYPES = ['credits', 'warranties', 'subscriptions', 'occasions', 'documents'];
const IMAGE_TYPES = ['credits', 'warranties', 'documents'];

setLogLevel('silent');

const apps = [];
function client(uid) {
  const app = initializeApp(
    { projectId: PROJECT, apiKey: 'demo', storageBucket: `${PROJECT}.appspot.com` },
    uid ?? 'signed-out',
  );
  apps.push(app);
  // 'owner' is the emulator's admin token: it bypasses the rules, for test setup only
  const mockUserToken = uid === 'owner' ? 'owner' : uid ? { sub: uid, user_id: uid } : undefined;
  const db = getFirestore(app);
  connectFirestoreEmulator(db, fsHost, Number(fsPort), mockUserToken ? { mockUserToken } : {});
  const st = getStorage(app);
  st.maxOperationRetryTime = 3000;
  st.maxUploadRetryTime = 3000;
  connectStorageEmulator(st, stHost, Number(stPort), mockUserToken ? { mockUserToken } : {});
  return { uid, db, st };
}

let root, admin, member, exMember, owner, stranger, signedOut;
before(() => {
  root = client('owner');
  admin = client('alice');
  member = client('bob');
  exMember = client('eve');
  owner = client('carol');
  stranger = client('mallory');
  signedOut = client(null);
});
after(() => Promise.all(apps.map((app) => deleteApp(app))));

const allow = (promise) => promise;
async function deny(promise) {
  await assert.rejects(promise, (err) => {
    assert.match(String(err.code), /permission-denied|storage\/unauthorized|storage\/unauthenticated/);
    return true;
  });
}

let counter = 0;
const uniqueId = (prefix) => `${prefix}${Date.now().toString(36)}${counter++}`;
const entry = (name, extra = {}) => ({ displayName: name, joinedAt: Timestamp.now(), ...extra });
const inMinutes = (n) => Timestamp.fromMillis(Date.now() + n * 60_000);
const CHARSET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const newCode = () => Array.from({ length: 10 }, () => CHARSET[Math.floor(Math.random() * 32)]).join('');

/** alice = admin, bob + carol = members, eve = ex-member, mallory = stranger */
async function makeFamily({ expiresAt = inMinutes(5), members = {}, ...fields } = {}) {
  const id = uniqueId('fam');
  const code = newCode();
  await setDoc(doc(root.db, 'families', id), {
    id, name: 'Cohen', adminId: 'alice', maxMembers: 6,
    inviteCode: code, inviteCodeExpiresAt: expiresAt,
    members: { alice: entry('Alice'), bob: entry('Bob'), carol: entry('Carol'), ...members },
    createdAt: Timestamp.now(), updatedAt: Timestamp.now(), ...fields,
  });
  await setDoc(doc(root.db, 'invites', code), { familyId: id, expiresAt });
  return { id, code };
}
async function makeItem(type, data) {
  const id = uniqueId('item');
  await setDoc(doc(root.db, type, id), { id, ...data });
  return id;
}
const join = (who, familyId, inviteCode) =>
  updateDoc(doc(who.db, 'families', familyId), {
    [`members.${who.uid}`]: entry('Joiner', inviteCode === undefined ? {} : { inviteCode }),
    updatedAt: serverTimestamp(),
  });

// ---------------------------------------------------------------------------
// Families: reading and membership lookup
// ---------------------------------------------------------------------------

test('family: only members can read it', async () => {
  const { id } = await makeFamily();
  await allow(getDoc(doc(admin.db, 'families', id)));
  await allow(getDoc(doc(member.db, 'families', id)));
  for (const who of [stranger, exMember, signedOut]) await deny(getDoc(doc(who.db, 'families', id)));
});

test('family: a deleted family reads as missing, not denied', async () => {
  const snap = await getDoc(doc(stranger.db, 'families', uniqueId('gone')));
  assert.equal(snap.exists(), false);
});

test('family: strangers cannot list families or search them by code', async () => {
  const { code } = await makeFamily();
  const families = collection(stranger.db, 'families');
  await deny(getDocs(families));
  await deny(getDocs(query(families, where('inviteCode', '==', code))));
  await deny(getDocs(query(families, where('inviteCodeExpiresAt', '>', Timestamp.now()))));
  await deny(getDocs(query(families, where('adminId', '==', 'alice'))));
  await deny(getDocs(query(families, where('members.alice.joinedAt', '!=', null))));
});

test('family: the membership lookup works for admin, member and somebody with no family', async () => {
  const { id } = await makeFamily();
  const managed = (who) => getDocs(query(collection(who.db, 'families'), where('adminId', '==', who.uid)));
  const joined = (who) => getDocs(query(
    collection(who.db, 'families'), where(`members.${who.uid}.joinedAt`, '!=', null), limit(50)));
  assert.ok((await managed(admin)).docs.some((d) => d.id === id));
  assert.ok((await joined(member)).docs.some((d) => d.id === id));
  const loner = client(uniqueId('loner'));
  assert.equal((await managed(loner)).size, 0);
  assert.equal((await joined(loner)).size, 0);
  assert.equal((await getDoc(doc(loner.db, 'users', loner.uid))).exists(), false);
});

test('family: a removed member loses a running listener', { timeout: 10_000 }, async () => {
  const { id } = await makeFamily();
  const error = new Promise((resolve, reject) => {
    const unsubscribe = onSnapshot(doc(member.db, 'families', id), (snap) => {
      if (snap.data()?.members.bob) {
        updateDoc(doc(admin.db, 'families', id), { 'members.bob': deleteField() }).catch(reject);
      }
    }, (err) => { unsubscribe(); resolve(err); });
  });
  assert.equal((await error).code, 'permission-denied');
});

// ---------------------------------------------------------------------------
// Families: creating, inviting, joining
// ---------------------------------------------------------------------------

function createFamily(who, { members, adminId = who.uid, code = newCode(), maxMembers = 6 } = {}) {
  const id = uniqueId('fam');
  return runTransaction(who.db, async (tx) => {
    tx.set(doc(who.db, 'families', id), {
      id, name: 'New', adminId, maxMembers, inviteCode: code, inviteCodeExpiresAt: inMinutes(5),
      members: members ?? { [who.uid]: entry('Me') },
      createdAt: serverTimestamp(), updatedAt: serverTimestamp(),
    });
    tx.set(doc(who.db, 'invites', code), { familyId: id, expiresAt: inMinutes(5) });
    tx.set(doc(who.db, 'users', who.uid), { familyId: id }, { merge: true });
  }).then(() => id);
}

test('create family: with its first invite, only for yourself', async () => {
  await allow(createFamily(stranger));
  await deny(createFamily(stranger, { adminId: 'alice' }));
  await deny(createFamily(stranger, { members: { mallory: entry('M'), alice: entry('A') } }));
  await deny(createFamily(stranger, { members: {} }));
  await deny(createFamily(stranger, { maxMembers: 500 }));
  await deny(createFamily(stranger, { code: 'ABC234' })); // short enough to guess
});

test('create family: the previously installed app version can still do it', async () => {
  const ref_ = doc(collection(stranger.db, 'families'));
  await allow(setDoc(ref_, {
    name: 'Old', adminId: 'mallory', maxMembers: 6, inviteCode: 'ABC234', inviteCodeExpiresAt: inMinutes(5),
    members: { mallory: entry('M') }, createdAt: serverTimestamp(), updatedAt: serverTimestamp(),
  }));
  await allow(updateDoc(ref_, { id: ref_.id }));
});

test('invites: can be opened by code but never listed', async () => {
  const { id, code } = await makeFamily();
  assert.equal((await getDoc(doc(stranger.db, 'invites', code))).data().familyId, id);
  await allow(getDoc(doc(stranger.db, 'invites', newCode())));
  await deny(getDoc(doc(signedOut.db, 'invites', code)));
  for (const who of [stranger, member, admin]) {
    await deny(getDocs(collection(who.db, 'invites')));
    await deny(getDocs(query(collection(who.db, 'invites'), where('familyId', '==', id))));
  }
});

test('invites: only the family admin creates and removes them', async () => {
  const { id, code } = await makeFamily();
  const invite = { familyId: id, expiresAt: inMinutes(5) };
  for (const who of [stranger, exMember, member]) {
    await deny(setDoc(doc(who.db, 'invites', newCode()), invite));
    await deny(deleteDoc(doc(who.db, 'invites', code)));
  }
  await deny(setDoc(doc(admin.db, 'invites', newCode()), { ...invite, expiresAt: inMinutes(60 * 48) }));
  await deny(updateDoc(doc(admin.db, 'invites', code), { expiresAt: inMinutes(60) }));
  await allow(setDoc(doc(admin.db, 'invites', newCode()), invite));
  await allow(deleteDoc(doc(admin.db, 'invites', code)));
});

test('join: needs the live code of that family', async () => {
  const { id, code } = await makeFamily();
  const other = await makeFamily();
  const expired = await makeFamily({ expiresAt: inMinutes(-1) });
  await deny(join(stranger, id));
  await deny(join(stranger, id, newCode()));
  await deny(join(stranger, id, other.code));
  await deny(join(stranger, expired.id, expired.code));
  await allow(join(stranger, id, code));
  await allow(getDoc(doc(stranger.db, 'families', id)));
});

test('join: not into a full family, not after the code was removed', async () => {
  const extra = { u4: entry('4'), u5: entry('5'), u6: entry('6') };
  const full = await makeFamily({ members: extra });
  await deny(join(stranger, full.id, full.code));
  const { id, code } = await makeFamily();
  await deleteDoc(doc(admin.db, 'invites', code));
  await deny(join(exMember, id, code));
});

test('join: cannot touch anything except your own entry', async () => {
  const { id, code } = await makeFamily();
  const family = doc(stranger.db, 'families', id);
  const me = entry('M', { inviteCode: code });
  await deny(updateDoc(family, { members: { mallory: me } })); // evicts everybody
  await deny(updateDoc(family, { 'members.mallory': me, 'members.bob': deleteField() }));
  await deny(updateDoc(family, { 'members.mallory': me, 'members.bob.displayName': 'x' }));
  await deny(updateDoc(family, { 'members.mallory': me, adminId: 'mallory' }));
  await deny(updateDoc(family, { 'members.mallory': me, name: 'Hacked' }));
  await deny(updateDoc(family, { 'members.eve': me }));
});

// ---------------------------------------------------------------------------
// Families: members and admin
// ---------------------------------------------------------------------------

test('member: can rename themselves and leave, nothing else', async () => {
  const { id } = await makeFamily();
  const family = doc(member.db, 'families', id);
  await allow(updateDoc(family, { 'members.bob.displayName': 'Bobby', updatedAt: serverTimestamp() }));
  await deny(updateDoc(family, { 'members.carol.displayName': 'x' }));
  await deny(updateDoc(family, { 'members.carol': deleteField() }));
  await deny(updateDoc(family, { 'members.alice': deleteField() }));
  await deny(updateDoc(family, { 'members.mallory': entry('M') }));
  await deny(updateDoc(family, { adminId: 'bob' }));
  await deny(updateDoc(family, { name: 'x' }));
  await deny(updateDoc(family, { inviteCodeExpiresAt: inMinutes(500) }));
  await deny(updateDoc(family, { maxMembers: 100 }));
  await deny(deleteDoc(family));
  await allow(updateDoc(family, { 'members.bob': deleteField() }));
  await deny(getDoc(family));
  await deny(updateDoc(family, { 'members.bob': entry('Bob') })); // back in without a code
});

test('admin: manages the family but cannot pull people in', async () => {
  const { id } = await makeFamily();
  const family = doc(admin.db, 'families', id);
  await allow(updateDoc(family, { name: 'Levi', updatedAt: serverTimestamp() }));
  await deny(updateDoc(family, { 'members.mallory': entry('M') }));
  await deny(updateDoc(family, { 'members.bob.displayName': 'x' }));
  await deny(updateDoc(family, { maxMembers: 100 }));
  await deny(updateDoc(family, { adminId: 'mallory' }));
  await allow(updateDoc(family, { 'members.bob': deleteField() }));
  await deny(updateDoc(family, { 'members.alice': deleteField() })); // leaves nobody in charge
  await allow(updateDoc(family, { 'members.alice': deleteField(), adminId: 'carol' }));
  await deny(getDoc(family));
  await allow(deleteDoc(doc(owner.db, 'families', id)));
});

test('admin: replaces the code and leaves in one step', async () => {
  const { id, code } = await makeFamily();
  const next = newCode();
  const replace = writeBatch(admin.db);
  replace.delete(doc(admin.db, 'invites', code));
  replace.set(doc(admin.db, 'invites', next), { familyId: id, expiresAt: inMinutes(5) });
  replace.update(doc(admin.db, 'families', id), { inviteCode: next, inviteCodeExpiresAt: inMinutes(5) });
  await allow(replace.commit());
  await deny(join(stranger, id, code));

  const leave = writeBatch(admin.db);
  leave.delete(doc(admin.db, 'invites', next));
  leave.update(doc(admin.db, 'families', id), { 'members.alice': deleteField(), adminId: 'bob', inviteCode: '' });
  await allow(leave.commit());
  await deny(join(stranger, id, next));
});

// ---------------------------------------------------------------------------
// Items — same rules for all five collections
// ---------------------------------------------------------------------------

for (const type of ITEM_TYPES) {
  test(`${type}: personal items are private to their owner`, async () => {
    const id = await makeItem(type, { userId: 'carol' });
    await allow(getDoc(doc(owner.db, type, id)));
    await allow(getDocs(query(collection(owner.db, type), where('userId', '==', 'carol'))));
    await allow(updateDoc(doc(owner.db, type, id), { notes: 'x' }));
    for (const who of [admin, stranger, signedOut]) {
      await deny(getDoc(doc(who.db, type, id)));
      await deny(updateDoc(doc(who.db, type, id), { notes: 'x' }));
      await deny(deleteDoc(doc(who.db, type, id)));
    }
    await deny(getDocs(query(collection(stranger.db, type), where('userId', '==', 'carol'))));
    await allow(deleteDoc(doc(owner.db, type, id)));
  });

  test(`${type}: creating only for yourself, and only in your own family`, async () => {
    const { id: familyId } = await makeFamily();
    const create = (who, data) => setDoc(doc(collection(who.db, type)), data);
    await allow(create(stranger, { userId: 'mallory' }));
    await allow(create(member, { userId: 'bob', familyId, createdBy: 'bob' }));
    await deny(create(stranger, { userId: 'carol' }));
    await deny(create(stranger, { userId: 'mallory', familyId }));
    await deny(create(exMember, { userId: 'eve', familyId }));
    await deny(create(member, { userId: 'bob', familyId, createdBy: 'carol' }));
    await deny(create(signedOut, { userId: 'bob' }));
  });

  test(`${type}: family members read and edit, but ownership never moves`, async () => {
    const { id: familyId } = await makeFamily();
    const id = await makeItem(type, { userId: 'carol', familyId, createdBy: 'carol' });
    const item = (who) => doc(who.db, type, id);
    await allow(getDoc(item(member)));
    await allow(getDocs(query(collection(member.db, type), where('familyId', '==', familyId))));
    await allow(updateDoc(item(member), { notes: 'x' }));
    for (const who of [stranger, exMember]) {
      await deny(getDoc(item(who)));
      await deny(getDocs(query(collection(who.db, type), where('familyId', '==', familyId))));
      await deny(updateDoc(item(who), { notes: 'x' }));
    }
    await deny(updateDoc(item(member), { userId: 'bob' }));
    await deny(updateDoc(item(admin), { userId: 'alice' }));
    await deny(updateDoc(item(owner), { userId: 'bob' }));
    await deny(updateDoc(item(member), { createdBy: 'bob' }));
    await deny(updateDoc(item(member), { familyId: deleteField() }));
    const bobs = await createFamily(member);
    await deny(updateDoc(item(member), { familyId: bobs }));
    await deny(deleteDoc(item(member)));
    await allow(deleteDoc(item(admin)));
  });

  test(`${type}: sharing with and taking back from a family`, async () => {
    const { id: familyId } = await makeFamily();
    const id = await makeItem(type, { userId: 'carol' });
    const untag = { familyId: deleteField(), createdBy: deleteField(), createdByName: deleteField() };
    await allow(updateDoc(doc(owner.db, type, id), { familyId, createdBy: 'carol', createdByName: 'C' }));
    await allow(getDocs(query(collection(admin.db, type), where('userId', '==', 'carol'), where('familyId', '==', familyId))));
    await allow(updateDoc(doc(admin.db, type, id), untag));
    await deny(getDoc(doc(admin.db, type, id)));
    const evesItem = await makeItem(type, { userId: 'eve' });
    await deny(updateDoc(doc(exMember.db, type, evesItem), { familyId, createdBy: 'eve' }));
    // An ex-member keeps control of an item that was left behind in the family
    const leftBehind = await makeItem(type, { userId: 'eve', familyId, createdBy: 'eve' });
    await allow(updateDoc(doc(exMember.db, type, leftBehind), { notes: 'x' }));
    await allow(updateDoc(doc(exMember.db, type, leftBehind), untag));
  });
}

// ---------------------------------------------------------------------------
// Users and events
// ---------------------------------------------------------------------------

test('users: only your own profile', async () => {
  await allow(setDoc(doc(owner.db, 'users', 'carol'), { displayName: 'Carol' }, { merge: true }));
  await allow(getDoc(doc(owner.db, 'users', 'carol')));
  for (const who of [stranger, admin, signedOut]) {
    await deny(getDoc(doc(who.db, 'users', 'carol')));
    await deny(setDoc(doc(who.db, 'users', 'carol'), { familyId: 'x' }, { merge: true }));
  }
  await deny(getDocs(collection(stranger.db, 'users')));
  await allow(deleteDoc(doc(owner.db, 'users', 'carol')));
});

test('events: write-only, for yourself', async () => {
  const event = doc(collection(owner.db, 'events'));
  await allow(setDoc(event, { type: 'sign_in', userId: 'carol', platform: 'web' }));
  await deny(setDoc(doc(collection(stranger.db, 'events')), { type: 'sign_in', userId: 'carol' }));
  await deny(getDoc(event));
  await deny(updateDoc(event, { type: 'x' }));
  await deny(deleteDoc(event));
});

// ---------------------------------------------------------------------------
// Storage
// ---------------------------------------------------------------------------

const BYTES = new Uint8Array([0xff, 0xd8, 0xff]);
const JPEG = { contentType: 'image/jpeg' };

for (const type of IMAGE_TYPES) {
  test(`${type} images: follow the item they belong to`, async () => {
    const { id: familyId } = await makeFamily();
    const id = await makeItem(type, { userId: 'carol', familyId });
    const file = (who, name = '0_full.jpg') => ref(who.st, `${type}/${id}/${name}`);

    await allow(uploadBytes(file(owner), BYTES, JPEG));
    await allow(uploadBytes(file(member, '1_full.jpg'), BYTES, JPEG)); // relative adds a photo
    await allow(uploadBytes(file(member), BYTES, JPEG)); // relative replaces a photo
    for (const who of [owner, member, admin]) {
      await allow(getBytes(file(who)));
      assert.equal((await listAll(ref(who.st, `${type}/${id}`))).items.length, 2);
    }
    for (const who of [stranger, exMember, signedOut]) {
      await deny(getBytes(file(who)));
      await deny(listAll(ref(who.st, `${type}/${id}`)));
      await deny(uploadBytes(file(who), BYTES, JPEG));
      await deny(uploadBytes(file(who, 'new.jpg'), BYTES, JPEG));
      await deny(deleteObject(file(who)));
    }
    await deny(deleteObject(file(member)));
    await allow(deleteObject(file(admin)));
    await allow(deleteObject(file(owner, '1_full.jpg')));
  });

  test(`${type} images: personal items, file type, size and order of deletion`, async () => {
    const id = await makeItem(type, { userId: 'carol' });
    const file = (who, name = '0_full.jpg') => ref(who.st, `${type}/${id}/${name}`);
    await allow(uploadBytes(file(owner), BYTES, JPEG));
    await allow(getBytes(file(owner)));
    for (const who of [stranger, admin]) {
      await deny(getBytes(file(who)));
      await deny(uploadBytes(file(who), BYTES, JPEG));
      await deny(deleteObject(file(who)));
    }
    for (const contentType of ['image/svg+xml', 'text/html', 'image/png']) {
      await deny(uploadBytes(file(owner, 'x.jpg'), BYTES, { contentType }));
    }
    await deny(uploadBytes(file(owner, 'big.jpg'), new Uint8Array(5 * 1024 * 1024), JPEG));
    await deny(uploadBytes(ref(owner.st, `${type}/${uniqueId('none')}/0_full.jpg`), BYTES, JPEG));
    await deleteDoc(doc(owner.db, type, id));
    await deny(deleteObject(file(owner))); // images must be deleted before the item
  });
}

test('documents PDFs: only for documents, only PDFs, up to 10 MB', async () => {
  const { id: familyId } = await makeFamily();
  const id = await makeItem('documents', { userId: 'carol', familyId });
  const PDF = { contentType: 'application/pdf' };
  const pdf = (who, name = 'a.pdf') => ref(who.st, `documents/${id}/${name}`);

  await allow(uploadBytes(pdf(owner), BYTES, PDF));
  await allow(uploadBytes(pdf(member, 'b.pdf'), BYTES, PDF)); // a relative attaches one
  await allow(uploadBytes(pdf(owner, 'c.pdf'), new Uint8Array(10 * 1024 * 1024), PDF));
  await allow(getBytes(pdf(member)));
  for (const who of [stranger, exMember, signedOut]) {
    await deny(getBytes(pdf(who)));
    await deny(uploadBytes(pdf(who, 'd.pdf'), BYTES, PDF));
  }
  await deny(uploadBytes(pdf(owner, 'big.pdf'), new Uint8Array(10 * 1024 * 1024 + 1), PDF));
  await deny(uploadBytes(pdf(owner, 'e.html'), BYTES, PDF)); // the name must say PDF
  await deny(uploadBytes(pdf(owner, 'f.pdf'), BYTES, { contentType: 'text/html' }));
  // A PDF-sized JPEG is still refused
  await deny(uploadBytes(pdf(owner, 'g.jpg'), new Uint8Array(6 * 1024 * 1024), JPEG));

  for (const type of ['credits', 'warranties']) {
    const other = await makeItem(type, { userId: 'carol' });
    await deny(uploadBytes(ref(owner.st, `${type}/${other}/a.pdf`), BYTES, PDF));
  }
  await deny(deleteObject(pdf(member)));
  await allow(deleteObject(pdf(owner)));
});

test('storage: no other folders', async () => {
  const id = await makeItem('subscriptions', { userId: 'carol' });
  await deny(uploadBytes(ref(owner.st, `subscriptions/${id}/0_full.jpg`), BYTES, JPEG));
  await deny(uploadBytes(ref(owner.st, 'x.jpg'), BYTES, JPEG));
  await deny(listAll(ref(owner.st)));
});

// ---------------------------------------------------------------------------
// Browser reminders
// ---------------------------------------------------------------------------

test('push: each browser registration is private, and follows whoever signs in there', async () => {
  const id = uniqueId('push');
  const at = (who) => doc(who.db, 'pushSubscriptions', id);
  const data = (who, fields = {}) => ({
    userId: who.uid, endpoint: 'https://push.example/1', keys: {}, language: 'he', settings: {}, ...fields,
  });
  await deny(setDoc(at(signedOut), data(admin)));
  await deny(setDoc(at(stranger), data(admin)));
  await deny(setDoc(at(admin), data(admin, { endpoint: 'http://push.example/1' })));
  await deny(setDoc(at(admin), data(admin, { other: 1 })));
  await allow(setDoc(at(admin), data(admin)));
  await allow(getDoc(at(admin)));
  for (const who of [stranger, member, signedOut]) {
    await deny(getDoc(at(who)));
    await deny(deleteDoc(at(who)));
  }
  await deny(getDocs(collection(stranger.db, 'pushSubscriptions')));
  await deny(setDoc(at(stranger), data(stranger, { endpoint: 'https://push.example/2' })));
  await allow(setDoc(at(stranger), data(stranger))); // same browser, next person
  await allow(updateDoc(at(stranger), { nextAt: new Date() }));
  await allow(updateDoc(at(stranger), { nextAt: null }));
  await deny(updateDoc(at(stranger), { nextAt: 'soon' }));
  await deny(getDoc(at(admin)));
  await allow(deleteDoc(at(stranger)));
});

// ---------------------------------------------------------------------------
// Shared occasion lists: alice = admin, bob = member, carol = joins with a link,
// mallory = stranger
// ---------------------------------------------------------------------------

async function makeList({ members = {}, expiresAt = inMinutes(60 * 24), ...fields } = {}) {
  const id = uniqueId('list');
  const code = newCode();
  const all = { alice: entry('Alice'), bob: entry('Bob'), ...members };
  await setDoc(doc(root.db, 'occasionLists', id), {
    name: 'Cohen family', color: 'blue', adminId: 'alice',
    members: all, memberIds: Object.keys(all),
    inviteCode: code, inviteCodeExpiresAt: expiresAt,
    createdAt: Timestamp.now(), updatedAt: Timestamp.now(), ...fields,
  });
  await setDoc(doc(root.db, 'invites', code), {
    listId: id, expiresAt, listName: 'Cohen family', inviterName: 'Alice', counts: { birthday: 2 },
  });
  return { id, code };
}
const list = (who, id) => doc(who.db, 'occasionLists', id);
const joinList = (who, id, inviteCode) =>
  updateDoc(list(who, id), {
    [`members.${who.uid}`]: entry('Joiner', inviteCode === undefined ? {} : { inviteCode }),
    memberIds: [...['alice', 'bob'], who.uid],
    updatedAt: serverTimestamp(),
  });

test('lists: only members read them, and find them by memberIds', async () => {
  const { id } = await makeList();
  await allow(getDoc(list(admin, id)));
  await allow(getDoc(list(member, id)));
  for (const who of [stranger, signedOut]) await deny(getDoc(list(who, id)));
  const mine = (who) => getDocs(query(collection(who.db, 'occasionLists'), where('memberIds', 'array-contains', who.uid)));
  assert.ok((await mine(member)).docs.some((d) => d.id === id));
  await deny(getDocs(collection(stranger.db, 'occasionLists')));
  await deny(getDocs(query(collection(stranger.db, 'occasionLists'), where('memberIds', 'array-contains', 'alice'))));
});

test('create list: as its admin, alone or with your own household', async () => {
  const create = (who, fields) => setDoc(doc(collection(who.db, 'occasionLists')), {
    name: 'Mine', color: 'green', adminId: who.uid,
    members: { [who.uid]: entry('Me') }, memberIds: [who.uid],
    createdAt: serverTimestamp(), updatedAt: serverTimestamp(), ...fields,
  });
  await allow(create(stranger, {}));
  await deny(create(stranger, { adminId: 'alice' }));
  await deny(create(stranger, { name: '' }));
  await deny(create(stranger, { inviteCode: newCode() }));
  await deny(create(stranger, { memberIds: ['mallory', 'bob'] }));
  await deny(create(signedOut, {}));

  const { id: familyId } = await makeFamily();
  await setDoc(doc(root.db, 'users', 'alice'), { familyId }, { merge: true });
  const household = { alice: entry('Alice'), bob: entry('Bob') };
  await allow(create(admin, { members: household, memberIds: ['alice', 'bob'] }));
  // Nobody from outside the household is pulled in
  await deny(create(admin, { members: { ...household, mallory: entry('M') }, memberIds: ['alice', 'bob', 'mallory'] }));
  // memberIds must match members
  await deny(create(admin, { members: household, memberIds: ['alice'] }));
});

test('list invites: members make them, anyone with the code reads them', async () => {
  const { id, code } = await makeList();
  // Read before signing in: who invites to what. A family invite stays private.
  assert.equal((await getDoc(doc(signedOut.db, 'invites', code))).data().listId, id);
  const { code: familyCode } = await makeFamily();
  await deny(getDoc(doc(signedOut.db, 'invites', familyCode)));
  await deny(getDocs(collection(signedOut.db, 'invites')));

  const invite = (who, fields = {}) => {
    const next = newCode();
    return runTransaction(who.db, async (tx) => {
      tx.set(doc(who.db, 'invites', next), {
        listId: id, expiresAt: inMinutes(60 * 24 * 7), listName: 'Cohen family', inviterName: 'Bob', counts: {}, ...fields,
      });
      tx.update(list(who, id), { inviteCode: next, inviteCodeExpiresAt: inMinutes(60 * 24 * 7) });
    });
  };
  await allow(invite(member));
  await deny(invite(stranger));
  await deny(invite(member, { expiresAt: inMinutes(60 * 24 * 9) }));
  await deny(invite(member, { familyId: 'x' }));
  await allow(deleteDoc(doc(member.db, 'invites', code)));
  const { code: other } = await makeList();
  await deny(deleteDoc(doc(stranger.db, 'invites', other)));
});

test('join list: with a live invite of that list, only yourself', async () => {
  const { id, code } = await makeList();
  const { code: otherListCode } = await makeList();
  await deny(joinList(owner, id));
  await deny(joinList(owner, id, otherListCode));
  const { code: familyCode } = await makeFamily();
  await deny(joinList(owner, id, familyCode));
  // Bringing someone else along
  await deny(updateDoc(list(owner, id), {
    'members.carol': entry('C', { inviteCode: code }), 'members.mallory': entry('M'),
    memberIds: ['alice', 'bob', 'carol', 'mallory'],
  }));
  await deny(updateDoc(list(owner, id), { 'members.carol': entry('C', { inviteCode: code }), memberIds: ['alice', 'bob', 'carol'], name: 'Mine' }));
  await allow(joinList(owner, id, code));
  await allow(getDoc(list(owner, id)));

  const expired = await makeList({ expiresAt: inMinutes(-1) });
  await deny(joinList(owner, expired.id, expired.code));
});

test('list member: own reminders and leaving, nothing else', async () => {
  const { id } = await makeList({ members: { carol: entry('Carol') } });
  const L = (who) => list(who, id);
  await allow(updateDoc(L(member), { 'members.bob.reminders': 'day', updatedAt: serverTimestamp() }));
  await deny(updateDoc(L(member), { 'members.carol.reminders': 'none' }));
  await deny(updateDoc(L(member), { name: 'Bob\'s' }));
  await deny(updateDoc(L(member), { adminId: 'bob' }));
  await deny(updateDoc(L(member), { 'members.carol': deleteField(), memberIds: ['alice', 'bob'] }));
  await deny(updateDoc(L(stranger), { 'members.mallory.reminders': 'all' }));
  await allow(updateDoc(L(member), { 'members.bob': deleteField(), memberIds: ['alice', 'carol'] }));
  await deny(getDoc(L(member)));
});

test('list admin: renames, removes people, hands over when leaving, deletes', async () => {
  const { id } = await makeList({ members: { carol: entry('Carol') } });
  const L = (who) => list(who, id);
  await allow(updateDoc(L(admin), { name: 'Cohens', color: 'rose' }));
  await deny(updateDoc(L(admin), { name: 'x'.repeat(61) }));
  await deny(updateDoc(L(admin), { 'members.mallory': entry('M'), memberIds: ['alice', 'bob', 'carol', 'mallory'] }));
  await deny(updateDoc(L(admin), { 'members.bob.reminders': 'none' }));
  await allow(updateDoc(L(admin), { 'members.carol': deleteField(), memberIds: ['alice', 'bob'] }));
  // Leaving: the list goes to someone still in it
  await deny(updateDoc(L(admin), { 'members.alice': deleteField(), memberIds: ['bob'] }));
  await allow(updateDoc(L(admin), { 'members.alice': deleteField(), memberIds: ['bob'], adminId: 'bob' }));
  await deny(deleteDoc(L(admin)));
  await allow(deleteDoc(L(member)));
});

test('occasions in a list: every member reads and edits, nobody takes them over', async () => {
  const { id: listId } = await makeList({ members: { carol: entry('Carol') } });
  const id = await makeItem('occasions', { userId: 'carol', listId, createdBy: 'carol', name: 'Dana' });
  const item = (who) => doc(who.db, 'occasions', id);
  const inList = (who) => getDocs(query(collection(who.db, 'occasions'), where('listId', '==', listId)));
  await allow(getDoc(item(member)));
  assert.ok((await inList(member)).docs.some((d) => d.id === id));
  await allow(updateDoc(item(member), { name: 'Dana Cohen' }));
  for (const who of [stranger, signedOut]) {
    await deny(getDoc(item(who)));
    await deny(inList(who));
    await deny(updateDoc(item(who), { name: 'x' }));
  }
  await deny(updateDoc(item(member), { userId: 'bob' }));
  await deny(updateDoc(item(member), { createdBy: 'bob' }));
  await deny(updateDoc(item(member), { listId: deleteField() }));
  const { id: bobsList } = await makeList();
  await deny(updateDoc(item(member), { listId: bobsList }));
  const { id: familyId } = await makeFamily();
  await deny(updateDoc(item(member), { familyId }));
  // Deleting: whoever added it, or the list's admin
  await deny(deleteDoc(item(member)));
  await allow(deleteDoc(item(admin)));
});

test('occasions in a list: added by members, moved in and out by their owner', async () => {
  const { id: listId } = await makeList({ members: { carol: entry('Carol') } });
  const { id: familyId } = await makeFamily();
  const create = (who, data) => setDoc(doc(collection(who.db, 'occasions')), data);
  await allow(create(member, { userId: 'bob', listId, createdBy: 'bob' }));
  await deny(create(stranger, { userId: 'mallory', listId }));
  await deny(create(owner, { userId: 'carol', listId, familyId, createdBy: 'carol' }));

  // Carol's own, then shared with her household, moves into the list and back
  const id = await makeItem('occasions', { userId: 'carol', familyId, createdBy: 'carol' });
  const item = (who) => doc(who.db, 'occasions', id);
  await deny(updateDoc(item(owner), { listId }));                       // still in the family
  await allow(updateDoc(item(owner), { listId, familyId: deleteField() }));
  await allow(getDoc(item(member)));
  await allow(updateDoc(item(owner), { listId: deleteField(), familyId }));
  await deny(getDoc(item(stranger)));
  // Only into a list one is in, and only one's own
  const strangersList = await makeList({ adminId: 'mallory', members: { mallory: entry('M') } });
  await deny(updateDoc(item(owner), { listId: strangersList.id, familyId: deleteField() }));
  const bobs = await makeItem('occasions', { userId: 'bob' });
  await deny(updateDoc(doc(owner.db, 'occasions', bobs), { listId }));
});

test('the last one out deletes the list and everything in it', async () => {
  const id = uniqueId('list');
  await setDoc(doc(root.db, 'occasionLists', id), {
    name: 'Solo', color: 'blue', adminId: 'carol', members: { carol: entry('Carol') }, memberIds: ['carol'],
    createdAt: Timestamp.now(), updatedAt: Timestamp.now(),
  });
  // Left behind by someone who has since left
  await makeItem('occasions', { userId: 'eve', listId: id, createdBy: 'eve' });
  await makeItem('occasions', { userId: 'carol', listId: id, createdBy: 'carol' });
  const occasions = await getDocs(query(collection(owner.db, 'occasions'), where('listId', '==', id)));
  assert.equal(occasions.size, 2);
  const batch = writeBatch(owner.db);
  occasions.docs.forEach((d) => batch.delete(d.ref));
  await allow(batch.commit());
  await allow(deleteDoc(list(owner, id)));
});

test('lists: every member entry is well formed', async () => {
  const { id, code } = await makeList();
  const raw = (who, value) => updateDoc(list(who, id), {
    [`members.${who.uid}`]: value, memberIds: ['alice', 'bob', who.uid], updatedAt: serverTimestamp(),
  });
  await deny(raw(owner, { inviteCode: code, joinedAt: Timestamp.now() }));                       // no name
  await deny(raw(owner, { displayName: 7, inviteCode: code, joinedAt: Timestamp.now() }));
  await deny(raw(owner, { displayName: 'x'.repeat(81), inviteCode: code, joinedAt: Timestamp.now() }));
  await deny(raw(owner, { ...entry('C', { inviteCode: code }), admin: true }));
  await deny(raw(owner, entry('C', { inviteCode: code, reminders: 'always' })));
  await allow(raw(owner, entry('C', { inviteCode: code })));
  await deny(updateDoc(list(owner, id), { 'members.carol.reminders': 'loud' }));
  await deny(updateDoc(list(owner, id), { 'members.carol.displayName': '' }));
  await allow(updateDoc(list(owner, id), { 'members.carol.reminders': 'none' }));
  await deny(updateDoc(list(admin, id), { 'members.alice.displayName': deleteField() }));
});

test('lists: whoever the admin took out cannot come back', async () => {
  const { id, code } = await makeList({ members: { carol: entry('Carol') } });
  await deny(updateDoc(list(member, id), { removedIds: ['carol'] }));
  await allow(updateDoc(list(admin, id), {
    'members.carol': deleteField(), memberIds: ['alice', 'bob'], removedIds: ['carol'],
  }));
  await deny(joinList(owner, id, code));
  // Somebody else still joins with the same link
  await allow(updateDoc(list(stranger, id), {
    'members.mallory': entry('M', { inviteCode: code }), memberIds: ['alice', 'bob', 'mallory'], updatedAt: serverTimestamp(),
  }));
});

test('list invites: a replaced link keeps working until it expires', async () => {
  const { id, code } = await makeList();
  const next = newCode();
  await allow(runTransaction(member.db, async (tx) => {
    tx.set(doc(member.db, 'invites', next), {
      listId: id, expiresAt: inMinutes(60 * 24 * 7), listName: 'Cohen family', inviterName: 'Bob', counts: {},
    });
    tx.update(list(member, id), { inviteCode: next, inviteCodeExpiresAt: inMinutes(60 * 24 * 7) });
  }));
  await allow(joinList(owner, id, code));
});
