import { useState, type ComponentProps, type ReactElement, type ReactNode } from 'react';
import { ActivityIndicator, FlatList, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useTranslation } from 'react-i18next';
import { useAppTheme } from '@/hooks/useAppTheme';
import { EmptyState } from './EmptyState';
import { FilterChips } from './FilterChips';
import { IconButton } from './IconButton';
import { LoadError, useLoadFailed } from './LoadError';
import { ReminderBanner } from './ReminderBanner';
import { SearchBar } from './SearchBar';
import { SortMenu, type SortOption } from './SortMenu';
import type { Feature } from '@/stores/syncStore';

/** From useListFilter. Shown only when there is something to choose between. */
export interface ListFilter<F extends string> {
  values: readonly F[];
  selected: F | null;
  toggle: (value: F | null) => void;
  labelFor: (value: F) => string;
  allLabel: string;
}

interface Props<T extends { id: string }, K extends string, F extends string, G extends string> {
  title: string;
  /** The lists shown here, to say when one could not be loaded. */
  features: readonly Feature[];
  subtitle?: string;
  /** Extra icon button beside the sort icon. */
  headerAction?: ReactNode;
  /** Shown under the title, also while the list is empty (the vault's switch). */
  top?: ReactNode;
  sort: { options: SortOption<K>[]; selected: K; onSelect: (key: K) => void };
  search: { value: string; onChange: (text: string) => void; placeholder: string };
  filter: ListFilter<F>;
  /** A second row of chips under the first; both apply together. */
  secondFilter?: ListFilter<G>;
  items: T[];
  renderItem: (item: T) => ReactElement;
  isLoading: boolean;
  /** Whether the list has anything before search and filter. */
  hasItems: boolean;
  noResults: string;
  empty: { icon: ComponentProps<typeof Ionicons>['name']; title: string; subtitle: string; action: string };
  onAdd: () => void;
}

/** The list screen behind the feature tabs (and both halves of the vault). */
export function ListScreen<T extends { id: string }, K extends string, F extends string, G extends string = never>({
  title, features, subtitle, headerAction, top, sort, search, filter, secondFilter, items, renderItem, isLoading, hasItems, noResults, empty, onAdd,
}: Props<T, K, F, G>) {
  const colors = useAppTheme();
  const { t } = useTranslation();
  const [sortOpen, setSortOpen] = useState(false);
  const loadFailed = useLoadFailed(features);

  function renderEmpty() {
    if (hasItems) return <EmptyState icon="search-outline" title={noResults} />;
    // Not "nothing here yet": the list may have items that did not arrive
    if (loadFailed) return <LoadError full />;
    if (isLoading) return <ActivityIndicator style={styles.loading} color={colors.primary} />;
    return (
      <EmptyState icon={empty.icon} title={empty.title} subtitle={empty.subtitle} actionLabel={empty.action} onAction={onAdd} />
    );
  }

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: colors.background }]} edges={['top']}>
      <View style={styles.header}>
        <Text style={[styles.title, { color: colors.textPrimary }]} accessibilityRole="header">{title}</Text>
        <View style={styles.actions}>
          {headerAction}
          {hasItems && (
            <IconButton
              icon="swap-vertical-outline"
              label={t('common.sort')}
              size={22}
              color={colors.textSecondary}
              onPress={() => setSortOpen(true)}
              aria-haspopup="menu"
              aria-expanded={sortOpen}
            />
          )}
        </View>
      </View>
      {!!subtitle && <Text style={[styles.subtitle, { color: colors.primary }]}>{subtitle}</Text>}
      {top}
      {hasItems && (
        <>
          {loadFailed ? <LoadError /> : <ReminderBanner />}
          <SearchBar value={search.value} onChangeText={search.onChange} placeholder={search.placeholder} />
          <FilterRow filter={filter} />
          {secondFilter && <FilterRow filter={secondFilter} />}
        </>
      )}

      <FlatList
        style={styles.list}
        contentContainerStyle={[styles.listContent, items.length === 0 && styles.listContentEmpty]}
        data={items}
        keyExtractor={(item) => item.id}
        renderItem={({ item }) => renderItem(item)}
        ListEmptyComponent={renderEmpty}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      />

      {hasItems && (
        <TouchableOpacity
          style={[styles.fab, { backgroundColor: colors.primary }]}
          onPress={onAdd}
          accessibilityRole="button"
          accessibilityLabel={empty.action}
        >
          <Ionicons name="add" size={28} color={colors.onPrimary} />
        </TouchableOpacity>
      )}
      {sortOpen && <SortMenu {...sort} onClose={() => setSortOpen(false)} />}
    </SafeAreaView>
  );
}

function FilterRow<F extends string>({ filter }: { filter: ListFilter<F> }) {
  if (filter.values.length < 2) return null;
  return (
    <FilterChips
      chips={[
        { key: 'all', label: filter.allLabel, isActive: filter.selected === null, onPress: () => filter.toggle(null) },
        ...filter.values.map((value) => ({
          key: value,
          label: filter.labelFor(value),
          isActive: value === filter.selected,
          onPress: () => filter.toggle(value),
        })),
      ]}
    />
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingTop: 8,
    paddingBottom: 8,
  },
  title: { fontSize: 28, fontWeight: '700' },
  actions: { flexDirection: 'row', gap: 24, alignItems: 'center' },
  subtitle: { fontSize: 18, fontWeight: '600', paddingHorizontal: 16, marginTop: -6, marginBottom: 10, alignSelf: 'flex-start' },
  loading: { flex: 1 },
  list: { flex: 1 },
  listContent: { paddingTop: 4, paddingBottom: 100 },
  listContentEmpty: { flex: 1 },
  fab: {
    position: 'absolute',
    bottom: 28,
    end: 20,
    width: 56,
    height: 56,
    borderRadius: 28,
    justifyContent: 'center',
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.2,
    shadowRadius: 8,
    elevation: 6,
  },
});
