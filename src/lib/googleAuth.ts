import {
  GoogleAuthProvider,
  reauthenticateWithCredential,
  signInWithCredential,
  type OAuthCredential,
  type User as FirebaseUser,
  type UserCredential,
} from 'firebase/auth';
import Constants from 'expo-constants';
import { auth } from './firebase';

// Native Google sign-in. The browser version is in googleAuth.web.ts.

// Loaded lazily so Expo Go doesn't crash on import
// eslint-disable-next-line @typescript-eslint/no-explicit-any
let _GoogleSignin: any = null;

try {
  // eslint-disable-next-line @typescript-eslint/no-var-requires
  _GoogleSignin = require('@react-native-google-signin/google-signin').GoogleSignin;
} catch {
  // Not available in Expo Go — signing in with Google reports an error
}

/** Configure once at app startup. */
export function configureGoogleSignIn(): void {
  if (!_GoogleSignin) return; // Expo Go: skip
  _GoogleSignin.configure({
    webClientId: Constants.expoConfig?.extra?.googleWebClientId as string,
  });
}

/** Shows the Google account picker. Returns null if the user cancelled. */
async function pickGoogleAccount(): Promise<OAuthCredential | null> {
  if (!_GoogleSignin) {
    throw new Error('Google Sign-In is not available in Expo Go. Use email/password instead.');
  }
  await _GoogleSignin.hasPlayServices();
  const response = await _GoogleSignin.signIn();
  if (response.type === 'cancelled') return null;
  return GoogleAuthProvider.credential(response.data.idToken);
}

/** Returns null if the user cancelled, throws for other errors. */
export async function googleSignIn(): Promise<UserCredential | null> {
  const credential = await pickGoogleAccount();
  return credential && signInWithCredential(auth, credential);
}

/** Returns false if the user cancelled, throws for other errors (including a different account). */
export async function googleReauthenticate(user: FirebaseUser): Promise<boolean> {
  const credential = await pickGoogleAccount();
  if (!credential) return false;
  await reauthenticateWithCredential(user, credential);
  return true;
}

/** Forgets the cached account so the next sign-in shows the account picker. Never throws. */
export async function googleSignOut(): Promise<void> {
  try {
    await _GoogleSignin?.signOut();
  } catch {
    // ignore — proceed with Firebase sign-out regardless
  }
}

/** Revokes the app's access grant after the account was deleted. Never throws. */
export async function googleRevokeAccess(): Promise<void> {
  try {
    await _GoogleSignin?.revokeAccess();
  } catch {
    // ignore — account is already deleted on Firebase side
  }
}
