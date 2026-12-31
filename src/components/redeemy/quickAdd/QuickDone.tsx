import { useMemo, useState } from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTranslation } from 'react-i18next';
import { useAppTheme } from '@/hooks/useAppTheme';
import { useReminderPermission } from '@/hooks/useReminderPermission';
import { hasDayPassed, normalizeTimestamp } from '@/lib/dateUtils';
import { getDocumentTypeLabel } from '@/lib/documentUtils';
import { formatDate } from '@/lib/formatDate';
import { formatHebrewDayMonth, getOriginalHebrewDate } from '@/lib/hebrewDate';
import { formatGregorianDayMonth, getOccasionTitle } from '@/lib/occasionTitle';
import { providerLabel, quickIcon, quickMissing, type QuickAnswer, type QuickItem } from '@/lib/quickStart';
import { occasionReminderTimes } from '@/lib/reminders/occasionReminderTimes';
import { getReminderSettings } from '@/lib/reminders/reminderSettings';
import { upcomingReminders } from '@/lib/reminders/upcoming';
import { isolate, textStart } from '@/lib/textStart';
import { useSettingsStore } from '@/stores/settingsStore';
import { MissingDateSheet } from '../MissingDateSheet';
import { ReminderAsk } from './ReminderAsk';
import { ReminderTicket } from './ReminderTicket';
import { StepLayout } from './StepLayout';
import { useSavedItems, type Saved, type SavedItem } from './useSavedItems';
import { useQuickNames } from './useQuickNames';

interface Props {
  firstTime: boolean;
  items: QuickItem[];
  answers: Record<string, QuickAnswer>;
  /** What was saved, by quick item id. */
  saved: Record<string, Saved>;
  /** Goes back to fill in one that could not be saved. */
  onComplete: (id: string) => void;
  onFinish: () => void;
}

interface Row {
  id: string;
  title: string;
  note: string;
  /** Something is missing: said in amber, with a button. */
  action?: { label: string; onPress: () => void };
}

/** What was saved and when each will be reminded of, the first one as a ticket. Then the one thing left: turning reminders on. */
export function QuickDone({ firstTime, items, answers, saved, onComplete, onFinish }: Props) {
  const colors = useAppTheme();
  const { t, i18n } = useTranslation();
  const { itemName } = useQuickNames();
  const dateFormat = useSettingsStore((s) => s.dateFormat);
  const reminders = useReminderPermission();
  const [dating, setDating] = useState<SavedItem | null>(null);
  const { itemOf, lists } = useSavedItems(saved);
  const upcoming = useMemo(() => upcomingReminders(lists, getReminderSettings(), { evenIfOff: true }), [lists]);

  function note({ kind, item }: SavedItem): string {
    const next = upcoming.find((r) => r.kind === kind && r.id === item.id);
    const day = (value: Date) => formatDate(value, dateFormat);
    switch (kind) {
      case 'subscription':
        return next ? t('quickAdd.done.review', { month: t(`home.month.${next.date.getMonth()}`) }) : '';
      case 'occasion': {
        const date = normalizeTimestamp(item.eventDate)!;
        const when = item.useHebrewDate
          ? formatHebrewDayMonth(getOriginalHebrewDate({ ...item, eventDate: date }))
          : formatGregorianDayMonth(date, t);
        // By the user's settings: on the day itself, only some days before, or not at all
        const times = occasionReminderTimes(item, getReminderSettings()).map((time) => time.kind);
        if (times.includes('start')) return t('quickAdd.done.yearlyEvening', { date: when });
        if (times.includes('day')) return t('quickAdd.done.yearly', { date: when });
        return next ? t('quickAdd.done.remindOn', { date: day(next.date) }) : t('quickAdd.done.onDate', { date: when });
      }
      default: {
        if (next) return t('quickAdd.done.remindOn', { date: day(next.date) });
        const end = kind === 'document' && item.noExpiry ? undefined : normalizeTimestamp(item.expirationDate);
        if (!end) return t('badge.noExpiry');
        return hasDayPassed(end) ? t('quickAdd.done.expired') : t('photoViewer.validUntil', { date: day(end) });
      }
    }
  }

  function title({ kind, item }: SavedItem, quick: QuickItem): string {
    switch (kind) {
      case 'document': return [getDocumentTypeLabel(item, t), item.ownerName].filter(Boolean).join(', ');
      case 'credit': return t('quickAdd.done.credit', { name: isolate(item.storeName) });
      // A phone line is saved under its provider's name alone
      case 'subscription': {
        const provider = quick.kind === 'group' ? quick.group.providers[answers[quick.id].provider ?? 0] : null;
        return provider ? `${itemName(quick)}, ${providerLabel(provider, i18n.language)}` : item.serviceName;
      }
      case 'occasion': return getOccasionTitle(item, t);
    }
  }

  const rows: Row[] = items.map((quick) => {
    const entry = itemOf(quick.id);
    // Saved, but the list has not brought it yet
    if (!entry && saved[quick.id]) return { id: quick.id, title: itemName(quick), note: '' };
    if (!entry) {
      const missing = quickMissing(quick, answers[quick.id]);
      return {
        id: quick.id,
        title: itemName(quick),
        note: t(`quickAdd.done.notSaved.${missing ?? 'failed'}`),
        action: { label: t('quickAdd.done.complete'), onPress: () => onComplete(quick.id) },
      };
    }
    const undated = (entry.kind === 'document' || entry.kind === 'credit') && entry.item.dateMissing;
    return {
      id: quick.id,
      title: title(entry, quick),
      note: undated ? t('quickAdd.done.dateMissing') : note(entry),
      action: undated ? { label: t('quickAdd.done.addDate'), onPress: () => setDating(entry) } : undefined,
    };
  });

  const [first] = upcoming;
  const undatedCount = [...lists.documents, ...lists.credits].filter((item) => item.dateMissing).length;
  // A phone line is saved under its provider's name alone, so the ticket calls it what it is
  const firstBill = first?.kind === 'subscription' ? items.find((quick) => quick.kind === 'group' && saved[quick.id]?.id === first.id) : undefined;
  const firstTitle = firstBill && t('quickAdd.ticket.review', { name: t(`quickAdd.groups.${firstBill.id}.the`) });
  const count = Object.keys(saved).length;
  const subtitle = !first
    ? t(undatedCount > 0 ? 'quickAdd.done.sub.missing' : count < items.length ? 'quickAdd.done.sub.partly' : 'quickAdd.done.sub.none')
    : t(`quickAdd.done.sub.${reminders.permission === 'loading' ? 'on' : reminders.permission}`);

  return (
    <StepLayout
      title={t('quickAdd.done.title', { count })}
      subtitle={subtitle}
      footer={
        <ReminderAsk reminders={reminders} onDone={onFinish} doneLabel={t(firstTime ? 'quickAdd.done.enter' : 'quickAdd.done.finish')} />
      }
    >
      {first && <ReminderTicket kicker={t('quickAdd.ticket.first')} reminder={first} items={lists} title={firstTitle} />}

      <View style={[styles.list, { backgroundColor: colors.surface, borderColor: colors.separator }]}>
        {rows.map((row, index) => (
          <View key={row.id} style={[styles.row, index > 0 && { borderTopWidth: 1, borderTopColor: colors.separator }]}>
            <Ionicons name={quickIcon(items[index])} size={22} color={colors.primary} />
            <View style={styles.fill}>
              <Text style={[styles.title, { color: colors.textPrimary }]}>{isolate(row.title)}</Text>
              {!!row.note && (
                <Text style={[styles.note, row.action ? [styles.missing, { color: colors.urgencyAmber }] : { color: colors.textSecondary }]}>{row.note}</Text>
              )}
            </View>
            {row.action && (
              <TouchableOpacity
                style={[styles.action, { backgroundColor: colors.primarySurface }]}
                onPress={row.action.onPress}
                accessibilityRole="button"
                accessibilityLabel={`${row.action.label}: ${row.title}`}
              >
                <Text style={[styles.actionText, { color: colors.primary }]}>{row.action.label}</Text>
              </TouchableOpacity>
            )}
          </View>
        ))}
      </View>
      <Text style={[styles.later, { color: colors.textSecondary }]}>{t('quickAdd.done.later')}</Text>

      {dating && (dating.kind === 'document' || dating.kind === 'credit') && (
        <MissingDateSheet target={dating} onClose={() => setDating(null)} />
      )}
    </StepLayout>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1, minWidth: 0 },
  list: { marginTop: 16, borderRadius: 16, borderWidth: 1, overflow: 'hidden' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 60, paddingHorizontal: 14, paddingVertical: 8 },
  title: { fontSize: 16, lineHeight: 22, fontWeight: '600', ...textStart },
  note: { fontSize: 13, lineHeight: 18, ...textStart },
  missing: { fontWeight: '600' },
  action: { minHeight: 44, borderRadius: 22, paddingHorizontal: 14, alignItems: 'center', justifyContent: 'center' },
  actionText: { fontSize: 14, fontWeight: '600' },
  later: { fontSize: 14, lineHeight: 20, marginTop: 10, marginHorizontal: 4, ...textStart },
});
