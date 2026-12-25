import { useEffect } from 'react';
import { onAuthStateChanged } from 'firebase/auth';
import { doc, getDoc, getDocFromCache } from 'firebase/firestore';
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

type UserDoc = { hasOnboarded?: boolean; displayName?: string; photoURL?: string };

/**
 * The user's /users/{uid} document. A returning user whose copy kept on this
 * device says they finished onboarding is answered from it at once: the
 * server is asked only otherwise (a new user or device), since opening the
 * connection and reading took seconds on every start. Null if there is none
 * or the server could not be reached.
 */
async function readUserDoc(uid: string): Promise<UserDoc | null> {
  const ref = doc(db, 'users', uid);
  try {
    const cached = await getDocFromCache(ref);
    const data = cached.exists() ? (cached.data() as UserDoc) : null;
    if (data?.hasOnboarded) return data;
  } catch {
    // Not kept on this device
  }
  try {
    const snap = await getDoc(ref);
    return snap.exists() ? (snap.data() as UserDoc) : null;
  } catch {
    // Network/permission error: treated as not onboarded (safer than skipping onboarding)
    return null;
  }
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
 * The document is read BEFORE setAuthStatus(AUTHENTICATED) so AuthGate
 * always reads the correct hasOnboarded value when it decides where to redirect;
 * see readUserDoc for why this is quick for a returning user.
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
      const docData = await readUserDoc(firebaseUser.uid);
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
