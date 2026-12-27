import { useEffect, useRef, useState } from 'react';
import { Animated, StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useAppTheme } from '@/hooks/useAppTheme';

interface Props {
  totalSteps: number;
  /** 0-based */
  currentStep: number;
}

/** `gone`: a step that an answer took away, shrinking out of the row. */
type DotState = 'completed' | 'active' | 'upcoming' | 'gone';

const widthOf = (state: DotState) => (state === 'active' ? 24 : state === 'gone' ? 0 : 8);
const opacityOf = (state: DotState) => (state === 'gone' ? 0 : state === 'upcoming' ? 0.45 : 1);
const marginOf = (state: DotState) => (state === 'gone' ? 0 : 3);
/** Long enough for a dot that went away to finish shrinking. */
const GONE_MS = 400;

/** `grow`: a dot added by an answer starts from nothing, so the row widens smoothly instead of jumping. Read at mount only. */
function Dot({ state, grow }: { state: DotState; grow: boolean }) {
  const colors = useAppTheme();
  const start = grow ? 'gone' : state;
  const width = useRef(new Animated.Value(widthOf(start))).current;
  const opacity = useRef(new Animated.Value(opacityOf(start))).current;
  const margin = useRef(new Animated.Value(marginOf(start))).current;

  useEffect(() => {
    Animated.parallel([
      Animated.spring(width, { toValue: widthOf(state), useNativeDriver: false, tension: 70, friction: 8 }),
      Animated.timing(margin, { toValue: marginOf(state), duration: 220, useNativeDriver: false }),
      Animated.timing(opacity, { toValue: opacityOf(state), duration: 220, useNativeDriver: false }),
    ]).start();
  }, [state, width, opacity, margin]);

  return (
    <Animated.View
      style={[
        styles.dot,
        { width, opacity, marginHorizontal: margin, backgroundColor: state === 'upcoming' ? colors.border : colors.primary },
      ]}
    />
  );
}

/**
 * The dots under a form. An answer can add or remove steps (a club with a fee asks two more
 * questions): the dots that come or go grow and shrink, and the row moves with them.
 */
export function StepProgressBar({ totalSteps, currentStep }: Props) {
  const { t } = useTranslation();
  // Dots drawn: the steps, and for a moment those just taken away
  const [drawn, setDrawn] = useState(totalSteps);
  // Dots there from the start just appear; any drawn later grow in
  const shown = useRef(false);
  useEffect(() => { shown.current = true; }, []);
  useEffect(() => {
    if (totalSteps >= drawn) {
      setDrawn(totalSteps);
      return;
    }
    const timer = setTimeout(() => setDrawn(totalSteps), GONE_MS);
    return () => clearTimeout(timer);
  }, [totalSteps, drawn]);

  const count = Math.max(drawn, totalSteps);
  return (
    <View
      style={styles.container}
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel={t('common.stepNumber', { number: currentStep + 1, total: totalSteps })}
      aria-valuemin={1}
      aria-valuemax={totalSteps}
      aria-valuenow={currentStep + 1}
    >
      {Array.from({ length: count }, (_, index) => (
        <Dot
          key={index}
          grow={shown.current}
          state={index >= totalSteps ? 'gone' : index < currentStep ? 'completed' : index === currentStep ? 'active' : 'upcoming'}
        />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flexDirection: 'row', justifyContent: 'center', alignItems: 'center', paddingVertical: 14 },
  dot: { height: 7, borderRadius: 4 },
});
