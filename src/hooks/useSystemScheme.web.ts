import { useSyncExternalStore } from 'react';
import type { useSystemScheme as NativeHook } from './useSystemScheme';

/*
 * react-native-web's useColorScheme subscribes again on every render. When the
 * device switches to dark, the first component told re-renders at once and in
 * doing so unsubscribes components the browser had not told yet: they miss the
 * change and stay light until the page is reloaded. One subscription for the
 * whole page, and a snapshot read from the media query itself, can't miss it.
 */
const query = typeof window !== 'undefined' && window.matchMedia ? window.matchMedia('(prefers-color-scheme: dark)') : null;

function subscribe(onChange: () => void): () => void {
  if (!query) return () => {};
  query.addEventListener('change', onChange);
  return () => query.removeEventListener('change', onChange);
}

function getSnapshot(): 'light' | 'dark' {
  return query?.matches ? 'dark' : 'light';
}

export const useSystemScheme: typeof NativeHook = () => useSyncExternalStore(subscribe, getSnapshot, () => 'light');
