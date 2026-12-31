import { deleteEntityImages } from './imageUpload';
import {
  collection,
  setDoc,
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
  type Unsubscribe,
} from 'firebase/firestore';
import { db } from './firebase';
import { normalizeTimestamp, normalizeImages, stripUndefined, buildUpdatePayload, ownerQuery } from './firestoreUtils';
import { logEvent } from './eventLog';
import { autoExpireOverdue } from './autoExpire';
import { CreditStatus, type Credit } from '@/types/creditTypes';
import { useCreditsStore } from '@/stores/creditsStore';
import { useSyncStore } from '@/stores/syncStore';

const CREDITS_COLLECTION = 'credits';

// ---------------------------------------------------------------------------
// Real-time listener
// ---------------------------------------------------------------------------

/**
 * Subscribes to credits for the current user (or family if in one).
 * When familyId is provided, queries by familyId to get all family credits.
 * When familyId is null/undefined, queries by userId for personal credits only.
 * Writes updates directly into creditsStore.
 * Returns an unsubscribe function — call on screen unmount.
 */
export function subscribeToCredits(userId: string, familyId?: string | null): Unsubscribe {
  useSyncStore.getState().setConfirmed('credits', false);
  return onSnapshot(
    ownerQuery(CREDITS_COLLECTION, userId, familyId),
    // Metadata changes are needed to learn when the server has confirmed a cached list.
    { includeMetadataChanges: true },
    (snapshot) => {
      const credits: Credit[] = snapshot.docs.map((d) => {
        const data = d.data();
        return {
          ...(data as Omit<Credit, 'id' | 'expirationDate' | 'createdAt' | 'updatedAt'>),
          id: d.id,
          images: normalizeImages(data.images, data.imageUrl, data.thumbnailUrl),
          expirationDate: normalizeTimestamp(data.expirationDate),
          // An older app version gives the date without clearing the mark it doesn't know
          dateMissing: (data.dateMissing && !data.expirationDate) || undefined,
          createdAt: normalizeTimestamp(data.createdAt) ?? new Date(),
          updatedAt: normalizeTimestamp(data.updatedAt) ?? new Date(),
          redeemedAt: normalizeTimestamp(data.redeemedAt),
          expiredAt: normalizeTimestamp(data.expiredAt),
        } as Credit;
      });

      useCreditsStore.getState().setCredits(credits);
      useCreditsStore.getState().setLoading(false);
      useSyncStore.getState().setFailed('credits', false);
      if (!snapshot.metadata.fromCache) useSyncStore.getState().setConfirmed('credits', true);

      // A cached date may be stale: another device could have extended it.
      if (!snapshot.metadata.fromCache) autoExpireOverdue({
        items: credits,
        activeStatus: CreditStatus.ACTIVE,
        expiredStatus: CreditStatus.EXPIRED,
        itemCategory: 'credit',
        eventType: 'credit_expired',
        applyExpire: (id, patch) =>
          updateCredit(id, patch as Partial<Credit>, { silent: true }),
      });
    },
    () => {
      useSyncStore.getState().setFailed('credits', true);
      useCreditsStore.getState().setLoading(false);
    }
  );
}

// ---------------------------------------------------------------------------
// Write operations
// ---------------------------------------------------------------------------

/**
 * Creates a new credit document in Firestore.
 * Returns the auto-generated document ID.
 *
 * Does NOT upload images — that is handled separately by imageUpload.ts
 * so the document ID is available first.
 */
export async function createCredit(
  creditData: Omit<Credit, 'id' | 'createdAt' | 'updatedAt'>
): Promise<string> {
  try {
    const colRef = collection(db, CREDITS_COLLECTION);
    const data = stripUndefined({ ...creditData, createdAt: serverTimestamp(), updatedAt: serverTimestamp() });
    const docRef = doc(colRef);
    await setDoc(docRef, { ...data, id: docRef.id });

    void logEvent('item_created', { itemCategory: 'credit', itemId: docRef.id });
    return docRef.id;
  } catch (err) {
    void logEvent('firestore_write_failed', {
      itemCategory: 'credit',
      metadata: { operation: 'create', errorCode: (err as { code?: string })?.code ?? 'unknown' },
    });
    throw err;
  }
}

/**
 * Patches an existing credit document.
 * Always sets `updatedAt` to server timestamp.
 */
export async function updateCredit(
  creditId: string,
  changes: Partial<Omit<Credit, 'id' | 'createdAt'>>,
  options: { silent?: boolean } = {}
): Promise<void> {
  const docRef = doc(db, CREDITS_COLLECTION, creditId);
  await updateDoc(docRef, buildUpdatePayload(changes as Record<string, unknown>));
  if (!options.silent) {
    void logEvent('item_updated', { itemCategory: 'credit', itemId: creditId });
  }
}

/**
 * Permanently deletes a credit document.
 */
export async function deleteCredit(creditId: string): Promise<void> {
  // Images first: the storage rules look the item up to decide who may delete.
  await deleteEntityImages('credits', creditId);
  await deleteDoc(doc(db, CREDITS_COLLECTION, creditId));
  void logEvent('item_deleted', { itemCategory: 'credit', itemId: creditId });
}

/**
 * Deletes all credits (and their images) for a given user.
 */
export async function deleteAllUserCredits(userId: string): Promise<void> {
  const q = query(collection(db, CREDITS_COLLECTION), where('userId', '==', userId));
  const snapshot = await getDocs(q);
  await Promise.all(
    snapshot.docs.map(async (d) => {
      await deleteEntityImages('credits', d.id);
      await deleteDoc(d.ref);
    })
  );
}

/**
 * Batch-assigns familyId (and createdBy info) to all credits belonging to a user.
 * Idempotent: skips docs already correctly tagged so updatedAt isn't churned.
 */
export async function migrateCreditsToFamily(
  userId: string,
  familyId: string,
  createdByName: string
): Promise<void> {
  const q = query(collection(db, CREDITS_COLLECTION), where('userId', '==', userId));
  const snapshot = await getDocs(q);
  const toUpdate = snapshot.docs.filter((d) => {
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
 * Batch-removes familyId and createdBy from all credits belonging to a user.
 * Called when a user leaves a family — their credits revert to personal ownership.
 */
export async function migrateCreditsFromFamily(userId: string, familyId?: string): Promise<void> {
  // When called by an admin removing another member, scope to credits that have
  // this familyId so the admin's read permission (isFamilyMember) works correctly.
  // When called by the user themselves leaving, no scoping needed — they own their credits.
  const constraints = familyId
    ? [where('userId', '==', userId), where('familyId', '==', familyId)]
    : [where('userId', '==', userId)];
  const q = query(collection(db, CREDITS_COLLECTION), ...constraints);
  const snapshot = await getDocs(q);
  if (snapshot.empty) return;

  const batch = writeBatch(db);
  snapshot.docs.forEach((d) => {
    batch.update(d.ref, {
      familyId: deleteField(),
      createdBy: deleteField(),
      createdByName: deleteField(),
      updatedAt: serverTimestamp(),
    });
  });
  await batch.commit();
}
