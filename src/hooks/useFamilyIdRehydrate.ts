import { useEffect } from 'react';
import { findFamilyId } from '@/lib/firestoreFamilies';
import { useAuthStore } from '@/stores/authStore';
import { useSettingsStore } from '@/stores/settingsStore';
import { AuthStatus } from '@/types/userTypes';

/**
 * On sign-in, restores familyId when local AsyncStorage is empty
 * (e.g. after a prior sign-out cleared it). See findFamilyId for how.
 *
 * Call once from root layout.
 */
export function useFamilyIdRehydrate(): void {
  const authStatus = useAuthStore((s) => s.authStatus);
  const currentUid = useAuthStore((s) => s.currentUser?.uid);

  useEffect(() => {
    if (authStatus !== AuthStatus.AUTHENTICATED || !currentUid) return;
    if (useSettingsStore.getState().familyId) return; // already hydrated

    let cancelled = false;
    findFamilyId(currentUid)
      .then((familyId) => {
        if (cancelled || !familyId || useSettingsStore.getState().familyId) return;
        useSettingsStore.getState().setFamilyId(familyId);
      })
      .catch(() => {
        // Network / permission / index hiccup — silent. The user can still
        // recover manually by re-entering an invite code, and we'll retry
        // next sign-in.
      });

    return () => { cancelled = true; };
  }, [authStatus, currentUid]);
}
