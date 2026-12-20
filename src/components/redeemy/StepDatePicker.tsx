import { useEffect, useState } from 'react';
import { Platform, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';

import DateTimePicker, { type DateTimePickerEvent } from '@/components/redeemy/DateTimePicker';
import { useAppTheme } from '@/hooks/useAppTheme';
import { useSettingsStore } from '@/stores/settingsStore';
import { formatDate } from '@/lib/formatDate';

type Props = {
  value: Date;
  onChange: (date: Date) => void;
  // True when the parent step is currently visible. Used on Android to auto-open
  // the system date dialog once on entry, preserving the original UX without
  // the reopen-loop bug caused by always-mounted pickers.
  isActive: boolean;
  // When false, do not auto-open the dialog on Android entry — the user must tap
  // the date field. Useful when the same step also offers an opt-out (e.g. a
  // "no expiry" toggle) and a popup would be intrusive.
  autoOpenOnAndroid?: boolean;
  minimumDate?: Date;
  maximumDate?: Date;
};

export function StepDatePicker({
  value,
  onChange,
  isActive,
  autoOpenOnAndroid = true,
  minimumDate,
  maximumDate,
}: Props) {
  const colors = useAppTheme();
  const dateFormat = useSettingsStore((s) => s.dateFormat);
  const [showPicker, setShowPicker] = useState(false);

  useEffect(() => {
    if (Platform.OS === 'android' && isActive && autoOpenOnAndroid) {
      setShowPicker(true);
    }
  }, [isActive, autoOpenOnAndroid]);

  function handleChange(_event: DateTimePickerEvent, date?: Date) {
    if (Platform.OS === 'android') setShowPicker(false);
    if (date) onChange(date);
  }

  // iOS and web show the picker in the step itself; Android opens a system dialog.
  if (Platform.OS !== 'android') {
    return (
      <DateTimePicker
        value={value}
        mode="date"
        display="spinner"
        minimumDate={minimumDate}
        maximumDate={maximumDate}
        onChange={handleChange}
        textColor={colors.textPrimary}
        locale="en-GB"
      />
    );
  }

  return (
    <View>
      <TouchableOpacity
        style={[
          styles.button,
          {
            borderColor: colors.separator,
            backgroundColor: colors.background,
          },
        ]}
        onPress={() => setShowPicker(true)}
      >
        <Ionicons name="calendar-outline" size={20} color={colors.textSecondary} />
        <View style={styles.buttonLabel}>
          <Text style={[styles.buttonText, { color: colors.textPrimary }]}>
            {formatDate(value, dateFormat)}
          </Text>
        </View>
      </TouchableOpacity>
      {showPicker && (
        <DateTimePicker
          value={value}
          mode="date"
          display="default"
          minimumDate={minimumDate}
          maximumDate={maximumDate}
          onChange={handleChange}
          locale="en-GB"
        />
      )}
    </View>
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
  buttonLabel: { flex: 1 },
  buttonText: { fontSize: 16, alignSelf: 'flex-start' },
});
