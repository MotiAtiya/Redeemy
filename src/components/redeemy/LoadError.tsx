import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTranslation } from 'react-i18next';
import { useAppTheme } from '@/hooks/useAppTheme';
import { textStart } from '@/lib/textStart';
import { useSyncStore, type Feature } from '@/stores/syncStore';
import { EmptyState } from './EmptyState';

/** Whether any of these lists stopped loading because of an error. */
export function useLoadFailed(features: readonly Feature[]): boolean {
  return useSyncStore((s) => features.some((f) => s.failed[f]));
}

/**
 * Says that a list could not be loaded, with a way to try again.
 * `full` takes the place of an empty list; otherwise a strip above what was already loaded.
 */
export function LoadError({ full = false }: { full?: boolean }) {
  const colors = useAppTheme();
  const { t } = useTranslation();
  const retry = useSyncStore((s) => s.retry);

  if (full) {
    return (
      <EmptyState
        icon="cloud-offline-outline"
        title={t('loadError.title')}
        subtitle={t('loadError.subtitle')}
        actionLabel={t('loadError.retry')}
        onAction={retry}
      />
    );
  }
  return (
    <View style={[styles.banner, { backgroundColor: colors.urgencyAmberSurface }]} accessibilityRole="alert">
      <Ionicons name="cloud-offline-outline" size={18} color={colors.urgencyAmber} />
      <Text style={[styles.text, { color: colors.textPrimary }]}>{t('loadError.banner')}</Text>
      <TouchableOpacity style={styles.action} onPress={retry} accessibilityRole="button">
        <Text style={[styles.actionText, { color: colors.urgencyAmber }]}>{t('loadError.retry')}</Text>
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  banner: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 44,
    marginHorizontal: 16,
    marginBottom: 10,
    paddingStart: 12,
    borderRadius: 12,
    gap: 8,
  },
  text: { flex: 1, fontSize: 14, ...textStart },
  action: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 12 },
  actionText: { fontSize: 14, fontWeight: '700' },
});
