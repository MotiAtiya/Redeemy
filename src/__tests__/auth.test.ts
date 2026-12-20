/* eslint-disable @typescript-eslint/no-explicit-any */
import { fake, firestoreError } from '@/testUtils/fakeFirestore';

const mockAuth: any = { currentUser: null };
const mockGoogle = { signIn: jest.fn(), signOut: jest.fn(), hasPlayServices: jest.fn(), revokeAccess: jest.fn() };
const mockAppleSignIn = jest.fn();
const mockSdk = {
  createUserWithEmailAndPassword: jest.fn(),
  signInWithCredential: jest.fn(),
  reauthenticateWithCredential: jest.fn(),
  updateProfile: jest.fn(),
  signOut: jest.fn(),
};

jest.mock('firebase/firestore', () => require('@/testUtils/fakeFirestore').firestoreMock);
jest.mock('firebase/auth', () => ({
  createUserWithEmailAndPassword: (...a: any[]) => mockSdk.createUserWithEmailAndPassword(...a),
  signInWithCredential: (...a: any[]) => mockSdk.signInWithCredential(...a),
  reauthenticateWithCredential: (...a: any[]) => mockSdk.reauthenticateWithCredential(...a),
  updateProfile: (...a: any[]) => mockSdk.updateProfile(...a),
  signOut: (...a: any[]) => mockSdk.signOut(...a),
  EmailAuthProvider: { credential: (email: string, password: string) => ({ email, password }) },
  GoogleAuthProvider: { credential: (idToken: string) => ({ google: idToken }) },
  OAuthProvider: class { credential({ idToken }: any) { return { apple: idToken }; } },
}));
jest.mock('@/lib/firebase', () => ({ get auth() { return mockAuth; }, db: {} }));
jest.mock('@/lib/i18n', () => ({ __esModule: true, default: { t: (key: string) => key, language: 'he' } }));
jest.mock('@/stores/settingsStore', () => ({ useSettingsStore: { getState: () => ({ familyId: null }) } }));
jest.mock('@react-native-google-signin/google-signin', () => ({
  GoogleSignin: {
    signIn: () => mockGoogle.signIn(), signOut: () => mockGoogle.signOut(),
    hasPlayServices: () => mockGoogle.hasPlayServices(), revokeAccess: () => mockGoogle.revokeAccess(),
  },
}));
jest.mock('expo-apple-authentication', () => ({
  signInAsync: (...a: any[]) => mockAppleSignIn(...a), AppleAuthenticationScope: {},
}));
jest.mock('expo-crypto', () => ({
  getRandomValues: (a: Uint8Array) => a, digestStringAsync: async () => 'hash', CryptoDigestAlgorithm: {},
}));

import {
  mapFirebaseAuthError, reauthenticateForDeletion, registerWithEmail, signInWithApple, signInWithGoogle, signOut,
} from '@/lib/auth';
import { ensureUserDocument } from '@/lib/userProfile';
import { useAuthStore } from '@/stores/authStore';

const signedInWith = (providerId: string, lastSignInTime = '2020-01-01') => ({
  uid: 'u', email: 'u@x.co', displayName: null, photoURL: null,
  providerData: [{ providerId }], metadata: { lastSignInTime },
});

beforeEach(() => {
  jest.resetAllMocks();
  fake.reset();
  mockAuth.currentUser = null;
  useAuthStore.setState({ currentUser: null });
});

describe('confirming the identity before account deletion', () => {
  test('Google: cancelling is not a confirmation', async () => {
    mockAuth.currentUser = signedInWith('google.com');
    mockGoogle.signIn.mockResolvedValue({ type: 'cancelled', data: null });
    expect(await reauthenticateForDeletion()).toBe(false);
    expect(mockSdk.reauthenticateWithCredential).not.toHaveBeenCalled();
  });

  test('Google: choosing the account confirms', async () => {
    mockAuth.currentUser = signedInWith('google.com');
    mockGoogle.signIn.mockResolvedValue({ type: 'success', data: { idToken: 'tok' } });
    expect(await reauthenticateForDeletion()).toBe(true);
    expect(mockSdk.reauthenticateWithCredential).toHaveBeenCalledWith(mockAuth.currentUser, { google: 'tok' });
  });

  test('Apple: shows the Apple sheet, never the Google one', async () => {
    mockAuth.currentUser = signedInWith('apple.com');
    mockAppleSignIn.mockRejectedValueOnce(Object.assign(new Error(), { code: 'ERR_CANCELED' }));
    expect(await reauthenticateForDeletion()).toBe(false);
    mockAppleSignIn.mockResolvedValueOnce({ identityToken: 'tok' });
    expect(await reauthenticateForDeletion()).toBe(true);
    expect(mockSdk.reauthenticateWithCredential).toHaveBeenCalledWith(mockAuth.currentUser, { apple: 'tok' });
    expect(mockGoogle.signIn).not.toHaveBeenCalled();
  });

  test('password: a wrong or missing password throws', async () => {
    mockAuth.currentUser = signedInWith('password');
    mockSdk.reauthenticateWithCredential.mockRejectedValue(firestoreError('auth/wrong-password'));
    await expect(reauthenticateForDeletion('x')).rejects.toMatchObject({ code: 'auth/wrong-password' });
    await expect(reauthenticateForDeletion()).rejects.toMatchObject({ code: 'auth/wrong-password' });
  });

  test('no way to confirm here: only right after signing in', async () => {
    mockAuth.currentUser = signedInWith('other');
    await expect(reauthenticateForDeletion()).rejects.toMatchObject({ code: 'auth/requires-recent-login' });
    mockAuth.currentUser = signedInWith('other', new Date().toUTCString());
    expect(await reauthenticateForDeletion()).toBe(true);
  });
});

describe('user document', () => {
  test('email sign-up creates it although there is no photo', async () => {
    mockAuth.currentUser = signedInWith('password');
    mockSdk.createUserWithEmailAndPassword.mockResolvedValue({ user: mockAuth.currentUser });
    await registerWithEmail('u@x.co', 'pw', 'Noa');
    expect(fake.data['users/u']).toMatchObject({ uid: 'u', email: 'u@x.co', displayName: 'Noa' });
    expect(fake.data['users/u']).not.toHaveProperty('photoURL');
  });

  test('Apple sign-in keeps the name Apple sends only once', async () => {
    const user = signedInWith('apple.com');
    mockSdk.signInWithCredential.mockResolvedValue({ user });
    mockAppleSignIn.mockResolvedValue({ identityToken: 't', fullName: { givenName: 'Noa', familyName: 'Levi' } });
    expect((await signInWithApple())?.displayName).toBe('Noa Levi');
    expect(mockSdk.updateProfile).toHaveBeenCalledWith(user, { displayName: 'Noa Levi' });
    expect(fake.data['users/u'].displayName).toBe('Noa Levi');
    expect(useAuthStore.getState().currentUser?.displayName).toBe('Noa Levi');
  });

  test('backfill adds what is missing and keeps what is there', async () => {
    fake.data['users/u'] = { hasOnboarded: true, displayName: 'Mine' };
    const user: any = { ...signedInWith('password'), displayName: 'Other', metadata: { creationTime: '2024-05-01T00:00:00Z' } };
    await ensureUserDocument(user);
    expect(fake.data['users/u']).toMatchObject({ hasOnboarded: true, displayName: 'Mine', uid: 'u', email: 'u@x.co' });
    expect(fake.data['users/u'].createdAt.toDate().toISOString()).toBe('2024-05-01T00:00:00.000Z');
    fake.log = [];
    await ensureUserDocument(user);
    expect(fake.log).toEqual([]);
  });

  test('a failed write does not turn a successful sign-in into an error', async () => {
    jest.spyOn(console, 'warn').mockImplementation(() => {});
    fake.onWrite = () => firestoreError('unavailable');
    mockGoogle.signIn.mockResolvedValue({ type: 'success', data: { idToken: 'tok' } });
    mockSdk.signInWithCredential.mockResolvedValue({ user: signedInWith('google.com') });
    expect(await signInWithGoogle()).toMatchObject({ uid: 'u' });
  });
});

test('signing out works offline, where the log write never completes', async () => {
  jest.useFakeTimers();
  mockAuth.currentUser = signedInWith('password');
  fake.onWrite = () => new Promise(() => {});
  const done = signOut();
  await jest.advanceTimersByTimeAsync(1900);
  expect(mockSdk.signOut).not.toHaveBeenCalled();
  await jest.advanceTimersByTimeAsync(200);
  await done;
  expect(mockSdk.signOut).toHaveBeenCalledTimes(1);
  jest.useRealTimers();
});

test('a blocked popup has its own message', () => {
  expect(mapFirebaseAuthError('auth/popup-blocked')).toBe('auth.errors.popupBlocked');
});
