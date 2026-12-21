import { useMemo, useState } from 'react';
import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { ListScreen } from '@/components/redeemy/ListScreen';
import { OccasionCard } from '@/components/redeemy/OccasionCard';
import { OCCASION_TYPES } from '@/constants/occasionTypeIcons';
import { useListFilter } from '@/hooks/useListFilter';
import { normalizeTimestampOrNow } from '@/lib/dateUtils';
import { daysUntilOccasion } from '@/lib/hebrewDate';
import { matchesSearch } from '@/lib/search';
import { useOccasionsStore } from '@/stores/occasionsStore';

type SortKey = 'daysUntil' | 'name' | 'year';

export default function OccasionsScreen() {
  const router = useRouter();
  const { t } = useTranslation();
  const occasions = useOccasionsStore((s) => s.occasions);
  const isLoading = useOccasionsStore((s) => s.isLoading);
  const [sortKey, setSortKey] = useState<SortKey>('daysUntil');
  const [searchQuery, setSearchQuery] = useState('');

  const types = useMemo(() => OCCASION_TYPES.filter((type) => occasions.some((o) => o.type === type)), [occasions]);
  const [type, toggleType] = useListFilter(types);
  const items = useMemo(() => {
    const list = occasions.filter((o) =>
      (!type || o.type === type) &&
      matchesSearch(searchQuery, [o.name, o.nameNote, o.customLabel, t(`occasions.types.${o.type}`), o.notes]));
    const daysUntil = new Map(list.map((o) => [o.id, daysUntilOccasion(o)]));
    const year = (date: unknown) => normalizeTimestampOrNow(date).getFullYear();
    return list.sort((a, b) =>
      sortKey === 'daysUntil' ? daysUntil.get(a.id)! - daysUntil.get(b.id)!
      : sortKey === 'name' ? a.name.localeCompare(b.name, 'he')
      : year(a.eventDate) - year(b.eventDate));
  }, [occasions, searchQuery, type, sortKey, t]);

  return (
    <ListScreen
      features={['occasions']}
      title={t('occasions.title')}
      sort={{
        options: [
          { key: 'daysUntil', label: t('occasions.sort.daysUntil') },
          { key: 'name', label: t('occasions.sort.name') },
          { key: 'year', label: t('occasions.sort.year') },
        ],
        selected: sortKey,
        onSelect: setSortKey,
      }}
      search={{ value: searchQuery, onChange: setSearchQuery, placeholder: t('occasions.search') }}
      filter={{
        values: types,
        selected: type,
        toggle: toggleType,
        labelFor: (value) => t(`occasions.types.${value}`),
        allLabel: t('occasions.filter.all'),
      }}
      items={items}
      renderItem={(occasion) => <OccasionCard occasion={occasion} onPress={() => router.push(`/occasion/${occasion.id}`)} />}
      isLoading={isLoading}
      hasItems={occasions.length > 0}
      noResults={t('occasions.noResults')}
      empty={{
        icon: 'heart-outline',
        title: t('occasions.empty.title'),
        subtitle: t('occasions.empty.subtitle'),
        action: t('occasions.empty.action'),
      }}
      onAdd={() => router.push('/add-occasion')}
    />
  );
}
