import { useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View, type PressableStateCallbackType } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { HDate, gematriya } from '@hebcal/core';
import { I18nManager } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useAppTheme } from '@/hooks/useAppTheme';
import { hebrewMonthName } from '@/lib/hebrewDate';
import { buildMonthGrid, LATER_DAYS, type HomeEntry } from '@/lib/homeTimeline';
import { toneColors } from '@/lib/urgency';

/** As far ahead as home looks (LATER_DAYS), in months. */
const LAST_MONTH = Math.ceil(LATER_DAYS / 30);

type PressState = PressableStateCallbackType & { hovered?: boolean };

interface Props {
  entries: HomeEntry[];
  now: Date;
  /** Offset of the picked day from today, or null. Shared with the list beside it. */
  selected: number | null;
  onSelect: (offset: number | null) => void;
}

/**
 * The wide home screen's month, in place of the week strip: a dot on each day
 * with something on it, the Hebrew dates under the numbers. A day with something
 * on it can be picked, like a day of the week strip.
 */
export function MonthCalendar({ entries, now, selected, onSelect }: Props) {
  const colors = useAppTheme();
  const { t, i18n } = useTranslation();
  const hebrew = i18n.language === 'he';
  const [monthOffset, setMonthOffset] = useState(0);
  const { month, days } = useMemo(() => buildMonthGrid(entries, now, monthOffset), [entries, now, monthOffset]);

  const inMonth = days.filter((d) => d.inMonth);
  const firstH = new HDate(inMonth[0].date);
  const lastH = new HDate(inMonth[inMonth.length - 1].date);
  const hebrewMonths = [firstH, lastH]
    .map((h) => hebrewMonthName(h.getMonth(), HDate.isLeapYear(h.getFullYear())))
    .filter((name, i, all) => all.indexOf(name) === i)
    .join(' – ');
  const hebrewLine = `${hebrewMonths} ${gematriya(lastH.getFullYear() % 1000)}`;

  function arrow(direction: -1 | 1) {
    const disabled = direction < 0 ? monthOffset === 0 : monthOffset >= LAST_MONTH;
    // In Hebrew the earlier month is on the right
    const icon = (direction < 0) === I18nManager.isRTL ? 'chevron-forward' : 'chevron-back';
    return (
      <Pressable
        style={({ hovered }: PressState) => [styles.arrow, hovered && !disabled && { backgroundColor: colors.neutralSurface }]}
        onPress={() => setMonthOffset((m) => m + direction)}
        disabled={disabled}
        accessibilityRole="button"
        accessibilityLabel={t(direction < 0 ? 'home.calendar.prev' : 'home.calendar.next')}
      >
        <Ionicons name={icon} size={20} color={disabled ? colors.disabledText : colors.primary} />
      </Pressable>
    );
  }

  return (
    <View style={[styles.card, { backgroundColor: colors.surface }]}>
      <View style={styles.header}>
        {arrow(-1)}
        <View style={styles.titles}>
          <Text style={[styles.title, { color: colors.textPrimary }]} accessibilityRole="header">
            {`${t(`home.month.${month.getMonth()}`)} ${month.getFullYear()}`}
          </Text>
          {hebrew && <Text style={[styles.hebrewLine, { color: colors.textSecondary }]}>{hebrewLine}</Text>}
        </View>
        {arrow(1)}
      </View>

      <View style={styles.grid}>
        {[0, 1, 2, 3, 4, 5, 6].map((weekday) => (
          <Text key={weekday} style={[styles.weekday, { color: colors.textSecondary }]}>{t(`home.weekdayShort.${weekday}`)}</Text>
        ))}
        {days.map((day) => {
          const isToday = day.offset === 0;
          const isSelected = selected === day.offset;
          const past = day.offset < 0;
          const dot = day.tone ? toneColors(day.tone, colors).color : null;
          const textColor = isSelected ? colors.onPrimary : past || !day.inMonth ? colors.textTertiary : colors.textPrimary;
          return (
            <Pressable
              key={day.offset}
              style={({ hovered }: PressState) => [
                styles.day,
                isSelected
                  ? { backgroundColor: colors.primary }
                  : isToday
                    ? { backgroundColor: colors.primarySurface }
                    : hovered && day.count > 0 && { backgroundColor: colors.neutralSurface },
                !day.inMonth && styles.otherMonth,
              ]}
              onPress={() => onSelect(isSelected ? null : day.offset)}
              disabled={day.count === 0 && !isSelected}
              accessibilityRole="button"
              aria-pressed={isSelected}
              accessibilityLabel={`${day.date.getDate()} ${t(`home.month.${day.date.getMonth()}`)}, ${t('home.dayCount', { count: day.count })}`}
            >
              <Text style={[styles.number, { color: textColor }, isToday && styles.today]}>{day.date.getDate()}</Text>
              {hebrew && (
                <Text style={[styles.hebrewDay, { color: isSelected ? colors.onPrimary : colors.textTertiary }]}>
                  {gematriya(new HDate(day.date).getDate())}
                </Text>
              )}
              <View style={[styles.dot, { backgroundColor: dot ? (isSelected ? colors.onPrimary : dot) : 'transparent' }]} />
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: 16, padding: 14, gap: 8,
    shadowColor: '#0F172A', shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.05, shadowRadius: 14,
  },
  header: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  titles: { flex: 1, alignItems: 'center' },
  title: { fontSize: 17, fontWeight: '800' },
  hebrewLine: { fontSize: 13 },
  arrow: { width: 36, height: 36, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  grid: { flexDirection: 'row', flexWrap: 'wrap' },
  weekday: { width: `${100 / 7}%`, textAlign: 'center', fontSize: 12, paddingBottom: 4 },
  day: { width: `${100 / 7}%`, minHeight: 50, borderRadius: 10, alignItems: 'center', justifyContent: 'center', paddingVertical: 3 },
  otherMonth: { opacity: 0.45 },
  number: { fontSize: 14, fontWeight: '600', fontVariant: ['tabular-nums'] },
  today: { fontWeight: '800' },
  hebrewDay: { fontSize: 10 },
  dot: { width: 5, height: 5, borderRadius: 3, marginTop: 2 },
});
