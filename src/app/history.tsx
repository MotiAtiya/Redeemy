import { useMemo, useState, type ReactElement } from 'react';
import { ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useTranslation } from 'react-i18next';
import { BottomSheet } from '@/components/redeemy/BottomSheet';
import { CreditCard } from '@/components/redeemy/CreditCard';
import { EmptyState } from '@/components/redeemy/EmptyState';
import { FilterChips } from '@/components/redeemy/FilterChips';
import { IconButton } from '@/components/redeemy/IconButton';
import { ListSectionTitle } from '@/components/redeemy/ListSectionTitle';
import { PrimaryButton } from '@/components/redeemy/PrimaryButton';
import { ScreenHeader } from '@/components/redeemy/ScreenHeader';
import { SearchBar } from '@/components/redeemy/SearchBar';
import { SortMenu } from '@/components/redeemy/SortMenu';
import { SubscriptionCard } from '@/components/redeemy/SubscriptionCard';
import { WarrantyCard } from '@/components/redeemy/WarrantyCard';
import { CATEGORIES } from '@/constants/categories';
import { useAppTheme } from '@/hooks/useAppTheme';
import { dateRangeStart, filterHistoryCredits, sortCreditsHistory, type HistoryDateRange, type HistorySortKey } from '@/lib/creditUtils';
import { normalizeTimestampOrNow } from '@/lib/dateUtils';
import { exitScreen } from '@/lib/exitScreen';
import { compareAmounts } from '@/lib/formatCurrency';
import { matchesSearch } from '@/lib/search';
import { normalizeToMonthlyAgorot } from '@/lib/subscriptionUtils';
import { textStart } from '@/lib/textStart';
import { isWarrantyExpired, warrantyMatchesSearch } from '@/lib/warrantyUtils';
import { useCreditsStore } from '@/stores/creditsStore';
import { useSubscriptionsStore } from '@/stores/subscriptionsStore';
import { useWarrantiesStore } from '@/stores/warrantiesStore';
import { CreditStatus, type Credit } from '@/types/creditTypes';
import { SubscriptionStatus, type Subscription } from '@/types/subscriptionTypes';
import { WarrantyStatus, type Warranty } from '@/types/warrantyTypes';

type SortKey = HistorySortKey;
type DateRange = HistoryDateRange;

type ItemType = 'all' | 'credits' | 'warranties' | 'subscriptions';

/** When the item reached the history (newest first is the default order). */
function getWarrantyEndDate(w: Warranty): Date {
  const ended = w.status === WarrantyStatus.CLOSED ? w.closedAt : w.expirationDate;
  return normalizeTimestampOrNow(ended ?? w.updatedAt ?? w.createdAt);
}

function getSubscriptionEndDate(s: Subscription): Date {
  const ended = s.status === SubscriptionStatus.EXPIRED ? s.expiredAt : s.cancelledAt;
  return normalizeTimestampOrNow(ended ?? s.updatedAt ?? s.createdAt);
}

interface FilterState {
  categories: string[];
  dateRange: DateRange;
  type: ItemType;
}

export default function HistoryScreen() {
  const router = useRouter();
  const colors = useAppTheme();
  const { t, i18n } = useTranslation();
  const credits = useCreditsStore((s) => s.credits);
  const warranties = useWarrantiesStore((s) => s.warranties);
  const subscriptions = useSubscriptionsStore((s) => s.subscriptions);

  const DATE_RANGE_OPTIONS: { key: DateRange; label: string }[] = [
    { key: 'thisMonth',   label: t('history.dateRange.thisMonth')   },
    { key: 'last3Months', label: t('history.dateRange.last3Months') },
    { key: 'thisYear',    label: t('history.dateRange.thisYear')    },
    { key: 'allTime',     label: t('history.dateRange.allTime')     },
  ];

  const SORT_OPTIONS: { key: SortKey; label: string }[] = [
    { key: 'redeemedAt', label: t('history.sort.recentlyRedeemed') },
    { key: 'storeName',  label: t('history.sort.storeAZ')          },
    { key: 'amount',     label: t('history.sort.amountHighLow')    },
  ];

  const TYPE_OPTIONS: { key: ItemType; label: string }[] = [
    { key: 'all',           label: t('history.filter.typeAll')           },
    { key: 'credits',       label: t('history.filter.typeCredits')       },
    { key: 'warranties',    label: t('history.filter.typeWarranties')    },
    { key: 'subscriptions', label: t('history.filter.typeSubscriptions') },
  ];

  const [search, setSearch] = useState('');
  const [sortKey, setSortKey] = useState<SortKey>('redeemedAt');
  const [filters, setFilters] = useState<FilterState>({ categories: [], dateRange: 'allTime', type: 'all' });
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [sortOpen, setSortOpen] = useState(false);

  // Redeemed credits
  const redeemedCredits = useMemo(
    () => sortCreditsHistory(
      filterHistoryCredits(credits, search, filters.dateRange, filters.categories)
        .filter((c) => c.status === CreditStatus.REDEEMED),
      sortKey
    ),
    [credits, search, filters, sortKey]
  );

  // Expired credits
  const expiredCredits = useMemo(
    () => sortCreditsHistory(
      filterHistoryCredits(credits, search, filters.dateRange, filters.categories)
        .filter((c) => c.status === CreditStatus.EXPIRED),
      sortKey
    ),
    [credits, search, filters, sortKey]
  );

  // A category filter means "credits of this category": the other types have categories of their own, or none
  const creditsOnly = filters.categories.length > 0;
  // Closed by the user, or expired (see isWarrantyExpired)
  const { closedWarranties, expiredWarranties } = useMemo(() => {
    const ended = warranties
      .filter((w) =>
        (w.status === WarrantyStatus.CLOSED || isWarrantyExpired(w)) &&
        getWarrantyEndDate(w) >= dateRangeStart(filters.dateRange) &&
        warrantyMatchesSearch(w, search, i18n.language)
      )
      .sort((a, b) =>
        // Warranties have no amount, so sorting by amount keeps the default order.
        sortKey === 'storeName'
          ? a.storeName.localeCompare(b.storeName)
          : getWarrantyEndDate(b).getTime() - getWarrantyEndDate(a).getTime()
      );
    return {
      closedWarranties: ended.filter((w) => w.status === WarrantyStatus.CLOSED),
      expiredWarranties: ended.filter((w) => w.status !== WarrantyStatus.CLOSED),
    };
  }, [warranties, search, filters.dateRange, sortKey, i18n.language]);

  // Subscriptions in a terminal state — CANCELLED (user cancelled) or
  // EXPIRED (user declined to renew a manual sub, Story 19.5).
  const { cancelledSubscriptions, expiredSubscriptions } = useMemo(() => {
    const ended = subscriptions
      .filter((s) =>
        s.status !== SubscriptionStatus.ACTIVE &&
        getSubscriptionEndDate(s) >= dateRangeStart(filters.dateRange) &&
        matchesSearch(search, [s.serviceName, s.notes])
      )
      .sort((a, b) => {
        if (sortKey === 'storeName') return a.serviceName.localeCompare(b.serviceName);
        if (sortKey === 'amount') {
          return compareAmounts(
            { amount: normalizeToMonthlyAgorot(a), currency: a.currency },
            { amount: normalizeToMonthlyAgorot(b), currency: b.currency },
          );
        }
        return getSubscriptionEndDate(b).getTime() - getSubscriptionEndDate(a).getTime();
      });
    return {
      cancelledSubscriptions: ended.filter((s) => s.status === SubscriptionStatus.CANCELLED),
      expiredSubscriptions: ended.filter((s) => s.status === SubscriptionStatus.EXPIRED),
    };
  }, [subscriptions, search, filters.dateRange, sortKey]);

  const activeFilterChips = useMemo(() => {
    const chips: { key: string; label: string }[] = [];
    if (filters.type !== 'all') {
      chips.push({ key: 'type', label: TYPE_OPTIONS.find((o) => o.key === filters.type)?.label ?? '' });
    }
    if (filters.dateRange !== 'allTime') {
      chips.push({ key: 'dateRange', label: DATE_RANGE_OPTIONS.find((o) => o.key === filters.dateRange)?.label ?? '' });
    }
    for (const catId of filters.categories) {
      const cat = CATEGORIES.find((c) => c.id === catId);
      if (cat) chips.push({ key: catId, label: t('category.' + catId) });
    }
    return chips;
  }, [filters]);

  function removeFilterChip(key: string) {
    if (key === 'type') setFilters((f) => ({ ...f, type: 'all', categories: [] }));
    else if (key === 'dateRange') setFilters((f) => ({ ...f, dateRange: 'allTime' }));
    else setFilters((f) => ({ ...f, categories: f.categories.filter((c) => c !== key) }));
  }

  function toggleCategory(catId: string) {
    setFilters((f) => ({
      ...f,
      categories: f.categories.includes(catId)
        ? f.categories.filter((c) => c !== catId)
        : [...f.categories, catId],
    }));
  }

  const isShown = (type: ItemType) => (filters.type === 'all' || filters.type === type) && (type === 'credits' || !creditsOnly);

  const open = (feature: 'credit' | 'warranty' | 'subscription', id: string) => router.push(`/${feature}/${id}`);
  const creditCard = (variant: 'redeemed' | 'expired') => (item: Credit) =>
    <CreditCard key={item.id} credit={item} variant={variant} onPress={() => open('credit', item.id)} />;
  const warrantyCard = (variant: 'closed' | 'expired') => (item: Warranty) =>
    <WarrantyCard key={item.id} warranty={item} variant={variant} onPress={() => open('warranty', item.id)} />;
  const subscriptionCard = (variant: 'cancelled' | 'expired') => (item: Subscription) =>
    <SubscriptionCard key={item.id} subscription={item} variant={variant} onPress={() => open('subscription', item.id)} />;

  const sections: { title: string; cards: ReactElement[] }[] = [
    ...(isShown('credits')
      ? [
          { title: t('history.sectionCreditsRedeemed'), cards: redeemedCredits.map(creditCard('redeemed')) },
          { title: t('history.sectionCreditsExpired'), cards: expiredCredits.map(creditCard('expired')) },
        ]
      : []),
    ...(isShown('warranties')
      ? [
          { title: t('history.sectionWarrantiesClosed'), cards: closedWarranties.map(warrantyCard('closed')) },
          { title: t('history.sectionWarrantiesExpired'), cards: expiredWarranties.map(warrantyCard('expired')) },
        ]
      : []),
    ...(isShown('subscriptions')
      ? [
          { title: t('history.sectionSubscriptionsCancelled'), cards: cancelledSubscriptions.map(subscriptionCard('cancelled')) },
          { title: t('history.sectionSubscriptionsExpired'), cards: expiredSubscriptions.map(subscriptionCard('expired')) },
        ]
      : []),
  ].filter((section) => section.cards.length > 0);

  const isFiltered = search.trim() !== '' || activeFilterChips.length > 0;
  const sheetLabel = [styles.sheetLabel, { color: colors.textSecondary }];

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: colors.background }]} edges={['top']}>
      <ScreenHeader
        title={t('history.title')}
        onBack={() => exitScreen('/(tabs)/more')}
        actions={
          <>
            <IconButton
              icon="swap-vertical-outline"
              label={t('common.sort')}
              size={22}
              color={colors.textSecondary}
              onPress={() => setSortOpen(true)}
              aria-haspopup="menu"
              aria-expanded={sortOpen}
            />
            <IconButton
              icon={activeFilterChips.length > 0 ? 'filter' : 'filter-outline'}
              label={t('common.filter')}
              size={22}
              color={activeFilterChips.length > 0 ? colors.primary : colors.textSecondary}
              onPress={() => setFiltersOpen(true)}
            />
          </>
        }
      />
      <SearchBar value={search} onChangeText={setSearch} placeholder={t('history.search')} />

      {activeFilterChips.length > 0 && (
        <View style={styles.activeFilters}>
          {activeFilterChips.map((chip) => (
            <TouchableOpacity
              key={chip.key}
              style={[styles.activeFilter, { backgroundColor: colors.primarySurface }]}
              onPress={() => removeFilterChip(chip.key)}
              accessibilityRole="button"
              accessibilityLabel={t('common.removeFilter', { name: chip.label })}
            >
              <Text style={[styles.activeFilterText, { color: colors.primary }]}>{chip.label}</Text>
              <Ionicons name="close" size={16} color={colors.primary} />
            </TouchableOpacity>
          ))}
        </View>
      )}

      {sections.length === 0 ? (
        isFiltered ? (
          <EmptyState icon="search-outline" title={t('history.noResults')} />
        ) : (
          <EmptyState icon="time-outline" title={t('history.empty.title')} subtitle={t('history.empty.subtitle')} />
        )
      ) : (
        <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          {sections.map(({ title, cards }) => (
            <View key={title}>
              <ListSectionTitle title={title} count={cards.length} />
              {cards}
            </View>
          ))}
        </ScrollView>
      )}

      <BottomSheet visible={filtersOpen} title={t('history.filter.title')} onClose={() => setFiltersOpen(false)}>
        <Text style={sheetLabel}>{t('history.filter.type')}</Text>
        <FilterChips
          wrap
          chips={TYPE_OPTIONS.map(({ key, label }) => ({
            key,
            label,
            isActive: filters.type === key,
            // Categories belong to credits, so choosing another type drops them
            onPress: () => setFilters((f) => ({ ...f, type: key, categories: key === 'credits' ? f.categories : [] })),
          }))}
        />
        <Text style={sheetLabel}>{t('history.filter.dateRange')}</Text>
        <FilterChips
          wrap
          chips={DATE_RANGE_OPTIONS.map(({ key, label }) => ({
            key,
            label,
            isActive: filters.dateRange === key,
            onPress: () => setFilters((f) => ({ ...f, dateRange: key })),
          }))}
        />
        {filters.type === 'credits' && (
          <>
            <Text style={sheetLabel}>{t('history.filter.category')}</Text>
            <FilterChips
              wrap
              chips={CATEGORIES.map(({ id }) => ({
                key: id,
                label: t(`category.${id}`),
                isActive: filters.categories.includes(id),
                onPress: () => toggleCategory(id),
              }))}
            />
          </>
        )}
        <PrimaryButton label={t('history.filter.apply')} onPress={() => setFiltersOpen(false)} style={styles.apply} />
      </BottomSheet>

      {sortOpen && <SortMenu options={SORT_OPTIONS} selected={sortKey} onSelect={setSortKey} onClose={() => setSortOpen(false)} />}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  content: { paddingBottom: 32 },
  activeFilters: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, paddingHorizontal: 16, marginBottom: 4 },
  activeFilter: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 36, paddingHorizontal: 12, borderRadius: 18 },
  activeFilterText: { fontSize: 13, fontWeight: '600' },
  sheetLabel: { fontSize: 13, fontWeight: '600', marginTop: 8, ...textStart },
  apply: { marginTop: 16 },
});
