import { useEffect, useState, type ReactNode } from 'react';
import { Animated, I18nManager, Platform, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import { useAppTheme } from '@/hooks/useAppTheme';
import { useContentWidth } from '@/hooks/useContentWidth';
import { useKeyboardPadding } from '@/hooks/useKeyboardPadding';
import type { StepForm } from '@/hooks/useStepForm';
import { IconButton } from './IconButton';
import { PrimaryButton } from './PrimaryButton';
import { StepProgressBar } from './StepProgressBar';

const STEP_SETTLE_MS = 400;

interface Props {
  title: string;
  /** From useStepForm. */
  form: StepForm;
  /** Whether this step is answered (on the summary: whether everything is). */
  canContinue: boolean;
  /** Replaces "Continue", e.g. where a step may be left empty. */
  continueLabel?: string;
  saveLabel: string;
  onSave: () => void;
  saving: boolean;
  /** Rendered above the form, e.g. the photo cropper. */
  overlay?: ReactNode;
  /** The current step. */
  children: ReactNode;
}

/** The frame of the five add / edit forms: header, animated step, progress and the main button. */
export function StepFormScreen({ title, form, canContinue, continueLabel, saveLabel, onSave, saving, overlay, children }: Props) {
  const colors = useAppTheme();
  const { t } = useTranslation();
  const contentWidth = useContentWidth();
  const keyboardPadding = useKeyboardPadding();

  // "Save" appears exactly where "Continue" was. Ignore taps until the new step
  // has settled, so a double tap doesn't save without showing the summary.
  const [settledStep, setSettledStep] = useState(form.step);
  useEffect(() => {
    const timer = setTimeout(() => setSettledStep(form.step), STEP_SETTLE_MS);
    return () => clearTimeout(timer);
  }, [form.step]);

  const label = form.isSummary ? saveLabel : form.isVisit ? t('common.confirm') : (continueLabel ?? t('common.continue'));

  return (
    <SafeAreaView style={[styles.fill, { backgroundColor: colors.surface }]} edges={['top']}>
      {overlay}
      <View style={[styles.header, { borderBottomColor: colors.separator }]}>
        <IconButton
          icon={form.isStart ? 'close' : I18nManager.isRTL ? 'arrow-forward' : 'arrow-back'}
          label={t(form.isStart ? 'common.close' : 'common.back')}
          onPress={form.goBack}
        />
        <Text style={[styles.title, { color: colors.textPrimary }]} numberOfLines={1}>{title}</Text>
        {/* As wide as the button, to keep the title in the middle */}
        <View style={styles.headerEnd} />
      </View>

      <Animated.View style={[styles.fill, { paddingBottom: keyboardPadding }]}>
        <Animated.View
          style={[styles.fill, { width: contentWidth, opacity: form.fadeAnim, transform: [{ translateX: form.slideAnim }] }]}
        >
          {children}
        </Animated.View>
        <View style={[styles.footer, { backgroundColor: colors.surface, borderTopColor: colors.separator }]}>
          {form.showsProgress
            ? <StepProgressBar totalSteps={form.stepCount} currentStep={form.index} />
            : <View style={styles.noProgress} />}
          <View pointerEvents={settledStep === form.step ? 'auto' : 'none'}>
            <PrimaryButton label={label} onPress={form.isSummary ? onSave : form.goNext} disabled={!canContinue} loading={saving} loadingLabel={t('common.saving')} />
          </View>
        </View>
      </Animated.View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 52,
    paddingHorizontal: 16,
    paddingVertical: 12,
    gap: 16,
    borderBottomWidth: 1,
  },
  title: { flex: 1, fontSize: 17, fontWeight: '600', textAlign: 'center' },
  headerEnd: { width: 24 },
  footer: { paddingHorizontal: 20, paddingBottom: Platform.OS === 'ios' ? 12 : 16, borderTopWidth: 1 },
  noProgress: { height: 12 },
});
