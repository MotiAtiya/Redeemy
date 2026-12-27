import { useMemo, type ReactNode } from 'react';
import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { ListScreen } from '@/components/redeemy/ListScreen';
import { WarrantyCard } from '@/components/redeemy/WarrantyCard';
import { getWarrantyProductLabel } from '@/data/warrantyProductTypes';
import { useListFilter } from '@/hooks/useListFilter';
import { getWarrantyDisplayName, isWarrantyExpired, warrantyMatchesSearch } from '@/lib/warrantyUtils';
import { useWarrantiesStore } from '@/stores/warrantiesStore';
import { WarrantyStatus, type Warranty } from '@/types/warrantyTypes';
import { useListPane } from '@/components/redeemy/ListPane';
import { useListViewState } from '@/stores/listViewStore';

type SortKey = 'expiry' | 'productName' | 'storeName' | 'recent';

function compare(a: Warranty, b: Warranty, sortKey: SortKey, language: string | undefined): number {
  const locale = language?.startsWith('en') ? 'en' : 'he';
  switch (sortKey) {
    case 'expiry': {
      const end = (w: Warranty) => (w.noExpiry || !w.expirationDate ? Number.MAX_VALUE : w.expirationDate.getTime());
      return end(a) - end(b);
    }
    case 'productName':
      return getWarrantyDisplayName(a, language).localeCompare(getWarrantyDisplayName(b, language), locale);
    case 'storeName':
      return a.storeName.localeCompare(b.storeName, locale);
    case 'recent':
      return b.createdAt.getTime() - a.createdAt.getTime();
  }
}

/** Warranties in the vault. `top` sits under the title (the vault's switch). */
export function WarrantiesList({ title, top }: { title?: string; top?: ReactNode }) {
  const router = useRouter();
  const { t, i18n: { language } } = useTranslation();
  const { open } = useListPane();
  const warranties = useWarrantiesStore((s) => s.warranties);
  const isLoading = useWarrantiesStore((s) => s.isLoading);
  const [sortKey, setSortKey] = useListViewState<SortKey>('warranties.sort', 'expiry');
  const [searchQuery, setSearchQuery] = useListViewState('warranties.search', '');

  const active = useMemo(
    () => warranties.filter((w) => w.status === WarrantyStatus.ACTIVE && !isWarrantyExpired(w)),
    [warranties],
  );
  const productTypes = useMemo(
    () => [...new Set(active.map((w) => w.productType).filter((type) => !!type) as string[])],
    [active],
  );
  const [productType, toggleProductType] = useListFilter('warranties.productType', productTypes);
  const items = useMemo(
    () => active
      .filter((w) => (!productType || w.productType === productType) && warrantyMatchesSearch(w, searchQuery, language))
      .sort((a, b) => compare(a, b, sortKey, language)),
    [active, searchQuery, productType, sortKey, language],
  );

  return (
    <ListScreen
      features={['warranties']}
      title={title ?? t('warranties.title')}
      top={top}
      sort={{
        options: [
          { key: 'expiry', label: t('warranties.sort.expiry') },
          { key: 'productName', label: t('warranties.sort.productName') },
          { key: 'storeName', label: t('warranties.sort.storeName') },
          { key: 'recent', label: t('warranties.sort.recent') },
        ],
        selected: sortKey,
        onSelect: setSortKey,
      }}
      search={{ value: searchQuery, onChange: setSearchQuery, placeholder: t('warranties.search') }}
      filter={{
        values: productTypes,
        selected: productType,
        toggle: toggleProductType,
        labelFor: (type) => getWarrantyProductLabel(type, language) || type,
        allLabel: t('warranties.filter.all'),
      }}
      items={items}
      renderItem={(warranty) => <WarrantyCard warranty={warranty} onPress={() => open(`/warranty/${warranty.id}`)} />}
      isLoading={isLoading}
      hasItems={active.length > 0}
      noResults={t('warranties.noResults')}
      empty={{
        illustration: 'warranties',
        title: t('warranties.empty.title'),
        subtitle: t('warranties.empty.subtitle'),
        action: t('warranties.empty.action'),
      }}
      onAdd={() => router.push('/add-warranty')}
    />
  );
}
