import { forgetVaultLock } from './vaultLock';
import { lockVault } from '@/stores/vaultStore';
import { deleteAllUserCredits } from './firestoreCredits';
import { deleteAllUserWarranties } from './firestoreWarranties';
import { deleteAllUserSubscriptions } from './firestoreSubscriptions';
import { deleteAllUserOccasions } from './firestoreOccasions';
import { deleteAllUserDocuments } from './firestoreDocuments';
import { useCreditsStore } from '@/stores/creditsStore';
import { useWarrantiesStore } from '@/stores/warrantiesStore';
import { useSubscriptionsStore } from '@/stores/subscriptionsStore';
import { OWN_SOURCE, useOccasionsStore } from '@/stores/occasionsStore';
import { useOccasionListsStore } from '@/stores/occasionListsStore';
import { useDocumentsStore } from '@/stores/documentsStore';
import { useUIStore } from '@/stores/uiStore';
import { useFamilyStore } from '@/stores/familyStore';
import { resetListViews } from '@/stores/listViewStore';
import { useSettingsStore } from '@/stores/settingsStore';

/**
 * Permanently deletes all Firestore data belonging to a user.
 * Used by both "delete all data" and "delete account" flows.
 */
export async function deleteAllUserData(userId: string): Promise<void> {
  await Promise.all([
    deleteAllUserCredits(userId),
    deleteAllUserWarranties(userId),
    deleteAllUserSubscriptions(userId),
    deleteAllUserOccasions(userId),
    deleteAllUserDocuments(userId),
  ]);
}

/**
 * Removes one user's items from the local stores, after their data was deleted.
 * They are still signed in and still in their family, so items shared by
 * relatives stay.
 */
export function removeUserItemsFromStores(userId: string): void {
  const isOthers = (item: { userId: string }) => item.userId !== userId;

  const { credits, setCredits } = useCreditsStore.getState();
  setCredits(credits.filter(isOthers));
  const { warranties, setWarranties } = useWarrantiesStore.getState();
  setWarranties(warranties.filter(isOthers));
  const { subscriptions, setSubscriptions } = useSubscriptionsStore.getState();
  setSubscriptions(subscriptions.filter(isOthers));
  // Occasions in shared lists belong to the list and stay
  const { sources, setOccasions } = useOccasionsStore.getState();
  setOccasions((sources[OWN_SOURCE] ?? []).filter(isOthers));
  const { documents, setDocuments } = useDocumentsStore.getState();
  setDocuments(documents.filter(isOthers));
}

/**
 * Clears everything that belongs to the signed-in user from the local stores,
 * family included. Called by useAuthState whenever the user is signed out, for
 * any reason — screens don't need to call it.
 */
export function clearAllLocalStores(): void {
  const credits = useCreditsStore.getState();
  credits.setCredits([]);
  credits.setSearchQuery('');
  resetListViews();
  credits.setError(null);
  credits.setLoading(false);

  useWarrantiesStore.getState().setWarranties([]);
  useSubscriptionsStore.getState().setSubscriptions([]);
  useOccasionsStore.getState().clear();
  useOccasionListsStore.getState().clear();
  useDocumentsStore.getState().setDocuments([]);

  useUIStore.getState().setActiveTab('credits');
  useUIStore.getState().setOfflineMode(false);

  useFamilyStore.getState().setFamily(null);
  useSettingsStore.getState().setFamilyId(null);

  // The lock belonged to the person who left; it also lets anyone locked out start over
  useSettingsStore.getState().setVaultLock(false);
  forgetVaultLock();
  lockVault();
}
