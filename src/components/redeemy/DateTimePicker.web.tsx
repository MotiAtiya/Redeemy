import { useEffect, useState, type ChangeEvent, type MouseEvent } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import type { DateTimePickerEvent } from '@react-native-community/datetimepicker';
import { useAppTheme, useIsDark } from '@/hooks/useAppTheme';
import { clampToDays, fromInputValue, toInputValue } from '@/lib/dateInput';

export type { DateTimePickerEvent };

/** What react-native-web uses for all other text. */
const SYSTEM_FONT =
  '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif';

interface Props {
  value: Date;
  mode?: 'date' | 'time';
  onChange?: (event: DateTimePickerEvent, date?: Date) => void;
  minimumDate?: Date;
  maximumDate?: Date;
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
  textColor?: string;
  accessibilityLabel?: string;
  // Accepted so call sites can stay the same as on native; the browser decides.
  display?: string;
  locale?: string;
}

/** The browser's own date / time field: a wheel on iPhone, a calendar on desktop. */
export default function DateTimePicker({
  value,
  mode = 'date',
  onChange,
  minimumDate,
  maximumDate,
  disabled,
  style,
  textColor,
  accessibilityLabel,
}: Props) {
  const colors = useAppTheme();
  const isDark = useIsDark();
  const current = toInputValue(value, mode);
  // What the field shows. It differs from `value` only while a date is being
  // typed or is outside the allowed range.
  const [draft, setDraft] = useState(current);
  useEffect(() => setDraft(current), [current]);

  function emit(date: Date) {
    if (toInputValue(date, mode) === current) return;
    onChange?.(
      {
        type: 'set',
        nativeEvent: { timestamp: date.getTime(), utcOffset: -date.getTimezoneOffset() },
      },
      date,
    );
  }

  function allowed(date: Date) {
    return mode === 'time' ? date : clampToDays(date, minimumDate, maximumDate);
  }

  function handleChange(event: ChangeEvent<HTMLInputElement>) {
    const text = event.target.value;
    setDraft(text);
    const date = fromInputValue(text, mode, value);
    // Out-of-range dates wait for blur: correcting them here would fight with
    // typing, and the iPhone wheel does not enforce min / max itself.
    if (date && toInputValue(allowed(date), mode) === text.slice(0, current.length)) emit(date);
  }

  function handleBlur() {
    const date = fromInputValue(draft, mode, value);
    const final = date ? allowed(date) : value;
    setDraft(toInputValue(final, mode));
    emit(final);
  }

  function openPicker(event: MouseEvent<HTMLInputElement>) {
    // Desktop opens the calendar only from the small icon; open it from the
    // whole field. Touch browsers already do.
    if (!window.matchMedia('(pointer: fine)').matches) return;
    try {
      event.currentTarget.showPicker?.();
    } catch {
      // Not allowed right now — the field can still be typed in.
    }
  }

  return (
    <View style={[styles.container, style]}>
      <input
        type={mode}
        value={draft}
        min={mode === 'date' && minimumDate ? toInputValue(minimumDate, mode) : undefined}
        max={mode === 'date' && maximumDate ? toInputValue(maximumDate, mode) : undefined}
        disabled={disabled}
        aria-label={accessibilityLabel}
        onChange={handleChange}
        onBlur={handleBlur}
        onClick={openPicker}
        style={{
          appearance: 'none',
          WebkitAppearance: 'none',
          boxSizing: 'border-box',
          width: '100%',
          minWidth: 0,
          height: 52,
          margin: 0,
          padding: '0 16px',
          fontFamily: SYSTEM_FONT,
          fontSize: 17,
          color: textColor ?? colors.textPrimary,
          backgroundColor: colors.background,
          border: `1px solid ${colors.iconInactive}`,
          borderRadius: 12,
          colorScheme: isDark ? 'dark' : 'light',
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { alignSelf: 'stretch' },
});
