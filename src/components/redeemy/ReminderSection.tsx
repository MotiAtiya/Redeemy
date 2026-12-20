import { useState, type ComponentProps } from 'react';
import { StyleSheet, Text } from 'react-native';
import type { Ionicons } from '@expo/vector-icons';
import { useAppTheme } from '@/hooks/useAppTheme';
import { DaysPickerSheet, type DaysOption } from './DaysPickerSheet';
import { RowSeparator, SettingsRow, SwitchRow } from './SettingsList';

type IoniconsName = ComponentProps<typeof Ionicons>['name'];

interface Props {
  /** Master "notifications enabled". When false the rows are disabled. */
  enabled: boolean;
  /** The feature's name, above its rows. */
  typeLabel: string;
  // Reminder-days row + sheet
  reminderIcon: IoniconsName;
  reminderLabel: string;
  reminderSheetTitle: string;
  reminderOptions: DaysOption[];
  reminderValue: number;
  onReminderChange: (days: number) => void;
  // Day-of switch row
  switchIcon: IoniconsName;
  switchLabel: string;
  switchValue: boolean;
  onSwitchChange: (value: boolean) => void;
}

/** One feature's reminders in the notification settings: how early, and on the day itself. */
export function ReminderSection({
  enabled,
  typeLabel,
  reminderIcon,
  reminderLabel,
  reminderSheetTitle,
  reminderOptions,
  reminderValue,
  onReminderChange,
  switchIcon,
  switchLabel,
  switchValue,
  onSwitchChange,
}: Props) {
  const colors = useAppTheme();
  const [sheetVisible, setSheetVisible] = useState(false);

  return (
    <>
      <Text style={[styles.typeLabel, { color: colors.textTertiary }]} accessibilityRole="header">{typeLabel}</Text>
      <SettingsRow
        icon={reminderIcon}
        label={reminderLabel}
        value={reminderOptions.find((o) => o.days === reminderValue)?.label}
        onPress={() => setSheetVisible(true)}
        disabled={!enabled}
      />
      <RowSeparator />
      <SwitchRow
        icon={switchIcon}
        label={switchLabel}
        accessibilityLabel={`${typeLabel}, ${switchLabel}`}
        value={switchValue}
        onValueChange={onSwitchChange}
        disabled={!enabled}
      />
      <DaysPickerSheet
        visible={sheetVisible}
        title={reminderSheetTitle}
        options={reminderOptions}
        selected={reminderValue}
        onSelect={onReminderChange}
        onClose={() => setSheetVisible(false)}
      />
    </>
  );
}

const styles = StyleSheet.create({
  typeLabel: { fontSize: 13, fontWeight: '600', paddingHorizontal: 16, paddingTop: 14, alignSelf: 'flex-start' },
});
