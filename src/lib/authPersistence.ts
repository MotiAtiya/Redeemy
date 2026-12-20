import AsyncStorage from '@react-native-async-storage/async-storage';
import { getReactNativePersistence } from '@firebase/auth';
import type { Dependencies } from 'firebase/auth';

/** Native: keep the session across app restarts in AsyncStorage. */
export const authDependencies: Dependencies = {
  persistence: getReactNativePersistence(AsyncStorage),
};
