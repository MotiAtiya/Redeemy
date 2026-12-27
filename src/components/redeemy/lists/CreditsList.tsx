import { useMemo } from 'react';
import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { CreditCard } from '@/components/redeemy/CreditCard';
import { IconButton } from '@/components/redeemy/IconButton';
import { ListScreen } from '@/components/redeemy/ListScreen';
import { ListSummary } from '@/components/redeemy/ListSummary';
import { useAppTheme } from '@/hooks/useAppTheme';
import { useListFilter } from '@/hooks/useListFilter';
import { formatTotalsShort, sumByCurrency } from '@/lib/formatCurrency';
import { filterActiveCredits, sortCreditsHome, type HomeSortKey } from '@/lib/creditUtils';
import { CURRENCY_SYMBOLS } from '@/stores/settingsStore';
import { useCreditsStore } from '@/stores/creditsStore';
import { CreditStatus } from '@/types/creditTypes';
import { useListPane } from '@/components/redeemy/ListPane';
import { useListViewState } from '@/stores/listViewStore';

/** The active credits: the credits tab, and beside a credit on a wide window. */
export function CreditsList() {
  const router = useRouter();
  const colors = useAppTheme();
  const { t } = useTranslation();
  const { open } = useListPane();
  const credits = useCreditsStore((s) => s.credits);
  const isLoading = useCreditsStore((s) => s.isLoading);
  const searchQuery = useCreditsStore((s) => s.searchQuery);
  const setSearchQuery = useCreditsStore((s) => s.setSearchQuery);
  const [sortKey, setSortKey] = useListViewState<HomeSortKey>('credits.sort', 'expiration');

  const active = useMemo(() => credits.filter((c) => c.status === CreditStatus.ACTIVE), [credits]);
  const categories = useMemo(() => [...new Set(active.map((c) => c.category))], [active]);
  const totals = useMemo(() => formatTotalsShort(sumByCurrency(active), CURRENCY_SYMBOLS), [active]);
  const [category, toggleCategory] = useListFilter('credits.category', categories);
  const items = useMemo(
    () => sortCreditsHome(filterActiveCredits(credits, searchQuery, category), sortKey),
    [credits, searchQuery, category, sortKey],
  );

  return (
    <ListScreen
      features={['credits']}
      title={t('credits.title')}
      summary={totals.length > 0 && (
        <ListSummary main={{ amounts: totals, label: t('credits.summary', { count: active.length }) }} />
      )}
      headerAction={
        <IconButton
          icon="storefront-outline"
          label={t('stores.title')}
          size={22}
          color={colors.textSecondary}
          onPress={() => router.push('/stores')}
        />
      }
      sort={{
        options: [
          { key: 'expiration', label: t('credits.sort.expiration') },
          { key: 'amount', label: t('credits.sort.amount') },
          { key: 'storeName', label: t('credits.sort.storeAZ') },
          { key: 'createdAt', label: t('credits.sort.recent') },
        ],
        selected: sortKey,
        onSelect: setSortKey,
      }}
      search={{ value: searchQuery, onChange: setSearchQuery, placeholder: t('credits.search') }}
      filter={{
        values: categories,
        selected: category,
        toggle: toggleCategory,
        labelFor: (id) => t('category.' + id),
        allLabel: t('credits.filter.all'),
      }}
      items={items}
      renderItem={(credit) => <CreditCard credit={credit} onPress={() => open(`/credit/${credit.id}`)} />}
      isLoading={isLoading}
      hasItems={categories.length > 0}
      noResults={t('credits.noResults')}
      empty={{
        illustration: 'credits',
        title: t('credits.empty.title'),
        subtitle: t('credits.empty.subtitle'),
        action: t('credits.empty.action'),
      }}
      onAdd={() => router.push('/add-credit')}
    />
  );
}
