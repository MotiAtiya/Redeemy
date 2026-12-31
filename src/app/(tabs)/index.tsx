import { useCallback, useMemo, useState, type ComponentProps } from 'react';
import { ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { HDate } from '@hebcal/core';
import { useFocusEffect, useRouter, type Href } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { EmptyState } from '@/components/redeemy/EmptyState';
import { IconButton } from '@/components/redeemy/IconButton';
import { LoadError, useLoadFailed } from '@/components/redeemy/LoadError';
import { ReminderBanner } from '@/components/redeemy/ReminderBanner';
import { AddSheet } from '@/components/redeemy/home/AddSheet';
import { HomeNudge } from '@/components/redeemy/home/HomeNudge';
import { HomeRow } from '@/components/redeemy/home/HomeRow';
import { MonthCalendar } from '@/components/redeemy/home/MonthCalendar';
import { SavingsChip } from '@/components/redeemy/home/SavingsChip';
import { WeekStrip } from '@/components/redeemy/home/WeekStrip';
import { useHomeEntry } from '@/components/redeemy/home/useHomeEntry';
import { useAppTheme } from '@/hooks/useAppTheme';
import { useCanHover } from '@/hooks/useCanHover';
import { useRemindersOn } from '@/hooks/useReminderPermission';
import { useLayoutSize } from '@/hooks/useLayoutSize';
import { formatHebrewDayMonth } from '@/lib/hebrewDate';
import { pickHomeNudge } from '@/lib/homeNudge';
import { buildHomeEntries, buildWeekStrip, groupHomeEntries } from '@/lib/homeTimeline';
import { upcomingReminders } from '@/lib/reminders/upcoming';
import { computeSavings } from '@/lib/savings';
import { textStart } from '@/lib/textStart';
import { useAuthStore } from '@/stores/authStore';
import { useCreditsStore } from '@/stores/creditsStore';
import { useDocumentsStore } from '@/stores/documentsStore';
import { useOccasionsStore } from '@/stores/occasionsStore';
import { useSettingsStore } from '@/stores/settingsStore';
import { useSubscriptionsStore } from '@/stores/subscriptionsStore';
import type { Feature } from '@/stores/syncStore';
import { useWarrantiesStore } from '@/stores/warrantiesStore';
import { ListSkeleton } from '@/components/redeemy/brand/ListSkeleton';

const FEATURES: Feature[] = ['credits', 'subscriptions', 'documents', 'warranties', 'occasions'];

type IconName = ComponentProps<typeof Ionicons>['name'];

/** Offered when a quiet week leaves room, for the first kind the user has none of. */
const SUGGESTIONS: { feature: Feature; icon: IconName; href: Href }[] = [
  { feature: 'documents', icon: 'document-text-outline', href: '/add-document' },
  { feature: 'subscriptions', icon: 'repeat-outline', href: '/add-subscription' },
  { feature: 'occasions', icon: 'gift-outline', href: '/add-occasion' },
  { feature: 'credits', icon: 'pricetag-outline', href: '/add-credit' },
  { feature: 'warranties', icon: 'shield-checkmark-outline', href: '/add-warranty' },
];

/** The home screen: what is coming up across all five lists, nearest first. */
export default function HomeScreen() {
  const colors = useAppTheme();
  const { t, i18n } = useTranslation();
  const router = useRouter();
  const viewOf = useHomeEntry();
  const size = useLayoutSize();
  // The sidebar has the add button and settings; a desktop window has room for a second column
  const hasSidebar = size !== 'phone';
  const twoColumns = size === 'desktop';
  const hoverActions = useCanHover() && size !== 'phone';

  const credits = useCreditsStore((s) => s.credits);
  const subscriptions = useSubscriptionsStore((s) => s.subscriptions);
  const warranties = useWarrantiesStore((s) => s.warranties);
  const documents = useDocumentsStore((s) => s.documents);
  const occasions = useOccasionsStore((s) => s.occasions);
  const userId = useAuthStore((s) => s.currentUser?.uid);
  const isLoading = [
    useCreditsStore((s) => s.isLoading),
    useSubscriptionsStore((s) => s.isLoading),
    useWarrantiesStore((s) => s.isLoading),
    useDocumentsStore((s) => s.isLoading),
    useOccasionsStore((s) => s.isLoading),
  ].some(Boolean);
  const loadFailed = useLoadFailed(FEATURES);

  // "Today" moves on while the app stays open
  const [now, setNow] = useState(() => new Date());
  useFocusEffect(useCallback(() => setNow(new Date()), []));

  const [selectedDay, setSelectedDay] = useState<number | null>(null);
  const [expanded, setExpanded] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);

  // Read by the memo below; any change of a setting may move a reminder
  const settings = useSettingsStore();
  const documentReminders = useMemo(
    () => new Map(upcomingReminders({ documents }, settings, { now }).reverse().map((r) => [r.id, r.date])),
    [documents, settings, now],
  );
  const entries = useMemo(
    () => buildHomeEntries({ credits, subscriptions, warranties, documents, occasions }, now, documentReminders),
    [credits, subscriptions, warranties, documents, occasions, now, documentReminders],
  );
  const sections = useMemo(() => groupHomeEntries(entries), [entries]);
  const strip = useMemo(() => buildWeekStrip(entries, now), [entries, now]);
  // The calendar marks only what the list beside it shows (it keeps a few of the later ones)
  const shown = useMemo(() => sections.flatMap((s) => s.entries), [sections]);
  const savings = useMemo(() => computeSavings(credits, subscriptions, now), [credits, subscriptions, now]);

  const counts: Record<Feature, number> = {
    credits: credits.length,
    subscriptions: subscriptions.length,
    warranties: warranties.length,
    documents: documents.length,
    occasions: occasions.length,
  };
  const hasAnything = FEATURES.some((f) => counts[f] > 0);
  const quietWeek = !sections.some((s) => s.key === 'week');
  // One suggestion at a time: turning reminders on, then what is missing, then a kind not used yet
  const remindersOn = useRemindersOn();
  const [bannerShown, setBannerShown] = useState(false);
  const nudge = useMemo(
    () => (bannerShown ? null : pickHomeNudge({ documents, credits }, userId, settings.dismissedSuggestions, now)),
    [bannerShown, documents, credits, userId, settings.dismissedSuggestions, now],
  );
  const suggestion = nudge || bannerShown ? undefined : SUGGESTIONS.find((s) => counts[s.feature] === 0);

  const hebrew = i18n.language === 'he';
  const dateLine = [
    t('home.dateLine', {
      weekday: t(`home.weekday.${now.getDay()}`),
      day: now.getDate(),
      month: t(`home.month.${now.getMonth()}`),
    }),
    hebrew ? formatHebrewDayMonth(new HDate(now)) : null,
  ].filter(Boolean).join(' · ');

  function renderBody() {
    if (!hasAnything) {
      if (loadFailed) return <LoadError full />;
      if (isLoading) return <ListSkeleton />;
      return (
        <EmptyState
          illustration="home"
          title={t('home.empty.title')}
          subtitle={t('home.empty.subtitle')}
          actionLabel={t('home.empty.action')}
          onAction={() => router.push('/quick-add')}
        />
      );
    }

    return (
      <>
        {loadFailed ? <LoadError /> : <ReminderBanner onVisible={setBannerShown} />}
        {entries.length > 0 && !twoColumns && <WeekStrip days={strip} selected={selectedDay} onSelect={setSelectedDay} />}

        {quietWeek && (
          <View style={[styles.quiet, { backgroundColor: colors.primarySurface }]}>
            <Ionicons name="leaf-outline" size={22} color={colors.primary} />
            <View style={styles.fill}>
              <Text style={[styles.quietTitle, { color: colors.textPrimary }]}>{t('home.quiet.title')}</Text>
              <Text style={[styles.quietBody, { color: colors.textSecondary }]}>{t('home.quiet.body')}</Text>
            </View>
          </View>
        )}

        {nudge && <HomeNudge key={nudge.key} nudge={nudge} />}

        {sections.map((section) => (
          <View key={section.key}>
            <Text style={[styles.sectionTitle, { color: colors.textSecondary }]} accessibilityRole="header">
              {t(`home.section.${section.key}`)}
            </Text>
            {section.entries.map((entry) => (
              <HomeRow
                key={entry.key}
                entry={entry}
                view={viewOf(entry)}
                expanded={expanded === entry.key}
                dimmed={selectedDay !== null && Math.max(entry.days, 0) !== selectedDay}
                onToggle={() => setExpanded((key) => (key === entry.key ? null : entry.key))}
                hoverActions={hoverActions}
              />
            ))}
          </View>
        ))}

        {quietWeek && !twoColumns && renderSuggestion()}

        <Text style={[styles.footer, { color: colors.textTertiary }]}>
          {t(`home.${entries.length > 0 ? 'footer' : 'nothingSoon'}${remindersOn ? '' : 'Off'}`)}
        </Text>
      </>
    );
  }

  function renderSuggestion() {
    return suggestion && (
      <TouchableOpacity
        style={[styles.suggestion, { borderColor: colors.border }]}
        onPress={() => router.push(suggestion.href)}
        accessibilityRole="button"
      >
        <View style={[styles.suggestionIcon, { backgroundColor: colors.primarySurface }]}>
          <Ionicons name={suggestion.icon} size={20} color={colors.primary} />
        </View>
        <View style={styles.fill}>
          <Text style={[styles.suggestionKicker, { color: colors.primary }]}>{t('home.suggest.kicker')}</Text>
          <Text style={[styles.suggestionText, { color: colors.textPrimary }]}>{t(`home.suggest.${suggestion.feature}`)}</Text>
        </View>
      </TouchableOpacity>
    );
  }

  const header = (
    <View style={styles.header}>
      <View style={styles.fill}>
        <Text style={[styles.dateLine, { color: colors.textSecondary }]}>{dateLine}</Text>
        <Text style={[styles.title, { color: colors.textPrimary }]} accessibilityRole="header">{t('home.title')}</Text>
      </View>
      {!hasSidebar && (
        <IconButton
          icon="settings-outline"
          label={t('more.title')}
          size={24}
          color={colors.textSecondary}
          onPress={() => router.push('/settings')}
        />
      )}
    </View>
  );

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: colors.background }]} edges={['top']}>
      <ScrollView contentContainerStyle={[styles.content, twoColumns && styles.wideContent]} showsVerticalScrollIndicator={false}>
        {twoColumns && hasAnything ? (
          <View style={styles.columns}>
            <View style={styles.main}>
              {header}
              {renderBody()}
            </View>
            <View style={styles.side}>
              {entries.length > 0 && (
                <MonthCalendar entries={shown} now={now} selected={selectedDay} onSelect={setSelectedDay} />
              )}
              <SavingsChip savings={savings} />
              {quietWeek && renderSuggestion()}
            </View>
          </View>
        ) : (
          <>
            {header}
            <SavingsChip savings={savings} />
            {renderBody()}
          </>
        )}
      </ScrollView>

      {(hasAnything || !isLoading) && !hasSidebar && (
        <TouchableOpacity
          style={[styles.fab, { backgroundColor: colors.primary }]}
          onPress={() => setAdding(true)}
          accessibilityRole="button"
          accessibilityLabel={t('home.add.title')}
        >
          <Ionicons name="add" size={28} color={colors.onPrimary} />
        </TouchableOpacity>
      )}
      <AddSheet visible={adding} onClose={() => setAdding(false)} />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  content: { flexGrow: 1, paddingBottom: 110 },
  wideContent: { paddingTop: 16, paddingBottom: 40, paddingHorizontal: 16 },
  columns: { flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
  main: { flex: 1, minWidth: 0 },
  side: { width: 340, gap: 16, paddingTop: 12 },
  fill: { flex: 1 },
  header: { flexDirection: 'row', alignItems: 'flex-start', paddingHorizontal: 16, paddingTop: 8, paddingBottom: 10, gap: 8 },
  dateLine: { fontSize: 13, fontWeight: '500', alignSelf: 'flex-start' },
  title: { fontSize: 30, fontWeight: '800', alignSelf: 'flex-start', marginTop: 2 },
  sectionTitle: { fontSize: 13, fontWeight: '700', paddingHorizontal: 20, paddingTop: 14, paddingBottom: 8, alignSelf: 'flex-start' },
  quiet: { flexDirection: 'row', alignItems: 'center', gap: 12, marginHorizontal: 16, marginTop: 4, padding: 14, borderRadius: 16 },
  quietTitle: { fontSize: 16, fontWeight: '700', alignSelf: 'flex-start' },
  quietBody: { fontSize: 13, marginTop: 2, ...textStart },
  suggestion: {
    flexDirection: 'row', alignItems: 'center', gap: 12, marginHorizontal: 16, marginTop: 16, padding: 14,
    borderRadius: 16, borderWidth: 1, borderStyle: 'dashed',
  },
  suggestionIcon: { width: 40, height: 40, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  suggestionKicker: { fontSize: 12, fontWeight: '700', alignSelf: 'flex-start' },
  suggestionText: { fontSize: 14, marginTop: 2, ...textStart },
  footer: { fontSize: 13, textAlign: 'center', paddingHorizontal: 32, paddingTop: 20 },
  fab: {
    position: 'absolute', bottom: 28, end: 20, width: 56, height: 56, borderRadius: 28,
    justifyContent: 'center', alignItems: 'center',
    shadowColor: '#000', shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.2, shadowRadius: 8, elevation: 6,
  },
});
