import {
  collection,
  addDoc,
  updateDoc,
  deleteDoc,
  getDocs,
  doc,
  serverTimestamp,
  deleteField,
  query,
  where,
  writeBatch,
  onSnapshot,
  type QueryDocumentSnapshot,
  type Unsubscribe,
} from 'firebase/firestore';
import { db } from './firebase';
import { normalizeTimestamp, stripUndefined, buildUpdatePayload, ownerQuery } from './firestoreUtils';
import { logEvent } from './eventLog';
import { type Occasion } from '@/types/occasionTypes';
import { useOccasionListsStore } from '@/stores/occasionListsStore';
import { useOccasionsStore } from '@/stores/occasionsStore';
import { useSyncStore } from '@/stores/syncStore';

const OCCASIONS_COLLECTION = 'occasions';

// ---------------------------------------------------------------------------
// Real-time listener
// ---------------------------------------------------------------------------

function toOccasion(d: QueryDocumentSnapshot): Occasion {
  const data = d.data();
  return {
    ...(data as Omit<Occasion, 'id' | 'eventDate' | 'createdAt' | 'updatedAt'>),
    id: d.id,
    eventDate: normalizeTimestamp(data.eventDate) ?? new Date(),
    createdAt: normalizeTimestamp(data.createdAt) ?? new Date(),
    updatedAt: normalizeTimestamp(data.updatedAt) ?? new Date(),
  } as Occasion;
}

/** Occasions in a shared list come from that list's listener, also those the user added. */
const notInList = (d: QueryDocumentSnapshot) => !d.data().listId;

export function subscribeToOccasions(userId: string, familyId?: string | null): Unsubscribe {
  useSyncStore.getState().setConfirmed('occasions', false);
  return onSnapshot(
    ownerQuery(OCCASIONS_COLLECTION, userId, familyId),
    // Metadata changes are needed to learn when the server has confirmed a cached list.
    { includeMetadataChanges: true },
    (snapshot) => {
      const occasions = snapshot.docs.filter(notInList).map(toOccasion);
      useOccasionsStore.getState().setOccasions(occasions);
      useOccasionsStore.getState().setLoading(false);
      useSyncStore.getState().setFailed('occasions', false);
      if (!snapshot.metadata.fromCache) useSyncStore.getState().setConfirmed('occasions', true);
    },
    () => {
      useSyncStore.getState().setFailed('occasions', true);
      useOccasionsStore.getState().setLoading(false);
    }
  );
}

/** How long a failed list listener waits to see whether the user simply left the list. */
const LEFT_LIST_GRACE_MS = 3000;

/**
 * The occasions of one shared list. On an error the last known occasions stay
 * (their reminders too), and the load error shows, unless the user has just
 * left the list or been taken out of it: its listener then ends with it.
 */
export function subscribeToListOccasions(listId: string): Unsubscribe {
  const source = `list:${listId}`;
  const lists = useOccasionListsStore.getState();
  lists.setAnswered(listId, false);
  return onSnapshot(
    query(collection(db, OCCASIONS_COLLECTION), where('listId', '==', listId)),
    { includeMetadataChanges: true },
    (snapshot) => {
      useOccasionsStore.getState().setOccasions(snapshot.docs.map(toOccasion), source);
      if (!snapshot.metadata.fromCache) useOccasionListsStore.getState().setAnswered(listId, true);
    },
    () => {
      useOccasionListsStore.getState().setAnswered(listId, true);
      setTimeout(() => {
        const stillIn = useOccasionListsStore.getState().lists.some((list) => list.id === listId);
        if (stillIn) useSyncStore.getState().setFailed('occasions', true);
      }, LEFT_LIST_GRACE_MS);
    },
  );
}

// ---------------------------------------------------------------------------
// CRUD
// ---------------------------------------------------------------------------

export async function createOccasion(
  data: Omit<Occasion, 'id' | 'createdAt' | 'updatedAt'>
): Promise<string> {
  try {
    const ref = await addDoc(collection(db, OCCASIONS_COLLECTION),
      stripUndefined({ ...data, createdAt: serverTimestamp(), updatedAt: serverTimestamp() })
    );
    void logEvent('item_created', { itemCategory: 'occasion', itemId: ref.id });
    return ref.id;
  } catch (err) {
    void logEvent('firestore_write_failed', {
      itemCategory: 'occasion',
      metadata: { operation: 'create', errorCode: (err as { code?: string })?.code ?? 'unknown' },
    });
    throw err;
  }
}

export async function updateOccasion(
  id: string,
  changes: Partial<Occasion>,
  options: { silent?: boolean } = {}
): Promise<void> {
  await updateDoc(doc(db, OCCASIONS_COLLECTION, id),
    buildUpdatePayload(changes as Record<string, unknown>)
  );
  if (!options.silent) {
    void logEvent('item_updated', { itemCategory: 'occasion', itemId: id });
  }
}

export async function deleteOccasion(id: string): Promise<void> {
  await deleteDoc(doc(db, OCCASIONS_COLLECTION, id));
  void logEvent('item_deleted', { itemCategory: 'occasion', itemId: id });
}

/** The user's own occasions. Those in shared lists belong to the list and stay. */
export async function deleteAllUserOccasions(userId: string): Promise<void> {
  const q = query(collection(db, OCCASIONS_COLLECTION), where('userId', '==', userId));
  const snapshot = await getDocs(q);
  await Promise.all(snapshot.docs.filter(notInList).map((d) => deleteDoc(d.ref)));
}

/**
 * Batch-assigns familyId (and createdBy info) to all occasions belonging to a user.
 * Idempotent: skips docs already correctly tagged so updatedAt isn't churned.
 */
export async function migrateOccasionsToFamily(
  userId: string,
  familyId: string,
  createdByName: string
): Promise<void> {
  const q = query(collection(db, OCCASIONS_COLLECTION), where('userId', '==', userId));
  const snapshot = await getDocs(q);
  const toUpdate = snapshot.docs.filter(notInList).filter((d) => {
    const data = d.data();
    return data.familyId !== familyId
      || data.createdBy !== userId
      || data.createdByName !== createdByName;
  });
  if (toUpdate.length === 0) return;

  const batch = writeBatch(db);
  toUpdate.forEach((d) => {
    batch.update(d.ref, {
      familyId,
      createdBy: userId,
      createdByName,
      updatedAt: serverTimestamp(),
    });
  });
  await batch.commit();
}

/**
 * Batch-removes familyId and createdBy from all occasions belonging to a user.
 * Called when a user leaves a family — their occasions revert to personal ownership.
 */
export async function migrateOccasionsFromFamily(
  userId: string,
  familyId?: string
): Promise<void> {
  const constraints = familyId
    ? [where('userId', '==', userId), where('familyId', '==', familyId)]
    : [where('userId', '==', userId)];
  const q = query(collection(db, OCCASIONS_COLLECTION), ...constraints);
  // The ones in shared lists keep their creator
  const docs = (await getDocs(q)).docs.filter(notInList);
  if (docs.length === 0) return;

  const batch = writeBatch(db);
  docs.forEach((d) => {
    batch.update(d.ref, {
      familyId: deleteField(),
      createdBy: deleteField(),
      createdByName: deleteField(),
      updatedAt: serverTimestamp(),
    });
  });
  await batch.commit();
}

