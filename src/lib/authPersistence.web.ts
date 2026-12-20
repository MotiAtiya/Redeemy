import {
  browserLocalPersistence,
  browserPopupRedirectResolver,
  indexedDBLocalPersistence,
} from 'firebase/auth';
import type { Dependencies } from 'firebase/auth';

/**
 * Web: getReactNativePersistence does not exist in the browser build of Firebase.
 * The popup resolver is required for signInWithPopup when using initializeAuth.
 */
export const authDependencies: Dependencies = {
  persistence: [indexedDBLocalPersistence, browserLocalPersistence],
  popupRedirectResolver: browserPopupRedirectResolver,
};
