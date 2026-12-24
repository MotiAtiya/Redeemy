import { useColorScheme } from 'react-native';

/** The device's light/dark setting. On phones React Native's own hook is reliable. */
export function useSystemScheme(): 'light' | 'dark' {
  return useColorScheme() === 'dark' ? 'dark' : 'light';
}
