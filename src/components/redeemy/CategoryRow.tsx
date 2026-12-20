import type { ComponentProps } from 'react';
import { I18nManager, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTranslation } from 'react-i18next';
import { useAppTheme } from '@/hooks/useAppTheme';

interface Props {
  icon?: ComponentProps<typeof Ionicons>['name'];
  label: string;
  onPress: () => void;
}

/** The category that was guessed from the name, under the name field. Tapping it opens the choice. */
export function CategoryRow({ icon, label, onPress }: Props) {
  const colors = useAppTheme();
  const { t } = useTranslation();
  return (
    <TouchableOpacity
      style={[styles.row, { backgroundColor: colors.surface, borderColor: colors.border }]}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${t('common.category')}: ${label}`}
    >
      <View style={styles.title}>
        <Text style={[styles.text, styles.titleText, { color: colors.textSecondary }]}>{t('common.category')}</Text>
      </View>
      {icon && <Ionicons name={icon} size={18} color={colors.primary} />}
      <Text style={[styles.text, { color: colors.textPrimary }]}>{label}</Text>
      <Ionicons name={I18nManager.isRTL ? 'chevron-back' : 'chevron-forward'} size={16} color={colors.textTertiary} />
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 52,
    marginTop: 20,
    paddingHorizontal: 16,
    borderRadius: 12,
    borderWidth: 1,
    gap: 8,
  },
  title: { flex: 1 },
  text: { fontSize: 15, fontWeight: '500' },
  titleText: { alignSelf: 'flex-start' },
});
