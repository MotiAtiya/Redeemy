import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Animated, I18nManager, Platform, Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import { useAppTheme } from '@/hooks/useAppTheme';
import { useContentWidth } from '@/hooks/useContentWidth';
import { useIsWide } from '@/hooks/useLayoutSize';
import { useKeyboardPadding } from '@/hooks/useKeyboardPadding';
import { MAX_CONTENT_WIDTH } from '@/constants/layout';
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

/**
 * The frame of the five add / edit forms: header, animated step, progress and the main button.
 * Full screen on a phone; on a wide browser window a dialog over the screen it was opened from,
 * closed by its X, by Escape or by a click beside it (each asks first when something changed).
 */
export function StepFormScreen({ title, form, canContinue, continueLabel, saveLabel, onSave, saving, overlay, children }: Props) {
  const colors = useAppTheme();
  const { t } = useTranslation();
  const contentWidth = useContentWidth();
  const keyboardPadding = useKeyboardPadding();
  const isWide = useIsWide();
  const windowHeight = useWindowDimensions().height;
  const { close } = form;

  // "Save" appears exactly where "Continue" was. Ignore taps until the new step
  // has settled, so a double tap doesn't save without showing the summary.
  const [settledStep, setSettledStep] = useState(form.step);
  useEffect(() => {
    const timer = setTimeout(() => setSettledStep(form.step), STEP_SETTLE_MS);
    return () => clearTimeout(timer);
  }, [form.step]);

  // On a computer's keyboard Escape closes the dialog, and Enter does what the main button
  // does, like a form on any site: not in a multi-line field, not on a focused button (Enter
  // presses that one). Heard first, because react-native-web's fields keep keys to themselves,
  // and decided once the event is over: a field (onSubmitEditing) or a sheet over the form
  // that took the key cancels it.
  const dialogRef = useRef<View>(null);
  const press = form.isSummary ? onSave : form.goNext;
  const ready = canContinue && !saving && settledStep === form.step;
  useEffect(() => {
    if (!isWide || Platform.OS !== 'web') return;
    function onKey(event: KeyboardEvent) {
      const dialog = dialogRef.current as unknown as HTMLElement | null;
      // Another window over the form (crop, a sheet) has the keys
      const covered = Array.from(document.querySelectorAll('[aria-modal="true"]')).some((el) => el !== dialog);
      if (event.key === 'Escape') {
        setTimeout(() => { if (!event.defaultPrevented && !covered) close(); }, 0);
        return;
      }
      if (covered) return;
      if (!ready || event.key !== 'Enter' || event.isComposing) return;
      if (event.shiftKey || event.metaKey || event.ctrlKey || event.altKey) return;
      const target = event.target as HTMLElement | null;
      if (target && target !== document.body) {
        if (!dialog?.contains(target)) return;
        if (target.tagName === 'TEXTAREA' || target.isContentEditable) return;
        if (target.tagName === 'BUTTON' || target.tagName === 'A' || target.getAttribute('role') === 'button') return;
      }
      setTimeout(() => { if (!event.defaultPrevented) press(); }, 0);
    }
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [isWide, ready, press, close]);

  const label = form.isSummary ? saveLabel : form.isVisit ? t('common.confirm') : (continueLabel ?? t('common.continue'));

  const content = (
    <>
      {overlay}
      {/* Back at the start once there is a step to go back to; the X at the end on every step */}
      <View style={[styles.header, { borderBottomColor: colors.separator }]}>
        {form.isStart
          // As wide as the button, to keep the title in the middle
          ? <View style={styles.headerEnd} />
          : <IconButton icon={I18nManager.isRTL ? 'arrow-forward' : 'arrow-back'} label={t('common.back')} onPress={form.goBack} />}
        <Text style={[styles.title, { color: colors.textPrimary }]} numberOfLines={1}>{title}</Text>
        <IconButton icon="close" label={t('common.close')} onPress={close} />
      </View>

      <Animated.View style={[styles.fill, styles.clip, { paddingBottom: keyboardPadding }]}>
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
    </>
  );

  if (isWide) {
    return (
      <View style={styles.scrim}>
        <Pressable style={StyleSheet.absoluteFill} onPress={close} accessibilityLabel={t('common.close')} />
        <View
          ref={dialogRef}
          style={[styles.dialog, { height: Math.min(DIALOG_MAX_HEIGHT, windowHeight - 48), backgroundColor: colors.surface }]}
          role="dialog"
          aria-modal
          aria-label={title}
        >
          {content}
        </View>
      </View>
    );
  }

  return (
    <SafeAreaView style={[styles.fill, { backgroundColor: colors.surface }]} edges={['top']}>
      {content}
    </SafeAreaView>
  );
}

/** Tall enough for the longest step without scrolling on a laptop screen. */
const DIALOG_MAX_HEIGHT = 760;

const styles = StyleSheet.create({
  fill: { flex: 1 },
  // The step slides in from the side. Clipped, not hidden: the browser scrolls a box with
  // overflow hidden to show a field that takes the focus while still off to the side.
  clip: { overflow: Platform.OS === 'web' ? ('clip' as 'hidden') : 'hidden' },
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
  // Over the whole window, the sidebar too (a dialog is only drawn on the web)
  scrim: {
    position: 'fixed' as 'absolute', top: 0, left: 0, right: 0, bottom: 0, zIndex: 10,
    alignItems: 'center', justifyContent: 'center', padding: 24, backgroundColor: 'rgba(15,23,42,0.42)',
  },
  dialog: {
    width: '100%',
    maxWidth: MAX_CONTENT_WIDTH,
    borderRadius: 20,
    overflow: 'hidden',
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 24 },
    shadowOpacity: 0.28,
    shadowRadius: 64,
  },
});
