/**
 * Date / time picker for all platforms. Native: the system picker, unchanged.
 * Web: a browser date field with the same props (DateTimePicker.web.tsx).
 * Screens must import this and not the community package, which renders nothing on web.
 */
export { default } from '@react-native-community/datetimepicker';
export type { DateTimePickerEvent } from '@react-native-community/datetimepicker';
