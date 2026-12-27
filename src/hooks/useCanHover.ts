import { useEffect, useState } from 'react';
import { Platform } from 'react-native';

const QUERY = '(hover: hover) and (pointer: fine)';

/**
 * Whether there is a mouse: things may wait for the pointer to come over them.
 * A wide tablet held in landscape is a desktop width without one.
 */
export function useCanHover(): boolean {
  const [canHover, setCanHover] = useState(() => Platform.OS === 'web' && typeof window !== 'undefined' && window.matchMedia(QUERY).matches);
  useEffect(() => {
    if (Platform.OS !== 'web') return;
    const media = window.matchMedia(QUERY);
    const update = () => setCanHover(media.matches);
    media.addEventListener('change', update);
    return () => media.removeEventListener('change', update);
  }, []);
  return canHover;
}
