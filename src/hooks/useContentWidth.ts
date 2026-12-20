import { useWindowDimensions } from 'react-native';
import { MAX_CONTENT_WIDTH } from '@/constants/layout';

/** Width of the app's column: the window, limited on wide browser screens. */
export function useContentWidth(): number {
  return Math.min(useWindowDimensions().width, MAX_CONTENT_WIDTH);
}
