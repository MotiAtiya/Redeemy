import {
  GoogleAuthProvider,
  reauthenticateWithPopup,
  signInWithPopup,
  type User as FirebaseUser,
  type UserCredential,
} from 'firebase/auth';
import { auth } from './firebase';

// Browser Google sign-in, through Firebase's popup. The popup must open directly
// from the user's click: never add an `await` before it, or browsers block it.

const CANCELLED_CODES = [
  'auth/popup-closed-by-user',
  'auth/cancelled-popup-request',
  'auth/user-cancelled',
];

function provider(): GoogleAuthProvider {
  const google = new GoogleAuthProvider();
  // Same as native: always let the user choose the account
  google.setCustomParameters({ prompt: 'select_account' });
  return google;
}

async function nullIfCancelled(popup: Promise<UserCredential>): Promise<UserCredential | null> {
  try {
    return await popup;
  } catch (err) {
    if (CANCELLED_CODES.includes((err as { code?: string })?.code ?? '')) return null;
    throw err;
  }
}

export function configureGoogleSignIn(): void {
  // Nothing to configure: Firebase uses the Google provider set up in its console
}

/** Returns null if the user closed the popup, throws for other errors. */
export function googleSignIn(): Promise<UserCredential | null> {
  return nullIfCancelled(signInWithPopup(auth, provider()));
}

/** Returns false if the user closed the popup, throws for other errors (including a different account). */
export async function googleReauthenticate(user: FirebaseUser): Promise<boolean> {
  return (await nullIfCancelled(reauthenticateWithPopup(user, provider()))) !== null;
}

export async function googleSignOut(): Promise<void> {
  // Nothing cached by the app: the account picker is always shown
}

export async function googleRevokeAccess(): Promise<void> {
  // Not available in the browser
}
