import { I18nManager, TouchableOpacity } from 'react-native';
import type { TFunction } from 'i18next';
import { HDate } from '@hebcal/core';
import { Ionicons } from '@expo/vector-icons';
import { useTranslation } from 'react-i18next';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { DetailCard, DetailRow } from '@/components/redeemy/DetailRow';
import { DetailScreen } from '@/components/redeemy/DetailScreen';
import { HeroCard } from '@/components/redeemy/HeroCard';
import { ListDot } from '@/components/redeemy/ListColorPicker';
import { MissingItem } from '@/components/redeemy/MissingItem';
import { NotesRow } from '@/components/redeemy/NotesRow';
import { OCCASION_TYPE_ICONS } from '@/constants/occasionTypeIcons';
import { normalizeTimestampOrNow } from '@/lib/dateUtils';
import { deleteOccasion } from '@/lib/firestoreOccasions';
import { formatDate } from '@/lib/formatDate';
import {
  daysUntilOccasion,
  dependsOnAdarCustom,
  formatHebrewDayMonth,
  formatOccasionHebrewDate,
  getNextOccasionDate,
  getOccasionYears,
  getOriginalHebrewDate,
} from '@/lib/hebrewDate';
import { reminderLevelOf } from '@/lib/occasionLists';
import { getOccasionTitle } from '@/lib/occasionTitle';
import { occasionReminderTimes, type OccasionReminderTime } from '@/lib/reminders/occasionReminderTimes';
import { formatTimeUntil } from '@/lib/timeLeft';
import { occasionTone } from '@/lib/urgency';
import { useAppTheme } from '@/hooks/useAppTheme';
import { useAuthStore } from '@/stores/authStore';
import { useOccasionList } from '@/stores/occasionListsStore';
import { useOccasionsStore } from '@/stores/occasionsStore';
import { useSettingsStore } from '@/stores/settingsStore';

const PERIODS: Record<number, string> = { 1: '1day', 3: '3days', 7: '1week', 14: '2weeks', 30: '1month' };

/** "שבוע לפני, ביום עצמו" */
function describeReminders(times: OccasionReminderTime[], t: TFunction): string {
  if (times.length === 0) return t('occasion.detail.reminderTimes.none');
  return times
    .map((time) => {
      if (time.kind !== 'before') return t(`occasion.detail.reminderTimes.${time.kind}`);
      const period = PERIODS[time.days];
      return period
        ? t('occasion.detail.reminderTimes.before', { period: t(`reminder.${period}`).toLowerCase() })
        : t('occasion.detail.reminderTimes.beforeDays', { count: time.days });
    })
    .join(', ');
}

export default function OccasionDetailScreen() {
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { t } = useTranslation();
  const colors = useAppTheme();
  const dateFormat = useSettingsStore((s) => s.dateFormat);
  const notificationsEnabled = useSettingsStore((s) => s.notificationsEnabled);
  const occasionEarlyReminderDays = useSettingsStore((s) => s.occasionEarlyReminderDays);
  const occasionOnDayAlert = useSettingsStore((s) => s.occasionOnDayAlert);
  const userId = useAuthStore((s) => s.currentUser?.uid);
  const occasion = useOccasionsStore((s) => s.occasions.find((o) => o.id === id));
  const list = useOccasionList(occasion?.listId);

  if (!occasion) return <MissingItem feature="occasions" message={t('occasion.notFound')} />;

  const title = getOccasionTitle(occasion, t);
  const years = getOccasionYears(occasion);
  const days = daysUntilOccasion(occasion);
  const showsAdarCustom = occasion.useHebrewDate && dependsOnAdarCustom(occasion.type, getOriginalHebrewDate(occasion));
  const next = getNextOccasionDate(occasion);
  // The Hebrew date moves in the Gregorian calendar, so the next time shows both
  const nextText = occasion.useHebrewDate
    ? t('occasion.detail.nextHebrew', { hebrew: formatHebrewDayMonth(new HDate(next)), date: formatDate(next, dateFormat) })
    : formatDate(next, dateFormat);
  const eventDate = formatDate(normalizeTimestampOrNow(occasion.eventDate), dateFormat);
  // Shown only when it changed the date: when the date was carried from the other calendar
  const gregorianText = occasion.afterSunset ? t('occasion.detail.evening', { date: eventDate }) : eventDate;
  const reminders = notificationsEnabled
    ? describeReminders(
      occasionReminderTimes(
        occasion,
        { occasionEarlyReminderDays, occasionOnDayAlert },
        list && userId ? reminderLevelOf(list.members, userId) : 'all',
      ),
      t,
    )
    : t('occasion.detail.reminderTimes.off');
  // A shared list has its own reminder choice, on the list's screen
  const openReminders = () => (list ? router.push(`/occasion-lists/${list.id}`) : router.push('/notification-settings'));

  return (
    <DetailScreen
      feature="occasions"
      kind="occasion"
      item={occasion}
      onEdit={() => router.push(`/add-occasion?occasionId=${occasion.id}`)}
      deletion={{
        // In a shared list it goes for everyone
        message: list
          ? t('occasion.delete.listMessage', { name: title, list: list.name })
          : t('occasion.delete.message', { name: title }),
        removeFromStore: () => useOccasionsStore.getState().removeOccasion(occasion.id),
        deleteFromServer: () => deleteOccasion(occasion.id),
      }}
    >
      <HeroCard
        icon={OCCASION_TYPE_ICONS[occasion.type]}
        main={title}
        detail={years > 0 ? t('occasions.yearsCount', { count: years }) : undefined}
        badge={{ text: days === 0 ? t('occasions.today') : formatTimeUntil(days, t, { capitalize: true }), tone: occasionTone(days) }}
      />
      <DetailCard>
        {days > 0 && <DetailRow icon="calendar-outline" label={t('occasion.detail.next')} value={nextText} />}
        <DetailRow
          icon={occasion.useHebrewDate ? 'star-outline' : 'calendar-clear-outline'}
          label={t('occasion.detail.marking')}
          value={t(`occasion.detail.markingValue.${occasion.useHebrewDate ? 'hebrew' : 'gregorian'}`)}
        />
        {/* The date it is marked by comes first */}
        {occasion.useHebrewDate && (
          <DetailRow icon="star-outline" label={t('occasion.detail.hebrewDate')} value={formatOccasionHebrewDate(occasion)} />
        )}
        <DetailRow icon="calendar-outline" label={t('occasion.detail.gregorianDate')} value={gregorianText} />
        {/* Marked by the Gregorian date but typed in Hebrew (the evening is known only then): its Hebrew date is exact too */}
        {!occasion.useHebrewDate && occasion.afterSunset && (
          <DetailRow icon="star-outline" label={t('occasion.detail.hebrewDate')} value={formatOccasionHebrewDate(occasion)} />
        )}
        {showsAdarCustom && (
          <DetailRow
            icon="moon-outline"
            label={t('occasion.detail.leapYear')}
            value={t(`occasions.adar.${occasion.adarCustom ?? 'both'}`)}
          />
        )}
        {list && (
          <TouchableOpacity
            onPress={() => router.push(`/occasion-lists/${list.id}`)}
            accessibilityRole="link"
            accessibilityLabel={`${t('occasion.detail.list')}: ${list.name}`}
          >
            <DetailRow
              icon="people-outline"
              label={t('occasion.detail.list')}
              value={list.name}
              action={<ListDot color={list.color} size={12} />}
            />
          </TouchableOpacity>
        )}
        <TouchableOpacity
          onPress={openReminders}
          accessibilityRole="link"
          accessibilityLabel={`${t('occasion.detail.reminders')}: ${reminders}`}
        >
          <DetailRow
            icon="notifications-outline"
            label={t('occasion.detail.reminders')}
            value={reminders}
            action={<Ionicons name={I18nManager.isRTL ? 'chevron-back' : 'chevron-forward'} size={18} color={colors.textTertiary} />}
          />
        </TouchableOpacity>
        {!!occasion.notes && <NotesRow label={t('occasion.detail.notes')} notes={occasion.notes} />}
      </DetailCard>
    </DetailScreen>
  );
}
