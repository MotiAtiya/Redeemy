import {
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  signInWithCredential,
  updateProfile,
  updatePassword,
  deleteUser,
  EmailAuthProvider,
  reauthenticateWithCredential,
  OAuthProvider,
  signOut as firebaseSignOut,
  sendPasswordResetEmail as firebaseSendPasswordResetEmail,
  type User as FirebaseUser,
} from 'firebase/auth';
import { doc, setDoc, deleteDoc } from 'firebase/firestore';
import { Platform } from 'react-native';
import * as Crypto from 'expo-crypto';
import { auth, db } from './firebase';
import i18n from './i18n';
import { useAuthStore } from '@/stores/authStore';
import { ensureUserDocument, propagateDisplayNameChange } from './userProfile';
import { logEvent } from './eventLog';
import { disablePush } from './push';
import {
  googleReauthenticate,
  googleRevokeAccess,
  googleSignIn,
  googleSignOut,
} from './googleAuth';
import { settleWithin } from './withTimeout';
import type { User } from '@/types/userTypes';

export { configureGoogleSignIn } from './googleAuth';

function generateNonce(length = 32): string {
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
  let result = '';
  const bytes = Crypto.getRandomValues(new Uint8Array(length));
  for (const byte of bytes) result += chars[byte % chars.length];
  return result;
}

async function sha256(input: string): Promise<string> {
  return Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, input);
}

// ---------------------------------------------------------------------------
// Native modules — loaded lazily so Expo Go doesn't crash on import
// ---------------------------------------------------------------------------

// eslint-disable-next-line @typescript-eslint/no-explicit-any
let _AppleAuthentication: any = null;

try {
  // eslint-disable-next-line @typescript-eslint/no-var-requires
  _AppleAuthentication = require('expo-apple-authentication');
} catch {
  // Not available in Expo Go
}

// ---------------------------------------------------------------------------
// Error mapping
// ---------------------------------------------------------------------------

export function mapFirebaseAuthError(code: string): string {
  const t = i18n.t.bind(i18n);
  switch (code) {
    case 'auth/email-already-in-use':
      return t('auth.errors.emailAlreadyInUse');
    case 'auth/invalid-email':
      return t('auth.errors.invalidEmail');
    case 'auth/weak-password':
      return t('auth.errors.weakPassword');
    case 'auth/user-not-found':
    case 'auth/wrong-password':
    case 'auth/invalid-credential':
      return t('auth.errors.invalidCredential');
    case 'auth/too-many-requests':
      return t('auth.errors.tooManyRequests');
    case 'auth/network-request-failed':
      return t('auth.errors.networkError');
    case 'auth/popup-blocked':
      return t('auth.errors.popupBlocked');
    default:
      return t('auth.errors.unexpected');
  }
}

/** The user is already signed in here; if this fails, useAuthState repairs it next time. */
async function saveUserDocument(user: FirebaseUser, displayName?: string): Promise<void> {
  try {
    await ensureUserDocument(user, { displayName });
  } catch (err) {
    if (__DEV__) console.warn('Saving the user document failed:', err);
  }
}

// ---------------------------------------------------------------------------
// Email / password
// ---------------------------------------------------------------------------

export async function registerWithEmail(
  email: string,
  password: string,
  displayName: string,
): Promise<User> {
  const credential = await createUserWithEmailAndPassword(auth, email, password);
  const { uid } = credential.user;

  const userRecord: User = {
    uid,
    email: credential.user.email ?? undefined,
    displayName,
    photoURL: undefined,
  };

  // Seed the store BEFORE the slow updateProfile/Firestore writes. The
  // onAuthStateChanged listener fires shortly after createUserWithEmailAndPassword
  // with displayName=null (Firebase's own User object lags the updateProfile call),
  // and the listener's merge logic in useAuthState preserves the displayName we
  // set here. Also writes the Firestore /users/{uid} doc so the listener's
  // Firestore fallback has data to read on future cold starts.
  useAuthStore.getState().setCurrentUser(userRecord);

  await updateProfile(credential.user, { displayName });
  await saveUserDocument(credential.user, displayName);

  // Re-sync after the awaits in case the listener fired in between with a
  // stale firebaseUser.displayName.
  useAuthStore.getState().setCurrentUser(userRecord);

  void logEvent('sign_up');
  return userRecord;
}

export function isEmailUser(): boolean {
  return auth.currentUser?.providerData.some((p) => p.providerId === 'password') ?? false;
}

export async function updateDisplayName(newName: string): Promise<void> {
  const user = auth.currentUser;
  if (!user) throw new Error('Not authenticated');
  await updateProfile(user, { displayName: newName });
  await setDoc(doc(db, 'users', user.uid), { displayName: newName }, { merge: true });
  await propagateDisplayNameChange(user.uid, newName);
}

export async function changePassword(currentPassword: string, newPassword: string): Promise<void> {
  const user = auth.currentUser;
  if (!user?.email) throw new Error('Not authenticated');
  const credential = EmailAuthProvider.credential(user.email, currentPassword);
  await reauthenticateWithCredential(user, credential);
  await updatePassword(user, newPassword);
}

export async function signInWithEmail(
  email: string,
  password: string
): Promise<User> {
  const credential = await signInWithEmailAndPassword(auth, email, password);
  void logEvent('sign_in', { metadata: { provider: 'password' } });
  return {
    uid: credential.user.uid,
    email: credential.user.email ?? undefined,
    displayName: credential.user.displayName ?? undefined,
    photoURL: credential.user.photoURL ?? undefined,
  };
}

// ---------------------------------------------------------------------------
// Google Sign-In
// ---------------------------------------------------------------------------

/** Returns null if the user cancelled, throws for other errors. */
export async function signInWithGoogle(): Promise<User | null> {
  const firebaseCredential = await googleSignIn();
  if (!firebaseCredential) return null;

  const { user } = firebaseCredential;
  await saveUserDocument(user);

  void logEvent('sign_in', { metadata: { provider: 'google' } });
  return {
    uid: user.uid,
    email: user.email ?? undefined,
    displayName: user.displayName ?? undefined,
    photoURL: user.photoURL ?? undefined,
  };
}

// ---------------------------------------------------------------------------
// Apple Sign-In (iOS only)
// ---------------------------------------------------------------------------

export const isAppleAuthAvailable = Platform.OS === 'ios' && !!_AppleAuthentication;

/** Shows Apple's sign-in sheet. Returns null if the user cancelled. */
async function pickAppleAccount() {
  if (!_AppleAuthentication) {
    throw new Error('Apple Sign-In is not available in Expo Go. Use email/password instead.');
  }

  try {
    const rawNonce = generateNonce();
    const hashedNonce = await sha256(rawNonce);

    const { identityToken, fullName } = await _AppleAuthentication.signInAsync({
      requestedScopes: [
        _AppleAuthentication.AppleAuthenticationScope.FULL_NAME,
        _AppleAuthentication.AppleAuthenticationScope.EMAIL,
      ],
      nonce: hashedNonce,
    });
    if (!identityToken) throw new Error('Apple Sign-In: missing identity token');

    const provider = new OAuthProvider('apple.com');
    return {
      credential: provider.credential({ idToken: identityToken, rawNonce }),
      name: [fullName?.givenName, fullName?.familyName].filter(Boolean).join(' '),
    };
  } catch (err: unknown) {
    if ((err as { code?: string })?.code === 'ERR_CANCELED') return null;
    throw err;
  }
}

/**
 * Returns null if the user cancelled, throws for other errors.
 */
export async function signInWithApple(): Promise<User | null> {
  const account = await pickAppleAccount();
  if (!account) return null;

  const { user } = await signInWithCredential(auth, account.credential);
  const displayName = account.name || user.displayName || undefined;
  const userRecord: User = {
    uid: user.uid,
    email: user.email ?? undefined,
    displayName,
    photoURL: user.photoURL ?? undefined,
  };

  // Apple sends the name only once, on the very first sign-in, and Firebase does
  // not keep it. Save it now; seed the store first, as in registerWithEmail.
  useAuthStore.getState().setCurrentUser(userRecord);
  if (account.name && !user.displayName) {
    await updateProfile(user, { displayName: account.name });
  }
  await saveUserDocument(user, displayName);
  useAuthStore.getState().setCurrentUser(userRecord);

  void logEvent('sign_in', { metadata: { provider: 'apple' } });
  return userRecord;
}

// ---------------------------------------------------------------------------
// Password reset
// ---------------------------------------------------------------------------

export async function sendPasswordResetEmail(email: string): Promise<void> {
  await firebaseSendPasswordResetEmail(auth, email);
}

// ---------------------------------------------------------------------------
// Account deletion
// ---------------------------------------------------------------------------

// Firebase refuses to delete a user who signed in more than 5 minutes ago. Leave
// enough of that for deleting the data first.
const RECENT_SIGN_IN_MS = 2 * 60 * 1000;

function signedInJustNow(user: FirebaseUser): boolean {
  const lastSignIn = Date.parse(user.metadata?.lastSignInTime ?? '');
  return Math.abs(Date.now() - lastSignIn) < RECENT_SIGN_IN_MS; // false for NaN
}

/**
 * Step 1: Reauthenticate the current user before account deletion, with the
 * method they sign in with. Call this BEFORE deleting any user data, and go on
 * only if it returns true.
 *
 * Returns false if the user cancelled. Throws auth/wrong-password /
 * auth/invalid-credential if the password is wrong, and auth/requires-recent-login
 * if this device offers no way to confirm the identity.
 */
export async function reauthenticateForDeletion(currentPassword?: string): Promise<boolean> {
  const user = auth.currentUser;
  if (!user) throw new Error('Not authenticated');
  const signsInWith = (id: string) => user.providerData.some((p) => p.providerId === id);

  if (signsInWith('password')) {
    const credential = EmailAuthProvider.credential(user.email!, currentPassword ?? '');
    await reauthenticateWithCredential(user, credential);
    return true;
  }

  if (signsInWith('google.com')) return googleReauthenticate(user);

  if (signsInWith('apple.com') && isAppleAuthAvailable) {
    const account = await pickAppleAccount();
    if (!account) return false;
    await reauthenticateWithCredential(user, account.credential);
    return true;
  }

  if (signedInJustNow(user)) return true;
  throw Object.assign(new Error('Sign in again before deleting the account'), {
    code: 'auth/requires-recent-login',
  });
}

/**
 * Step 2: Delete the Firebase Auth user + their /users/{uid} Firestore document.
 * Call this only AFTER reauthenticateForDeletion() succeeded and all user data was deleted.
 */
export async function deleteAccount(): Promise<void> {
  const user = auth.currentUser;
  if (!user) throw new Error('Not authenticated');

  await settleWithin(disablePush(), SIGN_OUT_LOG_TIMEOUT_MS);
  await deleteDoc(doc(db, 'users', user.uid));
  await deleteUser(user);

  // Revoke Google's access grant so a subsequent "Continue with Google" shows
  // the account picker instead of silently reusing the deleted account.
  await googleRevokeAccess();
}

// ---------------------------------------------------------------------------
// Sign out
// ---------------------------------------------------------------------------

/**
 * Persists the onboarded flag on /users/{uid} so subsequent sign-ins (on this
 * or any device) skip onboarding. The local hasOnboarded store flag is set by
 * the caller alongside this — this function only writes the server side.
 */
export async function markUserOnboarded(): Promise<void> {
  const user = auth.currentUser;
  if (!user) return;
  await setDoc(doc(db, 'users', user.uid), { hasOnboarded: true }, { merge: true });
}

/** How long sign-out waits for the server before going ahead without it. */
const SIGN_OUT_LOG_TIMEOUT_MS = 2000;

/**
 * Local data is cleared by useAuthState once Firebase reports the sign-out, so
 * the same cleanup also covers a sign-out the app did not start (revoked session).
 */
export async function signOut(): Promise<void> {
  // Log BEFORE the actual sign-out — the events/ rule requires auth. Offline the
  // write never completes, so don't let it hold up the sign-out.
  // The same goes for this browser's reminders, which must not reach the next person here.
  await settleWithin(Promise.all([logEvent('sign_out'), disablePush()]), SIGN_OUT_LOG_TIMEOUT_MS);

  // Also clear Google's cached account so the next Google sign-in shows the
  // account picker instead of auto-selecting the previous account.
  await googleSignOut();
  await firebaseSignOut(auth);
}
