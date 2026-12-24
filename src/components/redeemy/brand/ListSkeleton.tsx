import { useEffect, useRef, useState } from 'react';
import { Animated, Easing, Platform, StyleSheet, View, type DimensionValue } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useAppTheme, useIsDark } from '@/hooks/useAppTheme';

const useNativeDriver = Platform.OS !== 'web';
const SHOW_AFTER_MS = 300;
const PULSE_MS = 1100;
const ROWS: { title: DimensionValue; line: DimensionValue }[] = [
  { title: '62%', line: '38%' },
  { title: '48%', line: '30%' },
  { title: '70%', line: '44%' },
  { title: '55%', line: '34%' },
];

/**
 * Empty cards in the shape of the list while it loads. The whole block fades
 * in and out together; nothing sweeps sideways. Brand kit, "שלד של רשימה".
 */
export function ListSkeleton() {
  const colors = useAppTheme();
  const isDark = useIsDark();
  const { t } = useTranslation();
  const pulse = useRef(new Animated.Value(0)).current;
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const timer = setTimeout(() => setVisible(true), SHOW_AFTER_MS);
    return () => clearTimeout(timer);
  }, []);

  useEffect(() => {
    if (!visible) return;
    const loop = Animated.loop(Animated.sequence([
      Animated.timing(pulse, { toValue: 1, duration: PULSE_MS, easing: Easing.inOut(Easing.ease), useNativeDriver }),
      Animated.timing(pulse, { toValue: 0, duration: PULSE_MS, easing: Easing.inOut(Easing.ease), useNativeDriver }),
    ]));
    loop.start();
    return () => loop.stop();
  }, [visible, pulse]);

  const a11y = { accessibilityRole: 'progressbar' as const, accessibilityLabel: t('common.loading'), 'aria-busy': true };
  if (!visible) return <View style={styles.wrap} {...a11y} />;

  const block = { backgroundColor: colors.primarySurface };
  return (
    <Animated.View style={[styles.wrap, { opacity: pulse.interpolate({ inputRange: [0, 1], outputRange: [1, 0.5] }) }]} {...a11y}>
      {ROWS.map((row, i) => (
        <View key={i} style={[styles.card, { backgroundColor: colors.surface, borderColor: isDark ? colors.separator : 'transparent' }]}>
          <View style={[styles.leading, block]} />
          <View style={styles.content}>
            <View style={[styles.title, block, { width: row.title }]} />
            <View style={[styles.line, block, { width: row.line }]} />
          </View>
        </View>
      ))}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  wrap: { flex: 1, paddingTop: 4 },
  // The measures of BaseCard and ItemCard
  card: { borderRadius: 14, borderWidth: 1, marginHorizontal: 16, marginBottom: 10, flexDirection: 'row', alignItems: 'center', padding: 13, gap: 12, minHeight: 84 },
  leading: { width: 56, height: 56, borderRadius: 12 },
  content: { flex: 1, gap: 10, alignItems: 'flex-start' },
  title: { height: 12, borderRadius: 6 },
  line: { height: 10, borderRadius: 5 },
});
