import { useEffect } from 'react';
import { detachFromFamily, subscribeToFamily } from '@/lib/firestoreFamilies';
import { useAuthStore } from '@/stores/authStore';
import { useSettingsStore } from '@/stores/settingsStore';

/**
 * Sets up an onSnapshot listener when a signed-in user has a familyId.
 * Tears down listener on cleanup or when familyId changes to null.
 * When the user is no longer a member (left, kicked by admin or family
 * dissolved — also while the app was closed), clears familyId and takes their
 * items out of the family.
 * Call from root layout — never in leaf screens.
 */
export function useFamilyListener(familyId: string | null | undefined): void {
  const currentUid = useAuthStore((s) => s.currentUser?.uid);

  useEffect(() => {
    if (!familyId || !currentUid) return;

    return subscribeToFamily(familyId, currentUid, () => {
      const settings = useSettingsStore.getState();
      if (settings.familyId === familyId) settings.setFamilyId(null);
      detachFromFamily(currentUid, familyId).catch(() => {
        /* silent — findFamilyId() finishes it on the next launch */
      });
    });
  }, [familyId, currentUid]);
}
