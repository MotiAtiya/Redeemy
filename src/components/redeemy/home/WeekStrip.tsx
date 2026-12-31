import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { HDate, gematriya } from '@hebcal/core';
import { useTranslation } from 'react-i18next';
import { useAppTheme } from '@/hooks/useAppTheme';
import type { StripDay } from '@/lib/homeTimeline';
import { toneColors } from '@/lib/urgency';

interface Props {
  days: StripDay[];
  /** Offset of the picked day, or null for the whole week. */
  selected: number | null;
  onSelect: (offset: number | null) => void;
}

/** The seven days from today. A dot marks a day with something on it; tapping a day picks it, again lets go. */
export function WeekStrip({ days, selected, onSelect }: Props) {
  const colors = useAppTheme();
  const { t, i18n } = useTranslation();
  const hebrew = i18n.language === 'he';

  return (
    <View style={styles.strip} accessibilityRole="tablist" aria-label={t('home.week')}>
      {days.map((day) => {
        const isSelected = selected === day.offset;
        const isToday = day.offset === 0;
        const dot = day.tone ? toneColors(day.tone, colors).color : null;
        const weekday = t(`home.weekdayShort.${day.date.getDay()}`);
        const label = isToday ? t('home.today') : t(`home.weekday.${day.date.getDay()}`);
        return (
          <TouchableOpacity
            key={day.offset}
            style={[
              styles.day,
              { backgroundColor: isSelected ? colors.primary : isToday ? colors.primarySurface : 'transparent' },
            ]}
            onPress={() => onSelect(isSelected ? null : day.offset)}
            disabled={day.count === 0 && !isSelected}
            accessibilityRole="tab"
            aria-selected={isSelected}
            accessibilityLabel={`${label} ${day.date.getDate()}, ${t('home.dayCount', { count: day.count })}`}
          >
            <Text style={[styles.weekday, { color: isSelected ? colors.onPrimary : colors.textSecondary }]}>{weekday}</Text>
            <Text style={[styles.number, { color: isSelected ? colors.onPrimary : colors.textPrimary }]}>{day.date.getDate()}</Text>
            {hebrew && (
              <Text style={[styles.hebrew, { color: isSelected ? colors.onPrimary : isToday ? colors.textSecondary : colors.textTertiary }]}>
                {gematriya(new HDate(day.date).getDate())}
              </Text>
            )}
            <View style={[styles.dot, { backgroundColor: dot ? (isSelected ? colors.onPrimary : dot) : 'transparent' }]} />
          </TouchableOpacity>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  strip: { flexDirection: 'row', paddingHorizontal: 12, gap: 4, marginBottom: 8 },
  day: { flex: 1, alignItems: 'center', paddingVertical: 8, borderRadius: 14, gap: 1, minHeight: 44 },
  weekday: { fontSize: 12, fontWeight: '600' },
  number: { fontSize: 18, fontWeight: '700', fontVariant: ['tabular-nums'] },
  hebrew: { fontSize: 11 },
  dot: { width: 6, height: 6, borderRadius: 3, marginTop: 3 },
});
