import {
  collection,
  updateDoc,
  setDoc,
  deleteField,
  doc,
  getDoc,
  getDocFromServer,
  getDocs,
  serverTimestamp,
  onSnapshot,
  runTransaction,
  query,
  where,
  limit,
  Timestamp,
  type Transaction,
  type Unsubscribe,
} from 'firebase/firestore';
import { auth, db } from './firebase';
import { logEvent } from './eventLog';
import { generateInviteCodeValue, normalizeInviteCode } from './inviteCode';
import { unshareItemsFromFamily } from './familyItems';
import { settleWithin } from './withTimeout';
import { FamilyRole, type Family, type FamilyMember } from '@/types/familyTypes';
import { useFamilyStore } from '@/stores/familyStore';
import type { User } from '@/types/userTypes';

const FAMILIES_COLLECTION = 'families';
/** invites/{code} → { familyId, expiresAt }. Can be opened by code, never listed. */
const INVITES_COLLECTION = 'invites';

/** Long enough for the other person to sign up in their own time. firestore.rules allow less than a day. */
const INVITE_CODE_TTL_HOURS = 12;

const errorCode = (err: unknown): string => (err as { code?: string })?.code ?? '';

function newInvite() {
  return {
    code: generateInviteCodeValue(),
    expiresAt: new Date(Date.now() + INVITE_CODE_TTL_HOURS * 60 * 60 * 1000),
  };
}

/** The name shown to the family: display name, or the start of the email address. */
export function familyDisplayName(user: User): string {
  return user.displayName ?? user.email?.split('@')[0] ?? 'Member';
}

function newMemberEntry(user: User) {
  return {
    displayName: familyDisplayName(user),
    ...(user.photoURL ? { photoURL: user.photoURL } : {}),
    joinedAt: serverTimestamp(),
  };
}

/**
 * Finds the family's current invite, to be deleted in the same transaction.
 * Families created before /invites existed have a code without an invite document.
 */
async function getCurrentInvite(transaction: Transaction, familyId: string, code?: string) {
  if (!code) return null;
  const snap = await transaction.get(doc(db, INVITES_COLLECTION, code));
  return snap.exists() && snap.data().familyId === familyId ? snap.ref : null;
}

function mapFirebaseError(error: unknown): string {
  const code = (error as { code?: string })?.code ?? '';
  if (code === 'permission-denied') return "You don't have permission to access this family.";
  if (code === 'not-found') return 'Family not found.';
  if (code.includes('network') || code === 'unavailable') return 'Check your connection and try again.';
  return 'Check your connection and try again.';
}

/**
 * Creates a new family with its first invite code.
 * Returns the new family ID.
 */
export async function createFamily(name: string, user: User): Promise<string> {
  try {
    const familyRef = doc(collection(db, FAMILIES_COLLECTION));
    const familyId = familyRef.id;
    const { code, expiresAt } = newInvite();

    // A transaction (and not a batch) because it fails right away when offline
    await runTransaction(db, async (transaction) => {
      transaction.set(familyRef, {
        id: familyId,
        name,
        adminId: user.uid,
        maxMembers: 6,
        inviteCode: code,
        inviteCodeExpiresAt: Timestamp.fromDate(expiresAt),
        members: { [user.uid]: newMemberEntry(user) },
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      transaction.set(doc(db, INVITES_COLLECTION, code), {
        familyId,
        expiresAt: Timestamp.fromDate(expiresAt),
      });
      // Persist familyId on the user document so it can be rehydrated on sign-in
      // if local AsyncStorage was cleared (e.g. after sign-out).
      transaction.set(doc(db, 'users', user.uid), { familyId }, { merge: true });
    });

    void logEvent('family_created', { metadata: { familyId } });
    return familyId;
  } catch (error) {
    throw new Error(mapFirebaseError(error));
  }
}

/**
 * Generates a fresh invite code for an existing family and cancels the previous
 * one. Returns the new code and expiry.
 */
export async function generateInviteCode(familyId: string): Promise<{ code: string; expiresAt: Date }> {
  try {
    const { code, expiresAt } = newInvite();
    const familyRef = doc(db, FAMILIES_COLLECTION, familyId);

    await runTransaction(db, async (transaction) => {
      const family = await transaction.get(familyRef);
      const oldInvite = await getCurrentInvite(transaction, familyId, family.data()?.inviteCode);
      if (oldInvite) transaction.delete(oldInvite);
      transaction.set(doc(db, INVITES_COLLECTION, code), {
        familyId,
        expiresAt: Timestamp.fromDate(expiresAt),
      });
      transaction.update(familyRef, {
        inviteCode: code,
        inviteCodeExpiresAt: Timestamp.fromDate(expiresAt),
        updatedAt: serverTimestamp(),
      });
    });

    return { code, expiresAt };
  } catch (error) {
    throw new Error(mapFirebaseError(error));
  }
}

/**
 * Sets up a real-time onSnapshot listener for a family document.
 * Converts Timestamps to JS Dates and writes to familyStore.
 * Calls onUserRemoved when the server says the current user is not a member
 * (left, kicked by admin, or family dissolved) — also when that happened while
 * the app was closed. Caller should clear familyId.
 *
 * Only the server decides: a locally cached snapshot can be older than a join
 * that just went through, so it never counts as a removal. It also never counts
 * as confirmed membership — see familyStore.confirmedMembership.
 *
 * Returns unsubscribe function — call on cleanup.
 */
export function subscribeToFamily(
  familyId: string,
  currentUid: string,
  onUserRemoved?: () => void,
): Unsubscribe {
  const docRef = doc(db, FAMILIES_COLLECTION, familyId);
  let backfilledUserDoc = false;

  return onSnapshot(
    docRef,
    // Also report when a cached snapshot gets confirmed by the server unchanged
    { includeMetadataChanges: true },
    (snapshot) => {
      const rawData = snapshot.data();
      if (!rawData || !(currentUid in (rawData.members ?? {}))) {
        useFamilyStore.getState().setFamily(null);
        if (!snapshot.metadata.fromCache) onUserRemoved?.();
        return;
      }
      if (!snapshot.metadata.fromCache) {
        useFamilyStore.getState().confirmMembership(currentUid, familyId);
      }

      // Self-heal: once we've confirmed membership, persist familyId on the
      // user doc so a future sign-in (with cleared AsyncStorage) can rehydrate
      // it. Best-effort, fire-and-forget — failure must not break the listener.
      if (!snapshot.metadata.fromCache && !backfilledUserDoc) {
        backfilledUserDoc = true;
        setDoc(doc(db, 'users', currentUid), { familyId }, { merge: true })
          .catch(() => { backfilledUserDoc = false; });
      }

      const data = rawData;
      const adminId: string = data.adminId;

      const members: Family['members'] = data.members ?? {};
      const memberList: FamilyMember[] = Object.entries(members)
        .map(([userId, memberData]) => ({
          userId,
          displayName: memberData.displayName,
          ...(memberData.photoURL ? { photoURL: memberData.photoURL } : {}),
          joinedAt: memberData.joinedAt instanceof Timestamp
            ? memberData.joinedAt.toDate()
            : new Date(memberData.joinedAt as Date),
          role: userId === adminId ? FamilyRole.ADMIN : FamilyRole.MEMBER,
        }))
        .sort((a, b) => {
          // Admin first
          if (a.role === FamilyRole.ADMIN) return -1;
          if (b.role === FamilyRole.ADMIN) return 1;
          return a.displayName.localeCompare(b.displayName);
        });

      const family: Family = {
        id: snapshot.id,
        name: data.name,
        adminId,
        maxMembers: data.maxMembers ?? 6,
        inviteCode: data.inviteCode,
        inviteCodeExpiresAt: data.inviteCodeExpiresAt instanceof Timestamp
          ? data.inviteCodeExpiresAt.toDate()
          : new Date(data.inviteCodeExpiresAt),
        members,
        memberList,
        createdAt: data.createdAt instanceof Timestamp
          ? data.createdAt.toDate()
          : new Date(data.createdAt),
        updatedAt: data.updatedAt instanceof Timestamp
          ? data.updatedAt.toDate()
          : new Date(data.updatedAt),
      };

      useFamilyStore.getState().setFamily(family);
    },
    (error) => {
      // Families are readable by members only, so a removed member gets this error
      // instead of a snapshot. After sign-out it only means nobody is signed in.
      if (error.code === 'permission-denied' && auth.currentUser?.uid === currentUid) {
        useFamilyStore.getState().setFamily(null);
        onUserRemoved?.();
        return;
      }
      useFamilyStore.getState().setError('Could not load family. Check your connection.');
    }
  );
}

export type JoinFamilyError =
  | 'invalid-code'
  | 'expired-code'
  | 'family-full'
  | 'network-error';

/**
 * Joins a family using an invite code. The rules accept the new member only with
 * a live code in their own entry. Returns the familyId on success.
 * Throws a JoinFamilyError string on validation failure.
 */
export async function joinFamily(
  inviteCode: string,
  user: User
): Promise<string> {
  const fail = (reason: JoinFamilyError): never => { throw reason; };
  const code = normalizeInviteCode(inviteCode);

  // Step 1: Open the invite. From the server: a cached one may be outdated.
  const invite = await getDocFromServer(doc(db, INVITES_COLLECTION, code))
    .catch(() => fail('network-error'));
  if (!invite.exists()) return fail('invalid-code');
  const { familyId, expiresAt } = invite.data() as { familyId: string; expiresAt: Timestamp };

  // Step 2: Join. Only members can read the family, so there is nothing to check
  // beforehand — the rules check expiry and capacity. The transaction reads
  // nothing; it is used because it fails right away when offline.
  try {
    await runTransaction(db, async (transaction) => {
      transaction.update(doc(db, FAMILIES_COLLECTION, familyId), {
        [`members.${user.uid}`]: { ...newMemberEntry(user), inviteCode: code },
        updatedAt: serverTimestamp(),
      });
      // Persist familyId on the user doc so that sign-in can restore it even
      // after local AsyncStorage was cleared.
      transaction.set(doc(db, 'users', user.uid), { familyId }, { merge: true });
    });
  } catch (err) {
    if (errorCode(err) === 'not-found') return fail('invalid-code'); // family is gone
    if (errorCode(err) !== 'permission-denied') return fail('network-error');
    // The code exists, so it was refused for one of these two reasons
    return fail(expiresAt.toDate() <= new Date() ? 'expired-code' : 'family-full');
  }

  void logEvent('family_joined', { metadata: { familyId } });
  return familyId;
}

/**
 * Finishes the user's exit from a family they are no longer a member of: takes
 * their items out of it and clears the familyId saved on their user document.
 *
 * The saved familyId goes last. If this is interrupted, it stays behind and
 * findFamilyId() finishes the job on the next launch.
 */
export async function detachFromFamily(userId: string, familyId: string): Promise<void> {
  await unshareItemsFromFamily(userId, familyId);

  const userRef = doc(db, 'users', userId);
  await runTransaction(db, async (transaction) => {
    const snap = await transaction.get(userRef);
    // They may have joined another family in the meantime
    if (snap.data()?.familyId === familyId) {
      transaction.update(userRef, { familyId: deleteField() });
    }
  });
}

/** How long leaving waits for the items to be taken out before moving on. */
const DETACH_TIMEOUT_MS = 10_000;

/**
 * Removes the current user from their family. Once they are out, their items are
 * taken out too (unless keepItemsShared — for when they are about to be deleted).
 * If this throws, nothing changed: the user is still a member and still shares.
 *
 * If the leaving user is admin and others remain, auto-transfers to first member.
 * If no members remain after leaving, the family document is deleted.
 */
export async function leaveFamily(
  familyId: string,
  userId: string,
  { keepItemsShared = false }: { keepItemsShared?: boolean } = {},
): Promise<void> {
  const familyRef = doc(db, FAMILIES_COLLECTION, familyId);

  await runTransaction(db, async (transaction) => {
    const snap = await transaction.get(familyRef).catch((err) => {
      if (errorCode(err) === 'permission-denied') return null; // not a member any more
      throw err;
    });
    const data = snap?.data();
    if (!data) return;

    const isAdmin = data.adminId === userId;
    // A leaving admin cancels the live invite, which only an admin can do
    const invite = isAdmin ? await getCurrentInvite(transaction, familyId, data.inviteCode) : null;
    if (invite) transaction.delete(invite);

    const remainingMembers = Object.keys(data.members ?? {}).filter((uid) => uid !== userId);
    if (remainingMembers.length === 0) {
      transaction.delete(familyRef);
      return;
    }
    transaction.update(familyRef, {
      [`members.${userId}`]: deleteField(),
      // If admin is leaving, auto-transfer to first remaining member
      ...(isAdmin ? { adminId: remainingMembers[0], ...noInvite() } : {}),
      updatedAt: serverTimestamp(),
    });
  });

  void logEvent('family_left', { metadata: { familyId } });

  if (!keepItemsShared) {
    await settleWithin(detachFromFamily(userId, familyId), DETACH_TIMEOUT_MS)
      .catch(() => { /* finished on the next launch */ });
  }
}

/** Family fields for "no live invite code"; the admin can generate a new one. */
function noInvite() {
  return { inviteCode: '', inviteCodeExpiresAt: Timestamp.now() };
}

/**
 * Admin removes a member from the family, and cancels the live invite code so
 * they cannot use it to come back.
 * Caller is responsible for taking that member's items out (unshareItemsFromFamily).
 */
export async function removeMember(familyId: string, targetUid: string): Promise<void> {
  const familyRef = doc(db, FAMILIES_COLLECTION, familyId);
  await runTransaction(db, async (transaction) => {
    const family = await transaction.get(familyRef);
    const invite = await getCurrentInvite(transaction, familyId, family.data()?.inviteCode);
    if (invite) transaction.delete(invite);
    transaction.update(familyRef, {
      [`members.${targetUid}`]: deleteField(),
      ...noInvite(),
      updatedAt: serverTimestamp(),
    });
  });
}

/**
 * Looks up the family a user belongs to, when this device does not know it.
 * Returns null if they are in none. Throws if that could not be determined.
 *
 * Resolution order:
 *   1. users/{uid}.familyId  — primary mirror, written by createFamily /
 *      joinFamily and self-healed by subscribeToFamily.
 *   2. families where adminId == uid  — recovers admins whose family was
 *      created before the mirror existed (they can never get the mirror
 *      written by another path because nobody else can write their user doc).
 *   3. families where members.{uid}.joinedAt is set  — recovers regular
 *      members in the same situation. Uses Firestore's automatic single-field
 *      indexing on map subfields.
 *
 * 2 and 3 also write the result back to users/{uid}.familyId so subsequent
 * sign-ins take the cheap path 1.
 */
export async function findFamilyId(userId: string): Promise<string | null> {
  const userRef = doc(db, 'users', userId);

  const mirroredId = (await getDoc(userRef)).data()?.familyId as string | undefined;
  if (mirroredId) {
    const family = await getDoc(doc(db, FAMILIES_COLLECTION, mirroredId)).catch((err) => {
      if (errorCode(err) === 'permission-denied') return null; // not a member
      throw err;
    });
    if (userId in (family?.data()?.members ?? {})) return mirroredId;

    // Removed while the app was closed, or an earlier exit was interrupted
    await detachFromFamily(userId, mirroredId);
  }

  const families = collection(db, FAMILIES_COLLECTION);
  const lookups = [
    query(families, where('adminId', '==', userId), limit(1)),
    query(families, where(`members.${userId}.joinedAt`, '!=', null), limit(1)),
  ];
  for (const lookup of lookups) {
    const docs = await getDocs(lookup).then((snap) => snap.docs, (err) => {
      if (errorCode(err) === 'permission-denied') return []; // nothing we may see
      throw err;
    });
    if (docs.length > 0) {
      const familyId = docs[0].id;
      await setDoc(userRef, { familyId }, { merge: true }).catch(() => { /* silent */ });
      return familyId;
    }
  }
  return null;
}

/**
 * Renames a family (admin only).
 */
export async function renameFamily(familyId: string, newName: string): Promise<void> {
  const familyRef = doc(db, FAMILIES_COLLECTION, familyId);
  await updateDoc(familyRef, {
    name: newName.trim(),
    updatedAt: serverTimestamp(),
  });
}

/**
 * Transfers admin role to another member (current admin only).
 */
export async function transferAdmin(familyId: string, newAdminId: string): Promise<void> {
  const familyRef = doc(db, FAMILIES_COLLECTION, familyId);
  await updateDoc(familyRef, {
    adminId: newAdminId,
    updatedAt: serverTimestamp(),
  });
}
