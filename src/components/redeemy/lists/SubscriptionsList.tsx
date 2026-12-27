import { useMemo } from 'react';
import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { ListScreen } from '@/components/redeemy/ListScreen';
import { ListSummary } from '@/components/redeemy/ListSummary';
import { SubscriptionCard } from '@/components/redeemy/SubscriptionCard';
import { knownSubscriptionCategory } from '@/constants/subscriptionCategories';
import { useListFilter } from '@/hooks/useListFilter';
import { compareAmounts, formatTotalsShort } from '@/lib/formatCurrency';
import { matchesSearch } from '@/lib/search';
import { computeMonthlyTotalByCurrency, computeYearlyTotalByCurrency, daysUntilBilling, normalizeToMonthlyAgorot } from '@/lib/subscriptionUtils';
import { CURRENCY_SYMBOLS } from '@/stores/settingsStore';
import { useSubscriptionsStore } from '@/stores/subscriptionsStore';
import { SubscriptionStatus, type Subscription } from '@/types/subscriptionTypes';
import { useListPane } from '@/components/redeemy/ListPane';
import { useListViewState } from '@/stores/listViewStore';

type SortKey = 'billingDate' | 'serviceAZ' | 'amount' | 'recent';

const COMPARE: Record<SortKey, (a: Subscription, b: Subscription) => number> = {
  // A free subscription is never charged, so it has no date to sort by
  billingDate: (a, b) => Number(a.isFree) - Number(b.isFree) || daysUntilBilling(a) - daysUntilBilling(b),
  serviceAZ: (a, b) => a.serviceName.localeCompare(b.serviceName, 'he'),
  amount: (a, b) =>
    compareAmounts(
      { amount: normalizeToMonthlyAgorot(a), currency: a.currency },
      { amount: normalizeToMonthlyAgorot(b), currency: b.currency },
    ),
  recent: (a, b) => b.createdAt.getTime() - a.createdAt.getTime(),
};

/** The subscriptions: their tab, and beside a subscription on a wide window. */
export function SubscriptionsList() {
  const router = useRouter();
  const { t } = useTranslation();
  const { open } = useListPane();
  const subscriptions = useSubscriptionsStore((s) => s.subscriptions);
  const isLoading = useSubscriptionsStore((s) => s.isLoading);
  const [sortKey, setSortKey] = useListViewState<SortKey>('subscriptions.sort', 'billingDate');
  const [searchQuery, setSearchQuery] = useListViewState('subscriptions.search', '');

  const active = useMemo(() => subscriptions.filter((s) => s.status === SubscriptionStatus.ACTIVE), [subscriptions]);
  const categories = useMemo(() => {
    const ids = [...new Set(active.map((s) => knownSubscriptionCategory(s.category)))];
    return ids.sort((a, b) => Number(a === 'other') - Number(b === 'other'));
  }, [active]);
  const [category, toggleCategory] = useListFilter('subscriptions.category', categories);
  const items = useMemo(
    () => active
      .filter((s) =>
        (!category || knownSubscriptionCategory(s.category) === category) &&
        matchesSearch(searchQuery, [s.serviceName, s.notes]))
      .sort(COMPARE[sortKey]),
    [active, searchQuery, category, sortKey],
  );
  const monthly = useMemo(() => formatTotalsShort(computeMonthlyTotalByCurrency(active), CURRENCY_SYMBOLS), [active]);
  const yearly = useMemo(() => formatTotalsShort(computeYearlyTotalByCurrency(active), CURRENCY_SYMBOLS), [active]);
  const allFree = active.length > 0 && active.every((s) => s.isFree);

  return (
    <ListScreen
      features={['subscriptions']}
      title={t('subscriptions.title')}
      summary={monthly.length > 0
        ? <ListSummary
            main={{ amounts: monthly, label: t('subscriptions.summary.perMonth') }}
            detail={{ amounts: yearly, label: t('subscriptions.summary.perYear') }}
          />
        // Only a trial is not "all free": it has a price, it just isn't charged yet
        : allFree && <ListSummary main={{ amounts: [], label: t('subscriptions.allFree') }} />}
      sort={{
        options: [
          { key: 'billingDate', label: t('subscriptions.sort.billingDate') },
          { key: 'serviceAZ', label: t('subscriptions.sort.serviceAZ') },
          { key: 'amount', label: t('subscriptions.sort.amount') },
          { key: 'recent', label: t('subscriptions.sort.recent') },
        ],
        selected: sortKey,
        onSelect: setSortKey,
      }}
      search={{ value: searchQuery, onChange: setSearchQuery, placeholder: t('subscriptions.search') }}
      filter={{
        values: categories,
        selected: category,
        toggle: toggleCategory,
        labelFor: (id) => t('subscriptions.category.' + id),
        allLabel: t('subscriptions.filter.all'),
      }}
      items={items}
      renderItem={(sub) => <SubscriptionCard subscription={sub} onPress={() => open(`/subscription/${sub.id}`)} />}
      isLoading={isLoading}
      hasItems={active.length > 0}
      noResults={t('subscriptions.noResults')}
      empty={{
        illustration: 'subscriptions',
        title: t('subscriptions.empty.title'),
        subtitle: t('subscriptions.empty.subtitle'),
        action: t('subscriptions.empty.action'),
      }}
      onAdd={() => router.push('/add-subscription')}
    />
  );
}
