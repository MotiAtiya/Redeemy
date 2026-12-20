import { useEffect, useRef } from 'react';
import { Animated, StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useAppTheme } from '@/hooks/useAppTheme';

interface Props {
  totalSteps: number;
  /** 0-based */
  currentStep: number;
}

type DotState = 'completed' | 'active' | 'upcoming';

const widthOf = (state: DotState) => (state === 'active' ? 24 : 8);
const opacityOf = (state: DotState) => (state === 'upcoming' ? 0.45 : 1);

function Dot({ state }: { state: DotState }) {
  const colors = useAppTheme();
  const width = useRef(new Animated.Value(widthOf(state))).current;
  const opacity = useRef(new Animated.Value(opacityOf(state))).current;

  useEffect(() => {
    Animated.parallel([
      Animated.spring(width, { toValue: widthOf(state), useNativeDriver: false, tension: 70, friction: 8 }),
      Animated.timing(opacity, { toValue: opacityOf(state), duration: 220, useNativeDriver: false }),
    ]).start();
  }, [state, width, opacity]);

  return (
    <Animated.View
      style={[styles.dot, { width, opacity, backgroundColor: state === 'upcoming' ? colors.border : colors.primary }]}
    />
  );
}

export function StepProgressBar({ totalSteps, currentStep }: Props) {
  const { t } = useTranslation();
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
      {Array.from({ length: totalSteps }, (_, index) => (
        <Dot key={index} state={index < currentStep ? 'completed' : index === currentStep ? 'active' : 'upcoming'} />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 6, paddingVertical: 14 },
  dot: { height: 7, borderRadius: 4 },
});
