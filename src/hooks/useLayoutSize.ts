import { Platform, useWindowDimensions } from 'react-native';
import { layoutSize, type LayoutSize } from '@/lib/layout';

/** phone, tablet or desktop, for the current window (always phone in the phone app). */
export function useLayoutSize(): LayoutSize {
  return layoutSize(useWindowDimensions().width, Platform.OS === 'web');
}

/** A wide browser window: a sidebar instead of the tab bar, dialogs instead of sheets and full-screen forms. */
export function useIsWide(): boolean {
  return useLayoutSize() !== 'phone';
}
