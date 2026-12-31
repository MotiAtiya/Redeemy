import { StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useAppTheme } from '@/hooks/useAppTheme';
import type { ReminderItems } from '@/lib/reminders/computeReminders';
import type { Upcoming } from '@/lib/reminders/upcoming';
import { textStart } from '@/lib/textStart';
import { useReminderWords } from './useReminderWords';

const DASHES = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9];

/** The next reminder as the brand's ticket: the day on the stub, and what it will say. */
export function ReminderTicket({ kicker, reminder, items, title: ownTitle }: {
  kicker: string;
  reminder: Upcoming;
  items: ReminderItems;
  /** Instead of the usual words. */
  title?: string;
}) {
  const colors = useAppTheme();
  const { t } = useTranslation();
  const words = useReminderWords()(reminder, items);
  const title = ownTitle ?? words.title;
  const { why } = words;
  const color = { color: colors.onPrimary };
  const month = t(`home.month.${reminder.date.getMonth()}`);
  const hole = [styles.hole, { backgroundColor: colors.background }];

  return (
    <View
      style={[styles.ticket, { backgroundColor: colors.primary }]}
      accessible
      accessibilityLabel={`${kicker}: ${title}. ${reminder.date.getDate()} ${month}. ${why}`}
    >
      <View style={styles.stub}>
        <Text style={[styles.day, color]}>{reminder.date.getDate()}</Text>
        <Text style={[styles.month, color]}>{month}</Text>
      </View>
      {/* Drawn: iPhones can't draw a dashed line on one side of a box */}
      <View style={styles.tear}>
        {DASHES.map((i) => <View key={i} style={[styles.dash, { backgroundColor: colors.onPrimary }]} />)}
      </View>
      <View style={styles.text}>
        <Text style={[styles.small, color]}>{kicker}</Text>
        <Text style={[styles.title, color]}>{title}</Text>
        <Text style={[styles.small, color]}>{why}</Text>
      </View>
      <View style={[hole, styles.holeStart]} />
      <View style={[hole, styles.holeEnd]} />
    </View>
  );
}

const styles = StyleSheet.create({
  ticket: { flexDirection: 'row', minHeight: 134, borderRadius: 16, overflow: 'hidden', marginTop: 16 },
  stub: { width: 100, paddingStart: 8, alignItems: 'center', justifyContent: 'center' },
  day: { fontSize: 44, lineHeight: 50, fontWeight: '800', fontVariant: ['tabular-nums'] },
  month: { fontSize: 16, lineHeight: 22, fontWeight: '600' },
  tear: { width: 3, justifyContent: 'space-evenly', paddingVertical: 4, overflow: 'hidden' },
  dash: { width: 2.5, height: 7, borderRadius: 1.5, opacity: 0.45 },
  text: { flex: 1, minWidth: 0, justifyContent: 'center', gap: 4, paddingVertical: 14, paddingStart: 16, paddingEnd: 22 },
  small: { fontSize: 14, lineHeight: 20, opacity: 0.9, ...textStart },
  title: { fontSize: 21, lineHeight: 27, fontWeight: '800', ...textStart },
  hole: { position: 'absolute', top: '50%', marginTop: -11, width: 22, height: 22, borderRadius: 11 },
  holeStart: { start: -11 },
  holeEnd: { end: -11 },
});
