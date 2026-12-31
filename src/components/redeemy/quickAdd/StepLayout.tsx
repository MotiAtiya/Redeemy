import type { ReactNode, Ref } from 'react';
import { I18nManager, KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import { useAppTheme } from '@/hooks/useAppTheme';
import { textStart } from '@/lib/textStart';
import { IconButton } from '../IconButton';

interface Props {
  onBack?: () => void;
  onClose?: () => void;
  /** At the end of the top row, e.g. "2 of 4". */
  headerEnd?: ReactNode;
  title: string;
  subtitle?: string;
  children: ReactNode;
  footer: ReactNode;
  scrollRef?: Ref<ScrollView>;
}

/** The frame of the first-run and quick add screens: a way back, a title, the content and the buttons under it. */
export function StepLayout({ onBack, onClose, headerEnd, title, subtitle, children, footer, scrollRef }: Props) {
  const colors = useAppTheme();
  const { t } = useTranslation();
  return (
    <SafeAreaView style={[styles.fill, { backgroundColor: colors.background }]}>
      <KeyboardAvoidingView style={styles.fill} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        {(onBack || onClose || headerEnd) && (
          <View style={styles.header}>
            {onBack
              ? <IconButton icon={I18nManager.isRTL ? 'arrow-forward' : 'arrow-back'} label={t('common.back')} onPress={onBack} />
              : <View />}
            {headerEnd}
            {onClose && <IconButton icon="close" label={t('common.close')} onPress={onClose} />}
          </View>
        )}
        <ScrollView
          ref={scrollRef}
          style={styles.fill}
          contentContainerStyle={[styles.content, !onBack && !onClose && styles.noHeader]}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          <Text style={[styles.title, { color: colors.textPrimary }]} accessibilityRole="header">{title}</Text>
          {!!subtitle && <Text style={[styles.subtitle, { color: colors.textSecondary }]}>{subtitle}</Text>}
          {children}
        </ScrollView>
        <View style={styles.footer}>{footer}</View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  // The same measures as ScreenHeader
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 52, paddingHorizontal: 16, paddingVertical: 12 },
  content: { paddingHorizontal: 20, paddingTop: 2, paddingBottom: 16 },
  noHeader: { paddingTop: 24 },
  title: { fontSize: 26, lineHeight: 33, fontWeight: '800', ...textStart },
  subtitle: { fontSize: 15, lineHeight: 22, marginTop: 4, ...textStart },
  footer: { paddingHorizontal: 20, paddingTop: 8, paddingBottom: 12, gap: 4 },
});
