import type { ReactNode } from 'react';
import { I18nManager, StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useAppTheme } from '@/hooks/useAppTheme';
import { IconButton } from './IconButton';

interface Props {
  title: string;
  subtitle?: string;
  onBack: () => void;
  /** Icon buttons at the end of the row. */
  actions?: ReactNode;
}

/** Header of every screen that opens on top of the tabs. */
export function ScreenHeader({ title, subtitle, onBack, actions }: Props) {
  const colors = useAppTheme();
  const { t } = useTranslation();
  return (
    <View style={styles.header}>
      <IconButton
        icon={I18nManager.isRTL ? 'arrow-forward' : 'arrow-back'}
        label={t('common.back')}
        onPress={onBack}
      />
      <View style={styles.titles}>
        <Text style={[styles.title, { color: colors.textPrimary }]} numberOfLines={1} accessibilityRole="header">
          {title}
        </Text>
        {!!subtitle && <Text style={[styles.subtitle, { color: colors.primary }]}>{subtitle}</Text>}
      </View>
      {actions}
    </View>
  );
}

const styles = StyleSheet.create({
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 12,
    minHeight: 52,
    gap: 16,
  },
  titles: { flex: 1 },
  title: { fontSize: 17, fontWeight: '600', alignSelf: 'flex-start' },
  subtitle: { fontSize: 13, fontWeight: '600', alignSelf: 'flex-start' },
});
