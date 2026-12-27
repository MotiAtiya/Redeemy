import { useRef, useCallback } from 'react';
import { Animated, Dimensions, I18nManager } from 'react-native';
import { MAX_CONTENT_WIDTH } from '@/constants/layout';

/**
 * The slide between two steps of a form: the old step leaves to one side as the next one comes
 * from the other. Forward goes the way the language reads: in Hebrew the next step comes from the
 * left, in English from the right; back is the mirror image.
 */
export function useStepAnimation() {
  const fadeAnim = useRef(new Animated.Value(1)).current;
  const slideAnim = useRef(new Animated.Value(0)).current;
  // While the old step leaves, another tap (back twice, back then continue) starts nothing:
  // two changes at once would swap their steps in out of order
  const leaving = useRef(false);

  const animateTransition = useCallback(
    (direction: 'forward' | 'back', callback: () => void) => {
      if (leaving.current) return;
      leaving.current = true;
      const offset = Math.min(Dimensions.get('window').width, MAX_CONTENT_WIDTH) * 0.25;
      // Forward in Hebrew moves the page rightwards: the next step comes from the left
      const forwardExit = I18nManager.isRTL ? offset : -offset;
      const exitX = direction === 'forward' ? forwardExit : -forwardExit;

      Animated.parallel([
        Animated.timing(fadeAnim, { toValue: 0, duration: 110, useNativeDriver: true }),
        Animated.timing(slideAnim, { toValue: exitX, duration: 110, useNativeDriver: true }),
      ]).start(() => {
        leaving.current = false;
        callback();
        slideAnim.setValue(-exitX);
        Animated.parallel([
          Animated.timing(fadeAnim, { toValue: 1, duration: 180, useNativeDriver: true }),
          Animated.spring(slideAnim, { toValue: 0, useNativeDriver: true, tension: 80, friction: 11 }),
        ]).start();
      });
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );

  return { fadeAnim, slideAnim, animateTransition };
}
