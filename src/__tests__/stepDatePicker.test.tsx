import { useState } from 'react';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { StepDatePicker } from '@/components/redeemy/StepDatePicker';
import i18n, { initI18n } from '@/lib/i18n';

jest.mock('expo-localization', () => ({ getLocales: () => [{ languageCode: 'he' }] }));
jest.mock('@/lib/rtl', () => ({}));
jest.mock('@expo/vector-icons', () => ({ Ionicons: () => null }));
jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);
jest.mock('@/components/redeemy/DateTimePicker', () => ({ __esModule: true, default: () => null }));

function Field({ optional }: { optional: boolean }) {
  const [date, setDate] = useState<Date | null>(null);
  return <StepDatePicker value={date} onChange={setDate} onClear={optional ? () => setDate(null) : undefined} label="valid until" />;
}

beforeAll(() => initI18n('he'));

it('a date picked by opening the wheel can be removed again', async () => {
  await render(<Field optional />);
  const clear = i18n.t('expiryField.clear');
  const empty = `valid until: ${i18n.t('expiryField.choose')}`;
  expect(screen.queryByText(clear)).toBeNull();

  await fireEvent.press(screen.getByLabelText(empty));
  expect(screen.queryByLabelText(empty)).toBeNull();

  await fireEvent.press(screen.getByText(clear));
  expect(screen.getByLabelText(empty)).toBeTruthy();
  expect(screen.queryByText(clear)).toBeNull();
});

it('a date that must be given has no such button', async () => {
  await render(<Field optional={false} />);
  await fireEvent.press(screen.getByLabelText(/valid until/));
  expect(screen.queryByText(i18n.t('expiryField.clear'))).toBeNull();
});
