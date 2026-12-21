import {
  collection,
  setDoc,
  updateDoc,
  deleteDoc,
  doc,
  getDocs,
  serverTimestamp,
  deleteField,
  query,
  where,
  writeBatch,
  onSnapshot,
  type Unsubscribe,
  type DocumentSnapshot,
} from 'firebase/firestore';
import { db } from './firebase';
import { deleteEntityImages } from './imageUpload';
import { normalizeTimestamp, normalizeImages, stripUndefined, buildUpdatePayload, ownerQuery } from './firestoreUtils';
import { logEvent } from './eventLog';
import { autoExpireOverdue } from './autoExpire';
import { WarrantyStatus, type Warranty } from '@/types/warrantyTypes';
import { useWarrantiesStore } from '@/stores/warrantiesStore';
import { useSyncStore } from '@/stores/syncStore';

const WARRANTIES_COLLECTION = 'warranties';

// ---------------------------------------------------------------------------
// Timestamp → Date conversion
// ---------------------------------------------------------------------------

function docToWarranty(d: DocumentSnapshot): Warranty {
  const data = d.data()!;
  return {
    ...(data as Omit<Warranty, 'id' | 'expirationDate' | 'closedAt' | 'createdAt' | 'updatedAt'>),
    id: d.id,
    images: normalizeImages(data.images, data.imageUrl, data.thumbnailUrl),
    expirationDate: normalizeTimestamp(data.expirationDate),
    closedAt: normalizeTimestamp(data.closedAt),
    createdAt: normalizeTimestamp(data.createdAt) ?? new Date(),
    updatedAt: normalizeTimestamp(data.updatedAt) ?? new Date(),
  } as Warranty;
}

// ---------------------------------------------------------------------------
// Real-time listener
// ---------------------------------------------------------------------------

/**
 * Subscribes to warranties for the current user (or family if in one).
 * When familyId is provided, queries by familyId to get all family warranties.
 * When familyId is null/undefined, queries by userId for personal warranties only.
 * Writes updates directly into warrantiesStore.
 * Returns an unsubscribe function — call on screen unmount.
 */
export function subscribeToWarranties(userId: string, familyId?: string | null): Unsubscribe {
  useSyncStore.getState().setConfirmed('warranties', false);
  return onSnapshot(
    ownerQuery(WARRANTIES_COLLECTION, userId, familyId),
    // Metadata changes are needed to learn when the server has confirmed a cached list.
    { includeMetadataChanges: true },
    (snapshot) => {
      const warranties: Warranty[] = snapshot.docs.map(docToWarranty);
      useWarrantiesStore.getState().setWarranties(warranties);
      useWarrantiesStore.getState().setLoading(false);
      useSyncStore.getState().setFailed('warranties', false);
      if (!snapshot.metadata.fromCache) useSyncStore.getState().setConfirmed('warranties', true);

      // A cached date may be stale: another device could have extended it.
      if (!snapshot.metadata.fromCache) autoExpireOverdue({
        items: warranties,
        activeStatus: WarrantyStatus.ACTIVE,
        expiredStatus: WarrantyStatus.EXPIRED,
        itemCategory: 'warranty',
        eventType: 'warranty_expired',
        applyExpire: (id, patch) =>
          updateWarranty(id, patch as Partial<Warranty>, { silent: true }),
      });
    },
    () => {
      useSyncStore.getState().setFailed('warranties', true);
      useWarrantiesStore.getState().setLoading(false);
    }
  );
}

// ---------------------------------------------------------------------------
// Write operations
// ---------------------------------------------------------------------------

/**
 * Creates a new warranty document in Firestore.
 * Returns the auto-generated document ID.
 */
export async function createWarranty(
  warrantyData: Omit<Warranty, 'id' | 'createdAt' | 'updatedAt'>
): Promise<string> {
  try {
    const colRef = collection(db, WARRANTIES_COLLECTION);
    const data = stripUndefined({ ...warrantyData, createdAt: serverTimestamp(), updatedAt: serverTimestamp() });
    const docRef = doc(colRef);
    await setDoc(docRef, { ...data, id: docRef.id });
    void logEvent('item_created', { itemCategory: 'warranty', itemId: docRef.id });
    return docRef.id;
  } catch (err) {
    void logEvent('firestore_write_failed', {
      itemCategory: 'warranty',
      metadata: { operation: 'create', errorCode: (err as { code?: string })?.code ?? 'unknown' },
    });
    throw err;
  }
}

/**
 * Patches an existing warranty document.
 * Always sets `updatedAt` to server timestamp.
 */
export async function updateWarranty(
  warrantyId: string,
  changes: Partial<Omit<Warranty, 'id' | 'createdAt'>>,
  options: { silent?: boolean } = {}
): Promise<void> {
  const docRef = doc(db, WARRANTIES_COLLECTION, warrantyId);
  await updateDoc(docRef, buildUpdatePayload(changes as Record<string, unknown>));
  if (!options.silent) {
    void logEvent('item_updated', { itemCategory: 'warranty', itemId: warrantyId });
  }
}

/**
 * Permanently deletes a warranty document and its images.
 */
export async function deleteWarranty(warrantyId: string): Promise<void> {
  // Images first: the storage rules look the item up to decide who may delete.
  await deleteEntityImages('warranties', warrantyId);
  await deleteDoc(doc(db, WARRANTIES_COLLECTION, warrantyId));
  void logEvent('item_deleted', { itemCategory: 'warranty', itemId: warrantyId });
}

/**
 * Deletes all warranties belonging to a given user.
 */
export async function deleteAllUserWarranties(userId: string): Promise<void> {
  const q = query(collection(db, WARRANTIES_COLLECTION), where('userId', '==', userId));
  const snapshot = await getDocs(q);
  await Promise.all(
    snapshot.docs.map(async (d) => {
      await deleteEntityImages('warranties', d.id);
      await deleteDoc(d.ref);
    })
  );
}

/**
 * Batch-assigns familyId (and createdBy info) to all warranties belonging to a user.
 * Idempotent: skips docs already correctly tagged so updatedAt isn't churned.
 */
export async function migrateWarrantiesToFamily(
  userId: string,
  familyId: string,
  createdByName: string
): Promise<void> {
  const q = query(collection(db, WARRANTIES_COLLECTION), where('userId', '==', userId));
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
 * Batch-removes familyId and createdBy from all warranties belonging to a user.
 * Called when a user leaves a family — their warranties revert to personal ownership.
 */
export async function migrateWarrantiesFromFamily(
  userId: string,
  familyId?: string
): Promise<void> {
  const constraints = familyId
    ? [where('userId', '==', userId), where('familyId', '==', familyId)]
    : [where('userId', '==', userId)];
  const q = query(collection(db, WARRANTIES_COLLECTION), ...constraints);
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

// Re-export WarrantyStatus so callers don't need a separate import
export { WarrantyStatus };
