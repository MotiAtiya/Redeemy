/**
 * Date / time picker for all platforms. Native: the system picker, unchanged.
 * Web: a browser date field with the same props (DateTimePicker.web.tsx), where
 * the value may also be null: an empty field.
 * Screens must import this and not the community package, which renders nothing on web.
 */
import type { ComponentType } from 'react';
import type { StyleProp, ViewStyle } from 'react-native';
import NativePicker, { type DateTimePickerEvent } from '@react-native-community/datetimepicker';

export type { DateTimePickerEvent };

export interface DateTimePickerProps {
  value: Date | null;
  mode?: 'date' | 'time';
  display?: 'default' | 'spinner';
  onChange?: (event: DateTimePickerEvent, date?: Date) => void;
  minimumDate?: Date;
  maximumDate?: Date;
  disabled?: boolean;
  textColor?: string;
  style?: StyleProp<ViewStyle>;
  locale?: string;
  is24Hour?: boolean;
  accessibilityLabel?: string;
}

// The native picker always stands on some date, so it is never given null.
export default NativePicker as unknown as ComponentType<DateTimePickerProps>;
