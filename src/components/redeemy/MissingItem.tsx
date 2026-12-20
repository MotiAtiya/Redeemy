import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { NotFoundScreen } from '@/components/redeemy/NotFoundScreen';
import { useAppTheme } from '@/hooks/useAppTheme';
import { featureRoute } from '@/lib/exitScreen';
import { useSyncStore, type Feature } from '@/stores/syncStore';
import { useUIStore } from '@/stores/uiStore';

interface Props {
  feature: Feature;
  /** Already-translated "not found" text. */
  message: string;
}

/**
 * Shown when an item is not in its store. After a page refresh or a tap on a
 * notification the list may simply not have arrived yet, so this waits for the
 * server's answer before saying "not found".
 */
export function MissingItem({ feature, message }: Props) {
  const colors = useAppTheme();
  const confirmed = useSyncStore((s) => s.confirmed[feature]);
  const offline = useUIStore((s) => s.offlineMode);

  if (confirmed || offline) return <NotFoundScreen message={message} fallback={featureRoute[feature]} />;
  return (
    <View style={[styles.loading, { backgroundColor: colors.background }]}>
      <ActivityIndicator size="large" color={colors.primary} />
    </View>
  );
}

const styles = StyleSheet.create({
  loading: { flex: 1, justifyContent: 'center', alignItems: 'center' },
});
