import { useEffect, useRef } from 'react';
import { AccessibilityInfo, Animated, Easing, Platform, StyleSheet, Text, View } from 'react-native';
import Svg, { G, Path } from 'react-native-svg';
import { useTranslation } from 'react-i18next';
import { useAppTheme } from '@/hooks/useAppTheme';
import { CHECK, PERFORATION, TICKET_MAIN, TICKET_STUB, TILT } from './ticket';

interface Props {
  /** Called when the animation is over (at once with "reduce motion"). */
  onDone: () => void;
}

const AnimatedPath = Animated.createAnimatedComponent(Path);
const useNativeDriver = Platform.OS !== 'web';
const STAGE = 180;
/** The ✓ is about 30 long; 4 more hide its round end before it starts. */
const CHECK_DASH = [30, 40];
const CHECK_HIDDEN = 34;
/** The stub turns around its top-left corner (66,30 on the grid, after the 10° tilt), from the stage's centre. */
const PIVOT_X = ((62.28 - 50) / 100) * STAGE;
const PIVOT_Y = ((27.53 - 50) / 100) * STAGE;
const HOLD_MS = 1200;

/**
 * Over the credit screen when a credit is marked as fully used: the ✓ is
 * drawn, the stub is tugged, tears off and falls, and "מומש" appears.
 * Brand kit, "מימוש".
 */
export function RedeemAnimation({ onDone }: Props) {
  const colors = useAppTheme();
  const { t } = useTranslation();
  const veil = useRef(new Animated.Value(0)).current;
  const check = useRef(new Animated.Value(CHECK_HIDDEN)).current;
  const tug = useRef(new Animated.Value(0)).current;
  const fall = useRef(new Animated.Value(0)).current;
  const bounce = useRef(new Animated.Value(0)).current;
  const tag = useRef(new Animated.Value(0)).current;
  const onDoneRef = useRef(onDone);
  onDoneRef.current = onDone;

  useEffect(() => {
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const timing = (value: Animated.Value, toValue: number, duration: number, delay: number, easing: (n: number) => number, native = useNativeDriver) =>
      Animated.timing(value, { toValue, duration, delay, easing, useNativeDriver: native });

    void AccessibilityInfo.isReduceMotionEnabled().then((reduce) => {
      if (cancelled) return;
      if (reduce) {
        onDoneRef.current();
        return;
      }
      Animated.parallel([
        timing(veil, 1, 150, 0, Easing.out(Easing.quad)),
        // The ✓ moves an SVG attribute, which only the JavaScript driver can
        timing(check, 0, 280, 0, Easing.bezier(0.65, 0, 0.35, 1), false),
        timing(tug, 1, 80, 280, Easing.out(Easing.quad)),
        timing(fall, 1, 390, 360, Easing.bezier(0.55, 0, 1, 0.45)),
        Animated.sequence([
          timing(bounce, 1, 70, 380, Easing.out(Easing.quad)),
          timing(bounce, 0, 210, 0, Easing.inOut(Easing.quad)),
        ]),
        timing(tag, 1, 160, 500, Easing.bezier(0.2, 0.8, 0.2, 1)),
      ]).start();
      timer = setTimeout(() => onDoneRef.current(), HOLD_MS);
    });
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [veil, check, tug, fall, bounce, tag]);

  const stubAngle = Animated.add(
    tug.interpolate({ inputRange: [0, 1], outputRange: [0, 4] }),
    fall.interpolate({ inputRange: [0, 1], outputRange: [0, 24] }),
  ).interpolate({ inputRange: [0, 28], outputRange: ['0deg', '28deg'] });

  return (
    <Animated.View style={[StyleSheet.absoluteFill, styles.veil, { backgroundColor: colors.background, opacity: veil }]} pointerEvents="auto" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <View style={styles.stage}>
        <Animated.View
          style={[StyleSheet.absoluteFill, {
            opacity: fall.interpolate({ inputRange: [0, 0.7, 1], outputRange: [1, 1, 0] }),
            transform: [
              { translateX: fall.interpolate({ inputRange: [0, 1], outputRange: [0, STAGE * 0.1] }) },
              { translateY: fall.interpolate({ inputRange: [0, 1], outputRange: [0, STAGE * 0.42] }) },
              { translateX: PIVOT_X },
              { translateY: PIVOT_Y },
              { rotate: stubAngle },
              { translateX: -PIVOT_X },
              { translateY: -PIVOT_Y },
            ],
          }]}
        >
          <Svg width={STAGE} height={STAGE} viewBox="0 0 100 100">
            <G transform={TILT}>
              <Path d={TICKET_STUB} fill={colors.primary} />
              <Path d={PERFORATION} fill="none" stroke={colors.onPrimary} strokeWidth={2.5} strokeDasharray="3 3.5" strokeLinecap="round" />
            </G>
          </Svg>
        </Animated.View>
        <Animated.View style={[StyleSheet.absoluteFill, { transform: [{ scale: bounce.interpolate({ inputRange: [0, 1], outputRange: [1, 1.04] }) }] }]}>
          <Svg width={STAGE} height={STAGE} viewBox="0 0 100 100">
            <G transform={TILT}>
              <Path d={TICKET_MAIN} fill={colors.primary} />
              <AnimatedPath
                d={CHECK}
                fill="none"
                stroke={colors.onPrimary}
                strokeWidth={6.5}
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeDasharray={CHECK_DASH}
                strokeDashoffset={check}
              />
            </G>
          </Svg>
        </Animated.View>
      </View>
      <Animated.View
        style={[styles.tag, {
          backgroundColor: colors.primarySurface,
          opacity: tag,
          transform: [{ translateY: tag.interpolate({ inputRange: [0, 1], outputRange: [6, 0] }) }],
        }]}
      >
        <Text style={[styles.tagText, { color: colors.primary }]}>{t('credit.redeemed')}</Text>
      </Animated.View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  veil: { zIndex: 10, alignItems: 'center', justifyContent: 'center', gap: 8 },
  stage: { width: STAGE, height: STAGE },
  tag: { paddingHorizontal: 16, paddingVertical: 6, borderRadius: 999 },
  tagText: { fontSize: 16, fontWeight: '700' },
});
