import { useMemo, useState } from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { Ionicons } from '@expo/vector-icons';
import { IconButton } from '@/components/redeemy/IconButton';
import { ListScreen } from '@/components/redeemy/ListScreen';
import { OccasionCard } from '@/components/redeemy/OccasionCard';
import { PrimaryButton } from '@/components/redeemy/PrimaryButton';
import { listColor } from '@/constants/listColors';
import { OCCASION_TYPES } from '@/constants/occasionTypeIcons';
import { useAppTheme } from '@/hooks/useAppTheme';
import { useListFilter } from '@/hooks/useListFilter';
import { normalizeTimestampOrNow } from '@/lib/dateUtils';
import { daysUntilOccasion } from '@/lib/hebrewDate';
import { matchesSearch } from '@/lib/search';
import { textStart } from '@/lib/textStart';
import { useAuthStore } from '@/stores/authStore';
import { useFamilyStore } from '@/stores/familyStore';
import { useOccasionListsStore } from '@/stores/occasionListsStore';
import { useOccasionsStore } from '@/stores/occasionsStore';
import { useSettingsStore } from '@/stores/settingsStore';
import type { Occasion } from '@/types/occasionTypes';

type SortKey = 'daysUntil' | 'name' | 'year';

/** The chip for occasions that are not in a shared list. */
const HOME = 'home';
/** Enough of one's own occasions to suggest sharing them. */
const NUDGE_FROM = 5;

export default function OccasionsScreen() {
  const router = useRouter();
  const { t } = useTranslation();
  const colors = useAppTheme();
  const occasions = useOccasionsStore((s) => s.occasions);
  const isLoading = useOccasionsStore((s) => s.isLoading);
  const lists = useOccasionListsStore((s) => s.lists);
  const listsLoaded = useOccasionListsStore((s) => s.loaded);
  const uid = useAuthStore((s) => s.currentUser?.uid);
  const inFamily = useFamilyStore((s) => !!s.family);
  const nudgeDismissed = useSettingsStore((s) => s.listNudgeDismissed);
  const [sortKey, setSortKey] = useState<SortKey>('daysUntil');
  const [searchQuery, setSearchQuery] = useState('');

  // With shared lists, the chips choose a list; without, an occasion type
  const byList = lists.length > 0;
  const listById = useMemo(() => new Map(lists.map((list) => [list.id, list])), [lists]);
  const types = useMemo(() => OCCASION_TYPES.filter((type) => occasions.some((o) => o.type === type)), [occasions]);
  const filterValues = useMemo(() => (byList ? [HOME, ...lists.map((list) => list.id)] : types), [byList, lists, types]);
  const [filter, toggleFilter] = useListFilter<string>(filterValues);
  const selectedList = filter && filter !== HOME ? listById.get(filter) : undefined;

  const matchesFilter = (o: Occasion) => {
    if (!filter) return true;
    if (!byList) return o.type === filter;
    return filter === HOME ? !o.listId : o.listId === filter;
  };

  const items = useMemo(() => {
    const list = occasions.filter((o) =>
      matchesFilter(o) &&
      matchesSearch(searchQuery, [o.name, o.nameNote, o.customLabel, t(`occasions.types.${o.type}`), o.notes]));
    const daysUntil = new Map(list.map((o) => [o.id, daysUntilOccasion(o)]));
    const year = (date: unknown) => normalizeTimestampOrNow(date).getFullYear();
    return list.sort((a, b) =>
      sortKey === 'daysUntil' ? daysUntil.get(a.id)! - daysUntil.get(b.id)!
      : sortKey === 'name' ? a.name.localeCompare(b.name, 'he')
      : year(a.eventDate) - year(b.eventDate));
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [occasions, searchQuery, filter, byList, sortKey, t]);

  const ownCount = occasions.filter((o) => !o.listId && o.userId === uid).length;
  const showNudge = listsLoaded && !byList && !nudgeDismissed && ownCount >= NUDGE_FROM;

  const labelFor = (value: string) => {
    if (!byList) return t(`occasions.types.${value}`);
    if (value === HOME) return t(inFamily ? 'occasionLists.home' : 'occasionLists.mine');
    return listById.get(value)?.name ?? '';
  };

  function renderTop() {
    if (selectedList) {
      return (
        <TouchableOpacity
          style={[styles.bar, { backgroundColor: colors.surface }]}
          onPress={() => router.push(`/occasion-lists/${selectedList.id}`)}
          accessibilityRole="button"
        >
          <View style={[styles.dot, { backgroundColor: listColor(selectedList.color) }]} />
          <Text style={[styles.barText, { color: colors.textSecondary }]} numberOfLines={1}>
            {t('occasionLists.memberCount', { count: selectedList.memberIds.length })}
          </Text>
          <Text style={[styles.barAction, { color: colors.primary }]}>{t('occasionLists.manage')}</Text>
        </TouchableOpacity>
      );
    }
    if (showNudge) {
      return (
        <View style={[styles.nudge, { backgroundColor: colors.surface }]}>
          <View style={styles.nudgeRow}>
            <View style={[styles.nudgeIcon, { backgroundColor: colors.primarySurface }]}>
              <Ionicons name="people-outline" size={22} color={colors.primary} />
            </View>
            <View style={styles.nudgeTexts}>
              <Text style={[styles.nudgeTitle, { color: colors.textPrimary }]}>
                {t('occasionLists.nudge.title', { count: ownCount })}
              </Text>
              <Text style={[styles.nudgeBody, { color: colors.textSecondary }]}>{t('occasionLists.nudge.body')}</Text>
            </View>
          </View>
          <View style={styles.nudgeActions}>
            <PrimaryButton
              style={styles.nudgeMain}
              label={t('occasionLists.nudge.action')}
              onPress={() => router.push('/occasion-lists/create')}
            />
            <PrimaryButton
              style={styles.nudgeLater}
              variant="outline"
              label={t('occasionLists.nudge.dismiss')}
              onPress={() => useSettingsStore.getState().setListNudgeDismissed(true)}
            />
          </View>
        </View>
      );
    }
    return null;
  }

  return (
    <ListScreen
      features={['occasions']}
      title={t('occasions.title')}
      headerAction={
        <IconButton
          icon="people-outline"
          label={t('occasionLists.title')}
          size={22}
          color={colors.textSecondary}
          onPress={() => router.push(byList ? '/occasion-lists' : '/occasion-lists/create')}
        />
      }
      top={renderTop()}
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
        values: filterValues,
        selected: filter,
        toggle: toggleFilter,
        labelFor,
        allLabel: t('occasions.filter.all'),
      }}
      items={items}
      renderItem={(occasion) => {
        const list = byList && !filter && occasion.listId ? listById.get(occasion.listId) : undefined;
        return (
          <OccasionCard
            occasion={occasion}
            listTag={list ? { label: list.name, color: listColor(list.color) } : null}
            onPress={() => router.push(`/occasion/${occasion.id}`)}
          />
        );
      }}
      isLoading={isLoading}
      hasItems={occasions.length > 0}
      noResults={t('occasions.noResults')}
      empty={{
        icon: 'heart-outline',
        title: t('occasions.empty.title'),
        subtitle: t('occasions.empty.subtitle'),
        action: t('occasions.empty.action'),
      }}
      onAdd={() => router.push(selectedList ? `/add-occasion?listId=${selectedList.id}` : '/add-occasion')}
    />
  );
}

const styles = StyleSheet.create({
  bar: {
    marginHorizontal: 16,
    marginBottom: 8,
    minHeight: 48,
    borderRadius: 14,
    paddingHorizontal: 14,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  dot: { width: 10, height: 10, borderRadius: 5 },
  barText: { flex: 1, fontSize: 14, ...textStart },
  barAction: { fontSize: 14, fontWeight: '700' },
  nudge: { marginHorizontal: 16, marginBottom: 10, borderRadius: 16, padding: 16, gap: 12 },
  nudgeRow: { flexDirection: 'row', gap: 12, alignItems: 'flex-start' },
  nudgeIcon: { width: 44, height: 44, borderRadius: 22, justifyContent: 'center', alignItems: 'center' },
  nudgeTexts: { flex: 1, gap: 4 },
  nudgeTitle: { fontSize: 16, fontWeight: '700', alignSelf: 'flex-start' },
  nudgeBody: { fontSize: 14, lineHeight: 20, ...textStart },
  nudgeActions: { flexDirection: 'row', gap: 8 },
  nudgeMain: { flex: 1.5 },
  nudgeLater: { flex: 1 },
});
