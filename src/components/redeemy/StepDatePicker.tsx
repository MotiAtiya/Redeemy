import { useState } from 'react';
import { Platform, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTranslation } from 'react-i18next';
import DateTimePicker, { type DateTimePickerEvent } from '@/components/redeemy/DateTimePicker';
import { useAppTheme } from '@/hooks/useAppTheme';
import { clampToDays } from '@/lib/dateInput';
import { formatDate } from '@/lib/formatDate';
import { useSettingsStore } from '@/stores/settingsStore';

interface Props {
  /** null = not chosen yet. A default that was never looked at must not pass as an answer. */
  value: Date | null;
  onChange: (date: Date) => void;
  /** The date may stay empty: shows a button that removes it. Opening the iPhone's wheel already picks a day. */
  onClear?: () => void;
  /** What a screen reader says. */
  label: string;
  minimumDate?: Date;
  maximumDate?: Date;
}

/** A date field inside a form. */
export function StepDatePicker({ onClear, ...field }: Props) {
  const colors = useAppTheme();
  const { t } = useTranslation();
  if (!onClear) return <DateField {...field} />;
  return (
    <View>
      <DateField {...field} />
      {field.value && (
        <TouchableOpacity
          style={styles.clear}
          onPress={onClear}
          accessibilityRole="button"
          accessibilityLabel={`${t('expiryField.clear')}: ${field.label}`}
        >
          <Text style={[styles.clearText, { color: colors.primary }]}>{t('expiryField.clear')}</Text>
        </TouchableOpacity>
      )}
    </View>
  );
}

function DateField({ value, onChange, label, minimumDate, maximumDate }: Omit<Props, 'onClear'>) {
  const colors = useAppTheme();
  const { t } = useTranslation();
  const dateFormat = useSettingsStore((s) => s.dateFormat);
  const [dialogOpen, setDialogOpen] = useState(false);
  const isAndroid = Platform.OS === 'android';

  if (Platform.OS === 'web') {
    return (
      <DateTimePicker
        value={value}
        mode="date"
        minimumDate={minimumDate}
        maximumDate={maximumDate}
        onChange={(_event: DateTimePickerEvent, date?: Date) => { if (date) onChange(date); }}
        accessibilityLabel={label}
      />
    );
  }

  const start = value ?? clampToDays(new Date(), minimumDate, maximumDate);

  function open() {
    if (isAndroid) setDialogOpen(true);
    else onChange(start); // The wheel stands on this date as soon as it shows
  }

  function handleChange(event: DateTimePickerEvent, date?: Date) {
    if (isAndroid) setDialogOpen(false);
    // Cancelling the Android dialog also passes a date
    if (date && (!isAndroid || event.type === 'set')) onChange(date);
  }

  const picker = (
    <DateTimePicker
      value={start}
      mode="date"
      display={isAndroid ? 'default' : 'spinner'}
      minimumDate={minimumDate}
      maximumDate={maximumDate}
      onChange={handleChange}
      textColor={colors.textPrimary}
      locale="en-GB"
    />
  );

  if (!isAndroid && value) return picker;
  return (
    <>
      <TouchableOpacity
        style={[styles.button, { borderColor: colors.border, backgroundColor: colors.surface }]}
        onPress={open}
        accessibilityRole="button"
        accessibilityLabel={`${label}: ${value ? formatDate(value, dateFormat) : t('expiryField.choose')}`}
      >
        <Ionicons name="calendar-outline" size={20} color={colors.textSecondary} />
        <View style={styles.label}>
          <Text style={[styles.text, { color: value ? colors.textPrimary : colors.textTertiary }]}>
            {value ? formatDate(value, dateFormat) : t('expiryField.choose')}
          </Text>
        </View>
      </TouchableOpacity>
      {dialogOpen && picker}
    </>
  );
}

const styles = StyleSheet.create({
  button: {
    flexDirection: 'row',
    alignItems: 'center',
    height: 52,
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 16,
    gap: 10,
  },
  label: { flex: 1 },
  text: { fontSize: 16, alignSelf: 'flex-start' },
  clear: { alignSelf: 'flex-start', minHeight: 44, justifyContent: 'center' },
  clearText: { fontSize: 15, fontWeight: '600' },
});
