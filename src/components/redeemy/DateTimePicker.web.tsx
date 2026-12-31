import { useEffect, useState, type ChangeEvent, type FocusEvent, type MouseEvent } from 'react';
import { I18nManager, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTranslation } from 'react-i18next';
import type { DateTimePickerEvent } from '@react-native-community/datetimepicker';
import { useAppTheme, useIsDark } from '@/hooks/useAppTheme';
import { clampToDays, fromInputValue, toInputValue } from '@/lib/dateInput';
import type { DateTimePickerProps } from './DateTimePicker';

export type { DateTimePickerEvent };

/** What react-native-web uses for all other text. */
const SYSTEM_FONT =
  '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif';

/** The browser's own date / time field: a wheel on iPhone, a calendar on desktop. */
export default function DateTimePicker({
  value,
  mode = 'date',
  onChange,
  minimumDate,
  maximumDate,
  disabled,
  textColor,
  accessibilityLabel,
}: DateTimePickerProps) {
  const colors = useAppTheme();
  const isDark = useIsDark();
  const { t } = useTranslation();
  const current = value ? toInputValue(value, mode) : '';
  const base = value ?? new Date();
  // What the field shows. It differs from `value` only while a date is being
  // typed or is outside the allowed range.
  const [draft, setDraft] = useState(current);
  useEffect(() => setDraft(current), [current]);
  const [focused, setFocused] = useState(false);
  // An empty field shows nothing on iPhone, and a date pattern elsewhere
  const isBlank = draft === '' && !focused;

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
    const date = fromInputValue(text, mode, base);
    // Out-of-range dates wait for blur: correcting them here would fight with
    // typing, and the iPhone wheel does not enforce min / max itself.
    if (date && toInputValue(allowed(date), mode) === text.slice(0, mode === 'time' ? 5 : 10)) emit(date);
  }

  function handleBlur(event: FocusEvent<HTMLInputElement>) {
    setFocused(false);
    if (draft === '') event.target.value = ''; // Clears a date that was only half typed
    // Leaving a field that wasn't touched must not change it, even if its date is out of range
    if (draft === current) return;
    const date = fromInputValue(draft, mode, base);
    if (!date) return setDraft(current);
    const final = allowed(date);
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
    <View style={styles.container}>
      <input
        // Hides the browser's calendar icon, which would sit on the words (public/index.html)
        className={isBlank ? 'blank-date' : undefined}
        type={mode}
        value={draft}
        min={mode === 'date' && minimumDate ? toInputValue(minimumDate, mode) : undefined}
        max={mode === 'date' && maximumDate ? toInputValue(maximumDate, mode) : undefined}
        disabled={disabled}
        aria-label={accessibilityLabel}
        onChange={handleChange}
        onFocus={() => setFocused(true)}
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
          color: isBlank ? 'transparent' : (textColor ?? colors.textPrimary),
          backgroundColor: colors.surface,
          border: `1px solid ${focused ? colors.primary : colors.border}`,
          outline: 'none',
          borderRadius: 12,
          colorScheme: isDark ? 'dark' : 'light',
        }}
      />
      {isBlank && (
        <View style={styles.placeholder} aria-hidden>
          <Ionicons name={mode === 'time' ? 'time-outline' : 'calendar-outline'} size={20} color={colors.primary} />
          <Text style={[styles.placeholderText, { color: colors.textTertiary }]}>{t('expiryField.choose')}</Text>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { alignSelf: 'stretch' },
  placeholder: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    start: 17,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    pointerEvents: 'none',
  },
  placeholderText: { fontSize: 16, textAlign: I18nManager.isRTL ? 'right' : 'left' },
});
