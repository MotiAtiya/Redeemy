import { useEffect, useRef, useState } from 'react';
import { Animated, Easing, Platform, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import Svg, { G, Path } from 'react-native-svg';
import { useTranslation } from 'react-i18next';
import { useAppTheme } from '@/hooks/useAppTheme';
import { PERFORATION_DASHES, TICKET, TILT } from './ticket';

interface Props {
  /** 'large' for a screen: the ticket with its perforation blinking. 'small' for a button: the whole ticket breathing. */
  size?: 'large' | 'small';
  /** The ticket's colour (small only; large uses the brand colour). */
  color?: string;
  style?: StyleProp<ViewStyle>;
}

const useNativeDriver = Platform.OS !== 'web';
/** A short wait shows nothing, so a fast load never flashes the loader. */
const SHOW_AFTER_MS = 300;
const WAVE_MS = 1200;
const BREATHE_MS = 1100;
/** Each dash runs this much of a cycle after the one before it. */
const DASH_PHASE = 0.15;

/**
 * The app's loader, from the logo. Only opacity moves, so it keeps going with
 * "reduce motion" on (as a loader should). Brand kit, "תנועה".
 */
export function TicketLoader({ size = 'large', color, style }: Props) {
  const colors = useAppTheme();
  const { t } = useTranslation();
  const progress = useRef(new Animated.Value(0)).current;
  const [visible, setVisible] = useState(size === 'small');

  useEffect(() => {
    if (visible) return;
    const timer = setTimeout(() => setVisible(true), SHOW_AFTER_MS);
    return () => clearTimeout(timer);
  }, [visible]);

  useEffect(() => {
    if (!visible) return;
    const loop = size === 'small'
      ? Animated.loop(Animated.sequence([
        Animated.timing(progress, { toValue: 1, duration: BREATHE_MS, easing: Easing.inOut(Easing.ease), useNativeDriver }),
        Animated.timing(progress, { toValue: 0, duration: BREATHE_MS, easing: Easing.inOut(Easing.ease), useNativeDriver }),
      ]))
      : Animated.loop(Animated.timing(progress, { toValue: 1, duration: WAVE_MS, easing: Easing.linear, useNativeDriver }));
    loop.start();
    return () => loop.stop();
  }, [visible, size, progress]);

  const px = size === 'small' ? 34 : 96;
  const box = [{ width: px, height: px }, style];
  const a11y = { accessibilityRole: 'progressbar' as const, accessibilityLabel: t('common.loading'), 'aria-busy': true };
  if (!visible) return <View style={box} {...a11y} />;

  if (size === 'small') {
    return (
      <Animated.View style={[box, { opacity: progress.interpolate({ inputRange: [0, 1], outputRange: [1, 0.5] }) }]} {...a11y}>
        <Svg width={px} height={px} viewBox="0 0 100 100">
          <Path d={TICKET} transform={TILT} fill={color ?? colors.primary} />
        </Svg>
      </Animated.View>
    );
  }

  return (
    <View style={box} {...a11y}>
      <Svg width={px} height={px} viewBox="0 0 100 100" style={StyleSheet.absoluteFill}>
        <Path d={TICKET} transform={TILT} fill={colors.primary} />
      </Svg>
      {PERFORATION_DASHES.map((d, i) => (
        <Animated.View key={d} pointerEvents="none" style={[StyleSheet.absoluteFill, { opacity: dashOpacity(progress, i * DASH_PHASE) }]}>
          <Svg width={px} height={px} viewBox="0 0 100 100">
            <G transform={TILT}>
              <Path d={d} stroke={colors.onPrimary} strokeWidth={2.5} strokeLinecap="round" fill="none" />
            </G>
          </Svg>
        </Animated.View>
      ))}
    </View>
  );
}

/** Full at the start of its cycle, a quarter at the middle (the kit's `wave`), shifted by `phase`. */
function dashOpacity(progress: Animated.Value, phase: number) {
  const steps = 12;
  const inputRange = Array.from({ length: steps + 1 }, (_, i) => i / steps);
  const outputRange = inputRange.map((x) => {
    const at = (x + phase) % 1;
    return 0.25 + 0.75 * (0.5 + 0.5 * Math.cos(2 * Math.PI * at));
  });
  return progress.interpolate({ inputRange, outputRange });
}
