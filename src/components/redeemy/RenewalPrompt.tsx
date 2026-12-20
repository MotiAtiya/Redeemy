import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTranslation } from 'react-i18next';
import { useAppTheme } from '@/hooks/useAppTheme';
import { addMonths, calendarDaysUntil } from '@/lib/dateUtils';
import { textStart } from '@/lib/textStart';
import { BottomSheet } from './BottomSheet';
import { ChoiceChips } from './ChoiceChips';
import { PrimaryButton } from './PrimaryButton';
import { StepDatePicker } from './StepDatePicker';

interface Props {
  title: string;
  body: string;
  renewLabel: string;
  declineLabel: string;
  /** Title of the sheet that asks for the new date. */
  dateTitle: string;
  /** The date to start from; null when there is nothing sensible to suggest. */
  suggestedDate: Date | null;
  /** Common terms, in months from today. */
  quickMonths?: { months: number; label: string }[];
  busy: boolean;
  onRenew: (newDate: Date) => void;
  /** Left out for someone who may not do it. */
  onDecline?: () => void;
}

/** "Did you renew?", on the detail screen of something whose term is over. Yes asks until when. */
export function RenewalPrompt({
  title, body, renewLabel, declineLabel, dateTitle, suggestedDate, quickMonths, busy, onRenew, onDecline,
}: Props) {
  const { t } = useTranslation();
  const colors = useAppTheme();
  const [asking, setAsking] = useState(false);
  const [date, setDate] = useState(suggestedDate);

  const chosenMonths = date && quickMonths?.find(({ months }) => calendarDaysUntil(addMonths(new Date(), months), date) === 0);

  return (
    <>
      <View style={[styles.container, { backgroundColor: colors.urgencyAmberSurface }]}>
        <View style={styles.header}>
          <Ionicons name="alert-circle" size={20} color={colors.urgencyAmber} />
          <Text style={[styles.title, { color: colors.urgencyAmber }]} accessibilityRole="header">{title}</Text>
        </View>
        <Text style={[styles.body, { color: colors.textPrimary }]}>{body}</Text>
        <View style={styles.actions}>
          <PrimaryButton label={renewLabel} onPress={() => setAsking(true)} loading={busy} style={styles.button} />
          {onDecline && (
            <PrimaryButton label={declineLabel} variant="outline" onPress={onDecline} disabled={busy} style={styles.button} />
          )}
        </View>
      </View>

      <BottomSheet visible={asking} title={dateTitle} onClose={() => setAsking(false)}>
        <View style={styles.sheet}>
          <StepDatePicker value={date} onChange={setDate} label={dateTitle} minimumDate={new Date()} />
          {quickMonths && (
            <ChoiceChips
              label={t('expiryField.quick')}
              options={quickMonths.map(({ months, label }) => ({ value: months, label }))}
              selected={chosenMonths?.months ?? null}
              onSelect={(months) => setDate(addMonths(new Date(), months))}
            />
          )}
          <PrimaryButton
            label={t('common.confirm')}
            disabled={!date}
            onPress={() => { if (date) { setAsking(false); onRenew(date); } }}
          />
        </View>
      </BottomSheet>
    </>
  );
}

const styles = StyleSheet.create({
  container: { borderRadius: 14, padding: 16, gap: 10 },
  header: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  title: { flex: 1, fontSize: 16, fontWeight: '700', ...textStart },
  body: { fontSize: 14, lineHeight: 20, ...textStart },
  actions: { flexDirection: 'row', gap: 8 },
  button: { flex: 1, minHeight: 46, paddingHorizontal: 8 },
  sheet: { gap: 16 },
});
