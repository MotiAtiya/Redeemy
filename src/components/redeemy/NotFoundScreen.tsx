import { StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import type { Href } from 'expo-router';
import { useAppTheme } from '@/hooks/useAppTheme';
import { exitScreen } from '@/lib/exitScreen';
import { EmptyState } from './EmptyState';
import { ScreenHeader } from './ScreenHeader';

interface Props {
  /** Already-translated text, e.g. t('warranty.notFound'). */
  message: string;
  /** Where "back" leads when the screen was opened from a link. */
  fallback?: Href;
}

/** Shown instead of a screen whose item or family does not exist. */
export function NotFoundScreen({ message, fallback }: Props) {
  const colors = useAppTheme();
  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: colors.background }]}>
      <ScreenHeader title="" onBack={() => exitScreen(fallback)} />
      <EmptyState icon="search-outline" title={message} />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({ safe: { flex: 1 } });
