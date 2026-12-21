import { useMemo, useState } from 'react';
import { FlatList, I18nManager, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useTranslation } from 'react-i18next';
import { EmptyState } from '@/components/redeemy/EmptyState';
import { ScreenHeader } from '@/components/redeemy/ScreenHeader';
import { SearchBar } from '@/components/redeemy/SearchBar';
import { CATEGORIES, DEFAULT_CATEGORY_ID } from '@/constants/categories';
import { getCategoryForStore } from '@/data/israeliStores';
import { useAppTheme } from '@/hooks/useAppTheme';
import { exitScreen } from '@/lib/exitScreen';
import { formatMultiCurrencyTotal, sumByCurrency } from '@/lib/formatCurrency';
import { matchesSearch } from '@/lib/search';
import { useCreditsStore } from '@/stores/creditsStore';
import { CURRENCY_SYMBOLS } from '@/stores/settingsStore';
import { CreditStatus, type Credit } from '@/types/creditTypes';

interface StoreRow {
  storeName: string;
  activeCount: number;
  /** Amount per currency — different currencies are never added together. */
  totals: Partial<Record<string, number>>;
  category: string;
}

function groupByStore(credits: Credit[]): StoreRow[] {
  const byStore = new Map<string, Credit[]>();
  for (const credit of credits) {
    if (credit.status !== CreditStatus.ACTIVE) continue;
    byStore.set(credit.storeName, [...(byStore.get(credit.storeName) ?? []), credit]);
  }
  return [...byStore]
    .map(([storeName, storeCredits]) => {
      const { category } = storeCredits[0];
      return {
        storeName,
        activeCount: storeCredits.length,
        totals: sumByCurrency(storeCredits),
        category: category && category !== DEFAULT_CATEGORY_ID
          ? category
          : getCategoryForStore(storeName) ?? DEFAULT_CATEGORY_ID,
      };
    })
    .sort((a, b) => a.storeName.localeCompare(b.storeName));
}

export default function StoresScreen() {
  const router = useRouter();
  const colors = useAppTheme();
  const { t } = useTranslation();
  const credits = useCreditsStore((s) => s.credits);
  const [search, setSearch] = useState('');

  const stores = useMemo(() => groupByStore(credits), [credits]);
  const shown = useMemo(() => stores.filter((s) => matchesSearch(search, [s.storeName])), [stores, search]);

  function renderStore({ item, index }: { item: StoreRow; index: number }) {
    const total = formatMultiCurrencyTotal(item.totals, CURRENCY_SYMBOLS);
    const count = t('stores.activeCredits', { count: item.activeCount });
    return (
      <TouchableOpacity
        style={[
          styles.row,
          { backgroundColor: colors.surface },
          index === 0 && styles.firstRow,
          index === shown.length - 1 && styles.lastRow,
        ]}
        onPress={() => router.push({ pathname: '/store/[name]', params: { name: item.storeName } })}
        accessibilityRole="button"
        accessibilityLabel={`${item.storeName}, ${count}, ${total}`}
      >
        <View style={[styles.icon, { backgroundColor: colors.primarySurface }]}>
          <Ionicons
            name={CATEGORIES.find((c) => c.id === item.category)?.icon ?? 'storefront-outline'}
            size={20}
            color={colors.primary}
          />
        </View>
        <View style={styles.content}>
          <Text style={[styles.name, { color: colors.textPrimary }]} numberOfLines={1}>{item.storeName}</Text>
          <Text style={[styles.count, { color: colors.textSecondary }]}>{count}</Text>
        </View>
        <Text style={[styles.amount, { color: colors.textPrimary }]}>{total}</Text>
        <Ionicons name={I18nManager.isRTL ? 'chevron-back' : 'chevron-forward'} size={16} color={colors.textTertiary} />
      </TouchableOpacity>
    );
  }

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: colors.background }]} edges={['top']}>
      <ScreenHeader title={t('stores.title')} onBack={() => exitScreen('/(tabs)/credits')} />
      {stores.length > 0 && <SearchBar value={search} onChangeText={setSearch} placeholder={t('stores.search')} />}
      <FlatList
        data={shown}
        keyExtractor={(item) => item.storeName}
        renderItem={renderStore}
        ItemSeparatorComponent={() => (
          <View style={{ backgroundColor: colors.surface }}>
            <View style={[styles.separator, { backgroundColor: colors.separator }]} />
          </View>
        )}
        ListEmptyComponent={
          stores.length > 0 ? (
            <EmptyState icon="search-outline" title={t('stores.noResults')} />
          ) : (
            <EmptyState
              icon="storefront-outline"
              title={t('stores.empty.title')}
              subtitle={t('stores.empty.subtitle')}
              actionLabel={t('stores.empty.action')}
              onAction={() => router.push('/add-credit')}
            />
          )
        }
        contentContainerStyle={[styles.list, shown.length === 0 && styles.safe]}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  list: { paddingHorizontal: 16, paddingTop: 4, paddingBottom: 32 },
  row: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 14, paddingVertical: 14, gap: 12 },
  firstRow: { borderTopLeftRadius: 14, borderTopRightRadius: 14 },
  lastRow: { borderBottomLeftRadius: 14, borderBottomRightRadius: 14 },
  icon: { width: 36, height: 36, borderRadius: 10, justifyContent: 'center', alignItems: 'center' },
  content: { flex: 1 },
  name: { fontSize: 15, fontWeight: '600', alignSelf: 'flex-start' },
  count: { fontSize: 13, marginTop: 2, alignSelf: 'flex-start' },
  amount: { fontSize: 16, fontWeight: '700' },
  separator: { height: 1, marginStart: 62 },
});
