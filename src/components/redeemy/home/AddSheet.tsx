import type { ComponentProps } from 'react';
import { I18nManager, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useRouter, type Href } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { useAppTheme } from '@/hooks/useAppTheme';
import { BottomSheet } from '../BottomSheet';

const OPTIONS: { key: string; icon: ComponentProps<typeof Ionicons>['name']; href: Href }[] = [
  { key: 'credit', icon: 'pricetag-outline', href: '/add-credit' },
  { key: 'subscription', icon: 'repeat-outline', href: '/add-subscription' },
  { key: 'document', icon: 'document-text-outline', href: '/add-document' },
  { key: 'warranty', icon: 'shield-checkmark-outline', href: '/add-warranty' },
  { key: 'occasion', icon: 'gift-outline', href: '/add-occasion' },
];

/** "מה מוסיפים?" — the home screen's + opens the form of any of the five, or quick add for several at once. */
export function AddSheet({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const colors = useAppTheme();
  const { t } = useTranslation();
  const router = useRouter();

  return (
    <BottomSheet visible={visible} title={t('home.add.title')} onClose={onClose}>
      {OPTIONS.map(({ key, icon, href }, index) => (
        <TouchableOpacity
          key={key}
          style={[styles.option, index > 0 && { borderTopWidth: 1, borderTopColor: colors.separator }]}
          onPress={() => { onClose(); router.push(href); }}
          accessibilityRole="button"
          accessibilityLabel={t(`home.add.${key}`)}
        >
          <View style={[styles.icon, { backgroundColor: colors.primarySurface }]}>
            <Ionicons name={icon} size={20} color={colors.primary} />
          </View>
          <View style={styles.fill}>
            <Text style={[styles.label, { color: colors.textPrimary }]}>{t(`home.add.${key}`)}</Text>
            <Text style={[styles.hint, { color: colors.textSecondary }]}>{t(`home.add.${key}Hint`)}</Text>
          </View>
        </TouchableOpacity>
      ))}
      <TouchableOpacity
        style={[styles.bulk, { backgroundColor: colors.primarySurface }]}
        onPress={() => { onClose(); router.push('/quick-add'); }}
        accessibilityRole="button"
        accessibilityLabel={t('home.add.bulk')}
      >
        <Ionicons name="checkbox-outline" size={22} color={colors.primary} />
        <View style={styles.fill}>
          <Text style={[styles.label, { color: colors.textPrimary }]}>{t('home.add.bulk')}</Text>
          <Text style={[styles.hint, { color: colors.textSecondary }]}>{t('home.add.bulkHint')}</Text>
        </View>
        <Ionicons name={I18nManager.isRTL ? 'chevron-back' : 'chevron-forward'} size={18} color={colors.primary} />
      </TouchableOpacity>
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  option: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 12, minHeight: 56 },
  bulk: { flexDirection: 'row', alignItems: 'center', gap: 14, minHeight: 60, borderRadius: 16, paddingHorizontal: 14, paddingVertical: 10, marginTop: 8 },
  icon: { width: 40, height: 40, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  fill: { flex: 1, gap: 2 },
  label: { fontSize: 16, fontWeight: '600', alignSelf: 'flex-start' },
  hint: { fontSize: 13, alignSelf: 'flex-start' },
});
