import { useMemo } from 'react';
import { SectionList, StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { CreditCard } from '@/components/redeemy/CreditCard';
import { EmptyState } from '@/components/redeemy/EmptyState';
import { ListSectionTitle } from '@/components/redeemy/ListSectionTitle';
import { ScreenHeader } from '@/components/redeemy/ScreenHeader';
import { useAppTheme } from '@/hooks/useAppTheme';
import { sortCreditsHistory, sortCreditsHome } from '@/lib/creditUtils';
import { exitScreen } from '@/lib/exitScreen';
import { formatMultiCurrencyTotal, sumByCurrency } from '@/lib/formatCurrency';
import { useCreditsStore } from '@/stores/creditsStore';
import { CURRENCY_SYMBOLS } from '@/stores/settingsStore';
import { CreditStatus } from '@/types/creditTypes';

export default function StoreDetailScreen() {
  const router = useRouter();
  const { name } = useLocalSearchParams<{ name: string }>();
  const colors = useAppTheme();
  const { t } = useTranslation();
  const credits = useCreditsStore((s) => s.credits);

  const { active, redeemed } = useMemo(() => {
    const ofStore = credits.filter((c) => c.storeName === name);
    return {
      active: sortCreditsHome(ofStore.filter((c) => c.status === CreditStatus.ACTIVE), 'expiration'),
      redeemed: sortCreditsHistory(ofStore.filter((c) => c.status === CreditStatus.REDEEMED), 'redeemedAt'),
    };
  }, [credits, name]);

  const sections = [
    { variant: 'active' as const, title: t('store.active'), data: active },
    { variant: 'redeemed' as const, title: t('store.redeemed'), data: redeemed },
  ].filter((section) => section.data.length > 0);

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: colors.background }]} edges={['top']}>
      <ScreenHeader
        title={name}
        subtitle={active.length > 0 ? formatMultiCurrencyTotal(sumByCurrency(active), CURRENCY_SYMBOLS) : undefined}
        onBack={() => exitScreen('/stores')}
      />
      <SectionList
        sections={sections}
        keyExtractor={(item) => item.id}
        renderSectionHeader={({ section }) => <ListSectionTitle title={section.title} count={section.data.length} />}
        renderItem={({ item, section }) => (
          <CreditCard credit={item} variant={section.variant} onPress={() => router.push(`/credit/${item.id}`)} />
        )}
        ListEmptyComponent={<EmptyState icon="receipt-outline" title={t('store.empty')} />}
        contentContainerStyle={[styles.list, sections.length === 0 && styles.safe]}
        showsVerticalScrollIndicator={false}
        stickySectionHeadersEnabled={false}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({ safe: { flex: 1 }, list: { paddingBottom: 32 } });
