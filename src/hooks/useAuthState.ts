import { useEffect } from 'react';
import { onAuthStateChanged } from 'firebase/auth';
import { doc, getDoc } from 'firebase/firestore';
import { auth, db } from '@/lib/firebase';
import { clearOfflineCache, markOfflineCacheInUse } from '@/lib/offlineCache';
import { clearAllLocalStores } from '@/lib/userDataCleanup';
import { ensureUserDocument } from '@/lib/userProfile';
import { useAuthStore } from '@/stores/authStore';
import { useSettingsStore } from '@/stores/settingsStore';
import { AuthStatus } from '@/types/userTypes';

/**
 * Clears everything the signed-out user left on this device, however they got
 * signed out: the button, account deletion, or a session revoked elsewhere.
 */
function clearSignedOutUser(): void {
  const { persist } = useSettingsStore;
  if (persist.hasHydrated()) {
    clearAllLocalStores();
    return;
  }
  // Saved settings are still loading and would bring the old familyId back
  const unsubscribe = persist.onFinishHydration(() => {
    unsubscribe();
    if (useAuthStore.getState().authStatus === AuthStatus.UNAUTHENTICATED) clearAllLocalStores();
  });
}

/**
 * Listens to Firebase onAuthStateChanged and keeps authStore in sync.
 * Call once at the root layout — never in leaf screens.
 *
 * Onboarding is resolved server-side from /users/{uid}.hasOnboarded so the
 * flag is per-user, not per-device — sign-in on a new device for a returning
 * user skips onboarding, and a brand-new OAuth account on a device that has
 * leftover hasOnboarded=true from a previous user still gets onboarding shown.
 *
 * The Firestore read happens BEFORE setAuthStatus(AUTHENTICATED) so AuthGate
 * always reads the correct hasOnboarded value when it decides where to redirect.
 */
export function useAuthState() {
  const authStatus = useAuthStore((s) => s.authStatus);
  const setCurrentUser = useAuthStore((s) => s.setCurrentUser);
  const setAuthStatus = useAuthStore((s) => s.setAuthStatus);
  const setHasOnboarded = useSettingsStore((s) => s.setHasOnboarded);

  useEffect(() => {
    // The user Firebase reported last. Reading their document takes a moment; if
    // somebody else signed in meanwhile, the late answer must be ignored.
    let latestUid: string | null = null;
    let active = true;

    const unsubscribe = onAuthStateChanged(auth, async (firebaseUser) => {
      const previousUid = latestUid;
      latestUid = firebaseUser?.uid ?? null;

      const switchedUser = previousUid !== null && previousUid !== latestUid;
      if (!firebaseUser || switchedUser) {
        setCurrentUser(null);
        setAuthStatus(AuthStatus.UNAUTHENTICATED);
        clearSignedOutUser();
      }
      if (!firebaseUser) {
        void clearOfflineCache({ hadSession: previousUid !== null });
        return;
      }
      markOfflineCacheInUse();

      // Resolve onboarding + displayName from /users/{uid} BEFORE flipping
      // authStatus, so AuthGate runs once with consistent values.
      type UserDoc = { hasOnboarded?: boolean; displayName?: string; photoURL?: string };
      let docData: UserDoc | null = null;
      try {
        const snap = await getDoc(doc(db, 'users', firebaseUser.uid));
        if (snap.exists()) docData = snap.data() as UserDoc;
      } catch {
        // Network/permission error — fall through with null docData; user
        // will be treated as not onboarded (safer than skipping onboarding).
      }
      if (!active || latestUid !== firebaseUser.uid) return;

      setHasOnboarded(!!docData?.hasOnboarded);

      const existing = useAuthStore.getState().currentUser;
      const sameUser = existing?.uid === firebaseUser.uid;
      setCurrentUser({
        uid: firebaseUser.uid,
        email: firebaseUser.email ?? (sameUser ? existing?.email : undefined),
        displayName:
          firebaseUser.displayName ??
          docData?.displayName ??
          (sameUser ? existing?.displayName : undefined),
        photoURL:
          firebaseUser.photoURL ??
          docData?.photoURL ??
          (sameUser ? existing?.photoURL : undefined),
      });
      setAuthStatus(AuthStatus.AUTHENTICATED);

      ensureUserDocument(firebaseUser).catch(() => { /* silent — retried at next sign-in */ });
    });

    return () => {
      active = false;
      unsubscribe();
    };
  }, [setCurrentUser, setAuthStatus, setHasOnboarded]);

  // Clear once more after React has stopped the data listeners: one of them may
  // have delivered a last snapshot after the first clearing.
  useEffect(() => {
    if (authStatus === AuthStatus.UNAUTHENTICATED) clearSignedOutUser();
  }, [authStatus]);
}
