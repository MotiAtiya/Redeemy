import { initializeApp, getApps, getApp } from 'firebase/app';
import { initializeAuth, getAuth, connectAuthEmulator } from 'firebase/auth';
import {
  initializeFirestore,
  getFirestore,
  connectFirestoreEmulator,
  persistentLocalCache,
  persistentMultipleTabManager,
  memoryLocalCache,
} from 'firebase/firestore';
import { getStorage, connectStorageEmulator } from 'firebase/storage';
import { Platform } from 'react-native';
import Constants from 'expo-constants';
import { authDependencies } from './authPersistence';

const {
  firebaseApiKey,
  firebaseAuthDomain,
  firebaseProjectId,
  firebaseStorageBucket,
  firebaseMessagingSenderId,
  firebaseAppId,
  firebaseEmulatorHost,
} = Constants.expoConfig?.extra ?? {};

const firebaseConfig = {
  apiKey: firebaseApiKey as string,
  authDomain: firebaseAuthDomain as string,
  projectId: firebaseProjectId as string,
  storageBucket: firebaseStorageBucket as string,
  messagingSenderId: firebaseMessagingSenderId as string,
  appId: firebaseAppId as string,
};

// Guard against re-initialization on Expo hot reload
const isFirstInit = getApps().length === 0;
const app = isFirstInit ? initializeApp(firebaseConfig) : getApp();

// Auth — session persistence is platform-specific (see authPersistence.ts / .web.ts)
const auth = isFirstInit
  ? initializeAuth(app, authDependencies)
  : getAuth(app);

// Firestore — persistent cache on web only; IndexedDB is not available on native
const db = isFirstInit
  ? initializeFirestore(app, {
      localCache: Platform.OS === 'web'
        ? persistentLocalCache({ tabManager: persistentMultipleTabManager() })
        : memoryLocalCache(),
    })
  : getFirestore(app);

const storage = getStorage(app);

// Local testing only: set FIREBASE_EMULATOR_HOST to use `firebase emulators:start`.
// Ports must match the "emulators" section of firebase.json.
if (isFirstInit && firebaseEmulatorHost) {
  const host = firebaseEmulatorHost as string;
  connectAuthEmulator(auth, `http://${host}:29099`, { disableWarnings: true });
  connectFirestoreEmulator(db, host, 28080);
  connectStorageEmulator(storage, host, 29199);
}

export { app, auth, db, storage };
