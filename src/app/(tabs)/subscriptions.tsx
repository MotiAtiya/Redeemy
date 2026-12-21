import { useMemo, useState } from 'react';
import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { ListScreen } from '@/components/redeemy/ListScreen';
import { SubscriptionCard } from '@/components/redeemy/SubscriptionCard';
import { knownSubscriptionCategory } from '@/constants/subscriptionCategories';
import { useListFilter } from '@/hooks/useListFilter';
import { compareAmounts, formatMultiCurrencyTotal } from '@/lib/formatCurrency';
import { matchesSearch } from '@/lib/search';
import { computeMonthlyTotalByCurrency, computeYearlyTotalByCurrency, daysUntilBilling, normalizeToMonthlyAgorot } from '@/lib/subscriptionUtils';
import { CURRENCY_SYMBOLS } from '@/stores/settingsStore';
import { useSubscriptionsStore } from '@/stores/subscriptionsStore';
import { SubscriptionStatus, type Subscription } from '@/types/subscriptionTypes';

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

export default function SubscriptionsScreen() {
  const router = useRouter();
  const { t } = useTranslation();
  const subscriptions = useSubscriptionsStore((s) => s.subscriptions);
  const isLoading = useSubscriptionsStore((s) => s.isLoading);
  const [sortKey, setSortKey] = useState<SortKey>('billingDate');
  const [searchQuery, setSearchQuery] = useState('');

  const active = useMemo(() => subscriptions.filter((s) => s.status === SubscriptionStatus.ACTIVE), [subscriptions]);
  const categories = useMemo(() => {
    const ids = [...new Set(active.map((s) => knownSubscriptionCategory(s.category)))];
    return ids.sort((a, b) => Number(a === 'other') - Number(b === 'other'));
  }, [active]);
  const [category, toggleCategory] = useListFilter(categories);
  const items = useMemo(
    () => active
      .filter((s) =>
        (!category || knownSubscriptionCategory(s.category) === category) &&
        matchesSearch(searchQuery, [s.serviceName, s.notes]))
      .sort(COMPARE[sortKey]),
    [active, searchQuery, category, sortKey],
  );
  const total = useMemo(() => formatMultiCurrencyTotal(computeMonthlyTotalByCurrency(active), CURRENCY_SYMBOLS), [active]);
  const yearly = useMemo(() => formatMultiCurrencyTotal(computeYearlyTotalByCurrency(active), CURRENCY_SYMBOLS), [active]);

  return (
    <ListScreen
      features={['subscriptions']}
      title={t('subscriptions.title')}
      subtitle={active.length === 0
        ? undefined
        : total ? t('subscriptions.totals', { monthly: total, yearly }) : t('subscriptions.allFree')}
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
      renderItem={(sub) => <SubscriptionCard subscription={sub} onPress={() => router.push(`/subscription/${sub.id}`)} />}
      isLoading={isLoading}
      hasItems={active.length > 0}
      noResults={t('subscriptions.noResults')}
      empty={{
        icon: 'repeat-outline',
        title: t('subscriptions.empty.title'),
        subtitle: t('subscriptions.empty.subtitle'),
        action: t('subscriptions.empty.action'),
      }}
      onAdd={() => router.push('/add-subscription')}
    />
  );
}
