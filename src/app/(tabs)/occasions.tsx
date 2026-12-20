import { useState, useMemo } from 'react';
import {
  View,
  Text,
  FlatList,
  ScrollView,
  TouchableOpacity,
  StyleSheet,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useTranslation } from 'react-i18next';
import { OccasionCard } from '@/components/redeemy/OccasionCard';
import { SearchBar } from '@/components/redeemy/SearchBar';
import { EmptyState } from '@/components/redeemy/EmptyState';
import { useOccasionsStore } from '@/stores/occasionsStore';
import { daysUntilOccasion } from '@/lib/hebrewDate';
import { matchesSearch } from '@/lib/search';
import { useAppTheme } from '@/hooks/useAppTheme';
import { useListFilter } from '@/hooks/useListFilter';
import { type OccasionType } from '@/types/occasionTypes';
import type { AppColors } from '@/constants/colors';
import { normalizeTimestampOrNow } from "@/lib/dateUtils";

type SortKey = 'daysUntil' | 'name' | 'year';

function makeStyles(colors: AppColors) {
  return StyleSheet.create({
    safe: { flex: 1, backgroundColor: colors.background },
    header: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
      paddingHorizontal: 16,
      paddingTop: 8,
      paddingBottom: 12,
    },
    title: { fontSize: 28, fontWeight: '700', color: colors.textPrimary },
    sortMenu: {
      position: 'absolute',
      top: 56,
      right: 16,
      backgroundColor: colors.surfaceElevated,
      borderRadius: 12,
      shadowColor: '#000',
      shadowOffset: { width: 0, height: 4 },
      shadowOpacity: 0.12,
      shadowRadius: 8,
      elevation: 6,
      zIndex: 10,
      minWidth: 160,
      overflow: 'hidden',
    },
    sortOption: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingHorizontal: 16,
      paddingVertical: 12,
    },
    sortOptionActive: { backgroundColor: colors.background },
    sortOptionText: { fontSize: 14, color: colors.textPrimary },
    sortOptionTextActive: { color: colors.primary, fontWeight: '600' },
    filterChips: { paddingHorizontal: 16, paddingBottom: 10, gap: 8 },
    filterChip: {
      paddingVertical: 6,
      paddingHorizontal: 14,
      borderRadius: 16,
      borderWidth: 1,
      borderColor: colors.separator,
      backgroundColor: colors.surface,
      alignSelf: 'flex-start',
    },
    filterChipActive: { backgroundColor: colors.primary, borderColor: colors.primary },
    filterChipText: { fontSize: 13, color: colors.textSecondary },
    filterChipTextActive: { color: '#FFFFFF', fontWeight: '600' },
    list: { flex: 1 },
    listContent: { paddingTop: 4, paddingBottom: 100 },
    listContentEmpty: { flex: 1 },
    fab: {
      position: 'absolute',
      bottom: 28,
      right: 20,
      width: 56,
      height: 56,
      borderRadius: 28,
      backgroundColor: colors.primary,
      justifyContent: 'center',
      alignItems: 'center',
      shadowColor: '#000',
      shadowOffset: { width: 0, height: 4 },
      shadowOpacity: 0.2,
      shadowRadius: 8,
      elevation: 6,
    },
  });
}

const TYPE_FILTERS: OccasionType[] = ['birthday', 'anniversary', 'yahrzeit', 'other'];

export default function OccasionsScreen() {
  const router = useRouter();
  const colors = useAppTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const { t } = useTranslation();

  const SORT_OPTIONS: { key: SortKey; label: string }[] = [
    { key: 'daysUntil', label: t('occasions.sort.daysUntil') },
    { key: 'name',      label: t('occasions.sort.name')      },
    { key: 'year',      label: t('occasions.sort.year')      },
  ];

  const occasions = useOccasionsStore((s) => s.occasions);
  const isLoading = useOccasionsStore((s) => s.isLoading);

  const [searchQuery, setSearchQuery] = useState('');
  const [sortKey, setSortKey] = useState<SortKey>('daysUntil');
  const [showSortMenu, setShowSortMenu] = useState(false);

  const availableTypes = useMemo(
    () => TYPE_FILTERS.filter((type) => occasions.some((o) => o.type === type)),
    [occasions]
  );
  const [selectedType, toggleType] = useListFilter(availableTypes);

  const filteredOccasions = useMemo(() => {
    const list = occasions.filter((o) =>
      (!selectedType || o.type === selectedType) &&
      matchesSearch(searchQuery, [o.name, o.nameNote, o.customLabel])
    );
    const daysUntil = new Map(list.map((o) => [o.id, daysUntilOccasion(o)]));

    return list.sort((a, b) => {
      if (sortKey === 'daysUntil') {
        return daysUntil.get(a.id)! - daysUntil.get(b.id)!;
      }
      if (sortKey === 'name') {
        return a.name.localeCompare(b.name, 'he');
      }
      // year — oldest event first
      return normalizeTimestampOrNow(a.eventDate).getFullYear() - normalizeTimestampOrNow(b.eventDate).getFullYear();
    });
  }, [occasions, searchQuery, selectedType, sortKey]);

  function renderEmpty() {
    if (isLoading) return null;
    if (occasions.length > 0) {
      return (
        <EmptyState
          icon="search-outline"
          iconSize={48}
          title={t('occasions.noResults')}
        />
      );
    }
    return (
      <EmptyState
        icon="heart-outline"
        title={t('occasions.empty.title')}
        subtitle={t('occasions.empty.subtitle')}
        actionLabel={t('occasions.empty.action')}
        onAction={() => router.push('/add-occasion')}
      />
    );
  }

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <View>
        <View style={styles.header}>
          <Text style={styles.title}>{t('occasions.title')}</Text>
          <TouchableOpacity onPress={() => setShowSortMenu((s) => !s)}>
            <Ionicons name="swap-vertical-outline" size={22} color={colors.textSecondary} />
          </TouchableOpacity>
        </View>

        {showSortMenu && (
          <View style={styles.sortMenu}>
            {SORT_OPTIONS.map((opt) => (
              <TouchableOpacity
                key={opt.key}
                style={[styles.sortOption, sortKey === opt.key && styles.sortOptionActive]}
                onPress={() => { setSortKey(opt.key); setShowSortMenu(false); }}
              >
                <Text style={[styles.sortOptionText, sortKey === opt.key && styles.sortOptionTextActive]}>
                  {opt.label}
                </Text>
                {sortKey === opt.key && (
                  <Ionicons name="checkmark" size={16} color={colors.primary} />
                )}
              </TouchableOpacity>
            ))}
          </View>
        )}

        <SearchBar value={searchQuery} onChangeText={setSearchQuery} placeholder={t('occasions.search')} />

        {availableTypes.length > 1 && (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.filterChips}
        >
          {([null, ...availableTypes] as (OccasionType | null)[]).map((type) => {
            const isActive = type === selectedType;
            return (
              <TouchableOpacity
                key={type ?? 'all'}
                style={[styles.filterChip, isActive && styles.filterChipActive]}
                onPress={() => toggleType(type)}
              >
                <Text style={[styles.filterChipText, isActive && styles.filterChipTextActive]}>
                  {type ? t(`occasions.types.${type}`) : t('occasions.filter.all')}
                </Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>
        )}
      </View>

      <FlatList
        style={styles.list}
        contentContainerStyle={[
          styles.listContent,
          filteredOccasions.length === 0 && styles.listContentEmpty,
        ]}
        data={filteredOccasions}
        keyExtractor={(item) => item.id}
        renderItem={({ item }) => (
          <OccasionCard
            occasion={item}
            onPress={() => router.push(`/occasion/${item.id}`)}
          />
        )}
        ListEmptyComponent={renderEmpty}
        showsVerticalScrollIndicator={false}
      />

      <TouchableOpacity
        style={styles.fab}
        onPress={() => router.push('/add-occasion')}
        accessibilityRole="button"
        accessibilityLabel={t('occasions.empty.action')}
      >
        <Ionicons name="add" size={28} color="#FFFFFF" />
      </TouchableOpacity>
    </SafeAreaView>
  );
}
