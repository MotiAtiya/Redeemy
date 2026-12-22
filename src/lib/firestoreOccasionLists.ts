import {
  arrayRemove,
  arrayUnion,
  collection,
  deleteDoc,
  deleteField,
  doc,
  getDoc,
  getDocFromServer,
  getDocs,
  onSnapshot,
  query,
  runTransaction,
  serverTimestamp,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
  type DocumentData,
  type Unsubscribe,
} from 'firebase/firestore';
import { db } from './firebase';
import { familyDisplayName } from './firestoreFamilies';
import { generateInviteCodeValue, normalizeInviteCode } from './inviteCode';
import {
  countByType,
  inviteStillGood,
  LIST_MEMBER_NAME_MAX,
  newInviteExpiry,
  nextAdmin,
  sortedMembers,
} from './occasionLists';
import { normalizeTimestamp } from './firestoreUtils';
import { useOccasionListsStore } from '@/stores/occasionListsStore';
import { useSyncStore } from '@/stores/syncStore';
import type { ListInvite, ListMemberData, ListReminderLevel, OccasionList } from '@/types/occasionListTypes';
import type { Occasion } from '@/types/occasionTypes';
import type { User } from '@/types/userTypes';

const LISTS = 'occasionLists';
const INVITES = 'invites';
const OCCASIONS = 'occasions';
/** Firestore allows 500 writes in a batch. */
const BATCH_SIZE = 400;

const errorCode = (err: unknown): string => (err as { code?: string })?.code ?? '';

function toList(id: string, data: DocumentData): OccasionList {
  const members = (data.members ?? {}) as Record<string, ListMemberData>;
  return {
    id,
    name: data.name ?? '',
    color: data.color ?? 'blue',
    adminId: data.adminId,
    members,
    memberIds: data.memberIds ?? Object.keys(members),
    removedIds: data.removedIds ?? [],
    inviteCode: data.inviteCode || undefined,
    inviteCodeExpiresAt: normalizeTimestamp(data.inviteCodeExpiresAt) ?? undefined,
    memberList: sortedMembers(members, data.adminId),
    createdAt: normalizeTimestamp(data.createdAt) ?? new Date(),
    updatedAt: normalizeTimestamp(data.updatedAt) ?? new Date(),
  };
}

function memberEntry(user: Pick<User, 'displayName' | 'email' | 'photoURL'>) {
  return {
    displayName: familyDisplayName(user as User).slice(0, LIST_MEMBER_NAME_MAX),
    ...(user.photoURL ? { photoURL: user.photoURL } : {}),
    joinedAt: serverTimestamp(),
  };
}

// ---------------------------------------------------------------------------
// Listening
// ---------------------------------------------------------------------------

/** The lists the user is in, into occasionListsStore. */
export function subscribeToOccasionLists(userId: string): Unsubscribe {
  return onSnapshot(
    query(collection(db, LISTS), where('memberIds', 'array-contains', userId)),
    { includeMetadataChanges: true },
    (snapshot) => {
      const lists = snapshot.docs
        .map((d) => toList(d.id, d.data()))
        .sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime());
      useOccasionListsStore.getState().setLists(lists, !snapshot.metadata.fromCache);
    },
    () => {
      // Keeps what it had; the load error offers to try again
      useOccasionListsStore.getState().setFailed(true);
      useSyncStore.getState().setFailed('occasions', true);
    },
  );
}

// ---------------------------------------------------------------------------
// Creating
// ---------------------------------------------------------------------------

interface NewList {
  name: string;
  color: string;
  user: User;
  /** People of the user's household to add straight away. */
  household: { userId: string; displayName: string; photoURL?: string }[];
}

/** Creates a list with the user as its admin. Returns its id. */
export async function createOccasionList({ name, color, user, household }: NewList): Promise<string> {
  const ref = doc(collection(db, LISTS));
  const members: Record<string, object> = { [user.uid]: memberEntry(user) };
  for (const person of household) {
    members[person.userId] = {
      displayName: person.displayName.slice(0, LIST_MEMBER_NAME_MAX) || 'Member',
      ...(person.photoURL ? { photoURL: person.photoURL } : {}),
      joinedAt: serverTimestamp(),
    };
  }
  // A transaction (and not a plain write) because it fails right away when offline
  await runTransaction(db, async (transaction) => {
    transaction.set(ref, {
      name: name.trim(),
      color,
      adminId: user.uid,
      members,
      memberIds: Object.keys(members),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  });
  return ref.id;
}

/**
 * Moves some of the user's own occasions into a list. They leave the family,
 * if they were in one, and everyone in the list gets them.
 */
export async function moveOccasionsToList(ids: string[], listId: string, user: User): Promise<void> {
  for (let i = 0; i < ids.length; i += BATCH_SIZE) {
    const batch = writeBatch(db);
    for (const id of ids.slice(i, i + BATCH_SIZE)) {
      batch.update(doc(db, OCCASIONS, id), {
        listId,
        familyId: deleteField(),
        createdBy: user.uid,
        createdByName: familyDisplayName(user),
        updatedAt: serverTimestamp(),
      });
    }
    await batch.commit();
  }
}

// ---------------------------------------------------------------------------
// Inviting and joining
// ---------------------------------------------------------------------------

/**
 * The list's invite link code: the live one, or a new one when it is missing
 * or about to run out. The invite also says who invites, to which list and to
 * how many occasions, for the page that opens before signing in.
 *
 * A replaced invite is not deleted: links already sent keep working until the
 * date they show.
 */
export async function ensureListInvite(list: OccasionList, user: User, occasions: Occasion[]): Promise<string> {
  const now = new Date();
  if (list.inviteCode && inviteStillGood(list.inviteCodeExpiresAt, now)) return list.inviteCode;

  const code = generateInviteCodeValue();
  const expiresAt = Timestamp.fromDate(newInviteExpiry(now));
  const listRef = doc(db, LISTS, list.id);
  await runTransaction(db, async (transaction) => {
    transaction.set(doc(db, INVITES, code), {
      listId: list.id,
      expiresAt,
      listName: list.name,
      inviterName: familyDisplayName(user).slice(0, 80),
      counts: countByType(occasions.filter((o) => o.listId === list.id)),
    });
    transaction.update(listRef, { inviteCode: code, inviteCodeExpiresAt: expiresAt, updatedAt: serverTimestamp() });
  });
  return code;
}

/** What an invite link says, or null when there is no such list invite. */
export async function getListInvite(code: string): Promise<ListInvite | null> {
  const snap = await getDoc(doc(db, INVITES, normalizeInviteCode(code))).catch((err) => {
    if (errorCode(err) === 'permission-denied') return null; // no such invite
    throw err;
  });
  const data = snap?.data();
  if (!data?.listId) return null;
  return {
    listId: data.listId,
    expiresAt: normalizeTimestamp(data.expiresAt) ?? new Date(0),
    listName: data.listName ?? '',
    inviterName: data.inviterName ?? '',
    counts: data.counts ?? {},
  };
}

export type JoinListError = 'invalid-code' | 'expired-code' | 'list-full' | 'network-error';

/** Joins the list an invite is for. Returns the list's id. Throws a JoinListError. */
export async function joinOccasionList(inviteCode: string, user: User): Promise<string> {
  const fail = (reason: JoinListError): never => { throw reason; };
  const code = normalizeInviteCode(inviteCode);

  const invite = await getDocFromServer(doc(db, INVITES, code)).catch(() => fail('network-error'));
  const data = invite.data();
  if (!data?.listId) return fail('invalid-code');
  const listId = data.listId as string;
  const expired = (data.expiresAt as Timestamp).toDate() <= new Date();
  if (expired) return fail('expired-code');

  try {
    await runTransaction(db, async (transaction) => {
      transaction.update(doc(db, LISTS, listId), {
        [`members.${user.uid}`]: { ...memberEntry(user), inviteCode: code },
        memberIds: arrayUnion(user.uid),
        updatedAt: serverTimestamp(),
      });
    });
  } catch (err) {
    if (errorCode(err) === 'not-found') return fail('invalid-code'); // the list is gone
    if (errorCode(err) !== 'permission-denied') return fail('network-error');
    // Already in it (the rules let only outsiders join): that is fine
    const list = await getDocFromServer(doc(db, LISTS, listId)).catch(() => null);
    if (list && !list.exists()) return fail('invalid-code'); // the list is gone
    if ((list?.data()?.memberIds as string[] | undefined)?.includes(user.uid)) return listId;
    return fail('list-full'); // full, or taken out of it
  }
  return listId;
}

// ---------------------------------------------------------------------------
// Members
// ---------------------------------------------------------------------------

/**
 * Takes the user out of a list. The occasions stay in it for the others. The
 * last one out deletes the list and its occasions. A leaving admin hands over
 * to whoever has been in the list longest.
 */
export async function leaveOccasionList(list: OccasionList, userId: string): Promise<void> {
  const listRef = doc(db, LISTS, list.id);
  const heir = nextAdmin(list.members, userId);

  if (!heir) {
    // Occasions first: deleting them needs the list (the rules look up its admin)
    const occasions = await getDocs(query(collection(db, OCCASIONS), where('listId', '==', list.id)));
    for (let i = 0; i < occasions.docs.length; i += BATCH_SIZE) {
      const batch = writeBatch(db);
      occasions.docs.slice(i, i + BATCH_SIZE).forEach((d) => batch.delete(d.ref));
      await batch.commit();
    }
    if (list.inviteCode) await deleteDoc(doc(db, INVITES, list.inviteCode)).catch(() => {});
    await deleteDoc(listRef);
    return;
  }

  await updateDoc(listRef, {
    [`members.${userId}`]: deleteField(),
    memberIds: arrayRemove(userId),
    ...(list.adminId === userId ? { adminId: heir } : {}),
    updatedAt: serverTimestamp(),
  });
}

/**
 * The admin takes somebody out of the list. They cannot join again, not even
 * with a link they still have (the rules check removedIds).
 */
export async function removeListMember(listId: string, userId: string): Promise<void> {
  await updateDoc(doc(db, LISTS, listId), {
    [`members.${userId}`]: deleteField(),
    memberIds: arrayRemove(userId),
    removedIds: arrayUnion(userId),
    updatedAt: serverTimestamp(),
  });
}

/** Which reminders the user gets for this list. Only their own entry changes. */
export async function setListReminderLevel(listId: string, userId: string, level: ListReminderLevel): Promise<void> {
  await updateDoc(doc(db, LISTS, listId), {
    [`members.${userId}.reminders`]: level,
    updatedAt: serverTimestamp(),
  });
}

/** The admin renames or recolours the list. */
export async function updateOccasionList(listId: string, changes: { name?: string; color?: string }): Promise<void> {
  await updateDoc(doc(db, LISTS, listId), {
    ...(changes.name !== undefined ? { name: changes.name.trim() } : {}),
    ...(changes.color !== undefined ? { color: changes.color } : {}),
    updatedAt: serverTimestamp(),
  });
}

/** Leaves every list (deleting the account). */
export async function leaveAllOccasionLists(userId: string): Promise<void> {
  const snapshot = await getDocs(query(collection(db, LISTS), where('memberIds', 'array-contains', userId)));
  for (const d of snapshot.docs) await leaveOccasionList(toList(d.id, d.data()), userId);
}
