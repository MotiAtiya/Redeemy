import { useCallback, useState, type ComponentProps } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View, type PressableStateCallbackType } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { router, useGlobalSearchParams, usePathname, type Href } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { useAppTheme } from '@/hooks/useAppTheme';
import { sidebarSection, type SidebarSection } from '@/lib/layout';
import { textStart } from '@/lib/textStart';
import { isWarrantyExpired } from '@/lib/warrantyUtils';
import { useCreditsStore } from '@/stores/creditsStore';
import { useDocumentsStore } from '@/stores/documentsStore';
import { useFamilyStore } from '@/stores/familyStore';
import { useOccasionsStore } from '@/stores/occasionsStore';
import { useSubscriptionsStore } from '@/stores/subscriptionsStore';
import { useWarrantiesStore } from '@/stores/warrantiesStore';
import { CreditStatus } from '@/types/creditTypes';
import { SubscriptionStatus } from '@/types/subscriptionTypes';
import { WarrantyStatus } from '@/types/warrantyTypes';
import { LogoTicket, Wordmark } from './brand/Logo';
import { AddSheet } from './home/AddSheet';
import { SearchDialog, searchShortcutLabel, useSearchShortcut } from './SearchDialog';

type IconName = ComponentProps<typeof Ionicons>['name'];

const ENTRIES: { section: Exclude<SidebarSection, 'settings'>; icon: IconName; href: Href; label: string }[] = [
  { section: 'home', icon: 'home-outline', href: '/(tabs)', label: 'tabs.home' },
  { section: 'credits', icon: 'wallet-outline', href: '/(tabs)/credits', label: 'tabs.credits' },
  { section: 'subscriptions', icon: 'repeat-outline', href: '/(tabs)/subscriptions', label: 'tabs.subscriptions' },
  { section: 'occasions', icon: 'heart-outline', href: '/(tabs)/occasions', label: 'tabs.occasions' },
  { section: 'warranties', icon: 'shield-checkmark-outline', href: '/(tabs)/vault?show=warranties', label: 'tabs.warranties' },
  { section: 'documents', icon: 'document-text-outline', href: '/(tabs)/vault?show=documents', label: 'tabs.documents' },
];

/** react-native-web adds `hovered` to a Pressable's state; React Native's types do not list it. */
type PressState = PressableStateCallbackType & { hovered?: boolean };

/** Goes to a sidebar entry from anywhere: closes the screens opened over the tabs first. */
function go(href: Href) {
  if (router.canDismiss()) router.dismissAll();
  router.navigate(href);
}

function useCounts(): Record<Exclude<SidebarSection, 'home' | 'settings'>, number> {
  return {
    credits: useCreditsStore((s) => s.credits.filter((c) => c.status === CreditStatus.ACTIVE).length),
    subscriptions: useSubscriptionsStore((s) => s.subscriptions.filter((x) => x.status === SubscriptionStatus.ACTIVE).length),
    occasions: useOccasionsStore((s) => s.occasions.length),
    warranties: useWarrantiesStore(
      (s) => s.warranties.filter((w) => w.status === WarrantyStatus.ACTIVE && !isWarrantyExpired(w)).length,
    ),
    documents: useDocumentsStore((s) => s.documents.length),
  };
}

/**
 * The browser's navigation on a wide window, in place of the tab bar: the names
 * and counts on a desktop, a rail of icons (`compact`) on a tablet.
 */
export function AppSidebar({ compact }: { compact: boolean }) {
  const colors = useAppTheme();
  const { t } = useTranslation();
  const pathname = usePathname();
  const { show } = useGlobalSearchParams<{ show?: string }>();
  const current = sidebarSection(pathname, typeof show === 'string' ? show : undefined);
  const counts = useCounts();
  const family = useFamilyStore((s) => s.family);
  const [adding, setAdding] = useState(false);
  const [searching, setSearching] = useState(false);
  useSearchShortcut(useCallback(() => setSearching(true), []));

  function entryStyle(selected: boolean) {
    return ({ hovered, pressed }: PressState) => [
      compact ? styles.railEntry : styles.entry,
      selected
        ? { backgroundColor: colors.primarySurface }
        : (hovered || pressed) && { backgroundColor: colors.neutralSurface },
    ];
  }

  function renderEntry(section: SidebarSection, icon: IconName, label: string, onPress: () => void, count?: number) {
    const selected = current === section;
    const color = selected ? colors.primary : colors.textSecondary;
    return (
      <Pressable
        key={section}
        style={entryStyle(selected)}
        onPress={onPress}
        accessibilityRole="link"
        aria-current={selected ? 'page' : undefined}
        accessibilityLabel={compact ? label : undefined}
      >
        <Ionicons name={selected ? (icon.replace('-outline', '') as IconName) : icon} size={compact ? 24 : 21} color={color} />
        <Text
          style={[compact ? styles.railLabel : styles.label, { color: selected ? colors.primary : colors.textPrimary }, selected && styles.selectedLabel]}
          numberOfLines={1}
        >
          {label}
        </Text>
        {!compact && count !== undefined && count > 0 && (
          <Text style={[styles.count, { color: colors.textSecondary }]}>{count}</Text>
        )}
      </Pressable>
    );
  }

  return (
    <View
      style={[compact ? styles.rail : styles.sidebar, { backgroundColor: colors.surface, borderEndColor: colors.separator }]}
      role="navigation"
    >
      <ScrollView contentContainerStyle={compact ? styles.railContent : styles.content} showsVerticalScrollIndicator={false}>
        <View style={compact ? styles.railBrand : styles.brand}>
          <LogoTicket size={compact ? 40 : 36} holeColor={colors.surface} />
          {!compact && <Wordmark fontSize={22} color={colors.brandRing} />}
        </View>

        <Pressable
          style={({ hovered, pressed }: PressState) => [
            compact ? styles.railAdd : styles.add,
            { backgroundColor: colors.primary, opacity: pressed ? 0.85 : 1 },
            hovered && styles.addHovered,
          ]}
          onPress={() => setAdding(true)}
          accessibilityRole="button"
          accessibilityLabel={t('home.add.title')}
          aria-haspopup="dialog"
        >
          <Ionicons name="add" size={compact ? 26 : 22} color={colors.onPrimary} />
          {!compact && <Text style={[styles.addLabel, { color: colors.onPrimary }]}>{t('sidebar.add')}</Text>}
        </Pressable>

        <Pressable
          style={({ hovered, pressed }: PressState) => [
            compact ? styles.railEntry : styles.search,
            { borderColor: colors.separator, backgroundColor: hovered || pressed ? colors.neutralSurface : colors.background },
            compact && { borderWidth: 0, backgroundColor: hovered || pressed ? colors.neutralSurface : 'transparent' },
          ]}
          onPress={() => setSearching(true)}
          accessibilityRole="button"
          accessibilityLabel={`${t('search.title')} (${searchShortcutLabel()})`}
          aria-haspopup="dialog"
        >
          <Ionicons name="search" size={compact ? 24 : 18} color={colors.textSecondary} />
          {compact ? (
            <Text style={[styles.railLabel, { color: colors.textPrimary }]}>{t('search.title')}</Text>
          ) : (
            <>
              <Text style={[styles.label, { color: colors.textSecondary }]}>{t('search.title')}</Text>
              <Text style={[styles.shortcut, { color: colors.textTertiary, borderColor: colors.separator }]}>{searchShortcutLabel()}</Text>
            </>
          )}
        </Pressable>

        <View style={styles.entries}>
          {ENTRIES.map((entry) => renderEntry(
            entry.section,
            entry.icon,
            t(entry.label),
            () => go(entry.href),
            entry.section === 'home' ? undefined : counts[entry.section],
          ))}
        </View>

        <View style={styles.fill} />

        <View style={[styles.bottom, { borderTopColor: colors.separator }]}>
          {renderEntry('settings', 'settings-outline', t('more.title'), () => router.push('/settings'))}
          {!compact && family && (
            <View style={styles.family}>
              <View style={[styles.familyAvatar, { backgroundColor: colors.primarySurface }]}>
                <Ionicons name="people" size={18} color={colors.primary} />
              </View>
              <View style={styles.fill}>
                <Text style={[styles.familyName, { color: colors.textPrimary }]} numberOfLines={1}>{family.name}</Text>
                <Text style={[styles.familyCount, { color: colors.textSecondary }]}>
                  {t('sidebar.members', { count: Object.keys(family.members ?? {}).length || 1 })}
                </Text>
              </View>
            </View>
          )}
        </View>
      </ScrollView>
      <AddSheet visible={adding} onClose={() => setAdding(false)} />
      <SearchDialog visible={searching} onClose={() => setSearching(false)} />
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  sidebar: { width: 248, borderEndWidth: 1 },
  rail: { width: 92, borderEndWidth: 1 },
  content: { flexGrow: 1, paddingHorizontal: 14, paddingTop: 20, paddingBottom: 14 },
  railContent: { flexGrow: 1, alignItems: 'center', paddingHorizontal: 8, paddingTop: 18, paddingBottom: 12 },
  brand: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 8, paddingBottom: 20 },
  railBrand: { paddingBottom: 16 },
  add: {
    height: 46, borderRadius: 12, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, marginBottom: 14,
    shadowColor: '#1F4D42', shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.22, shadowRadius: 12,
  },
  railAdd: {
    width: 52, height: 52, borderRadius: 16, alignItems: 'center', justifyContent: 'center', marginBottom: 14,
    shadowColor: '#1F4D42', shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.22, shadowRadius: 12,
  },
  addHovered: { shadowOpacity: 0.34 },
  addLabel: { fontSize: 15, fontWeight: '700' },
  search: {
    height: 40, borderRadius: 10, borderWidth: 1, paddingHorizontal: 12, marginBottom: 12,
    flexDirection: 'row', alignItems: 'center', gap: 10,
  },
  shortcut: { fontSize: 11, borderWidth: 1, borderRadius: 6, paddingHorizontal: 5, paddingVertical: 1 },
  entries: { gap: 2, alignSelf: 'stretch' },
  entry: { minHeight: 44, borderRadius: 10, paddingHorizontal: 12, flexDirection: 'row', alignItems: 'center', gap: 12 },
  railEntry: { minHeight: 60, borderRadius: 12, paddingVertical: 6, alignItems: 'center', justifyContent: 'center', gap: 3 },
  label: { flex: 1, fontSize: 15, ...textStart },
  railLabel: { fontSize: 11, textAlign: 'center' },
  selectedLabel: { fontWeight: '700' },
  count: { fontSize: 12, fontVariant: ['tabular-nums'] },
  bottom: { borderTopWidth: 1, paddingTop: 10, gap: 6, alignSelf: 'stretch' },
  family: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 10, paddingTop: 6 },
  familyAvatar: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  familyName: { fontSize: 14, fontWeight: '700', alignSelf: 'flex-start' },
  familyCount: { fontSize: 13, alignSelf: 'flex-start' },
});
