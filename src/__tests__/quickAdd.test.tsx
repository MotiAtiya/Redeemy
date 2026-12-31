import { Alert } from 'react-native';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { QuickAdd } from '@/components/redeemy/quickAdd/QuickAdd';
import i18n, { initI18n } from '@/lib/i18n';
import { useAuthStore } from '@/stores/authStore';
import { useCreditsStore } from '@/stores/creditsStore';
import { useDocumentsStore } from '@/stores/documentsStore';
import { useOccasionsStore } from '@/stores/occasionsStore';
import { useSettingsStore } from '@/stores/settingsStore';
import { useSubscriptionsStore } from '@/stores/subscriptionsStore';
import { useUIStore } from '@/stores/uiStore';

jest.mock('expo-localization', () => ({ getLocales: () => [{ languageCode: 'he' }] }));
jest.mock('@/lib/rtl', () => ({}));
jest.mock('expo-router', () => ({
  useRouter: () => ({ push: jest.fn(), back: jest.fn() }),
  useFocusEffect: (effect: () => void) => require('react').useEffect(effect, []),
}));
jest.mock('expo-image', () => ({ Image: () => null }));
jest.mock('@expo/vector-icons', () => ({ Ionicons: () => null }));
jest.mock('react-native-safe-area-context', () => ({
  SafeAreaView: require('react-native').View,
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));
jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);
jest.mock('@/hooks/useFormExitConfirmation', () => ({ useFormExitConfirmation: jest.fn() }));
let mockPermission = 'ask';
const mockTurnOn = jest.fn(async () => ({ on: true, noteKey: null }));
jest.mock('@/hooks/useReminderPermission', () => ({
  useReminderPermission: () => ({ permission: mockPermission, noteKey: null, busy: false, turnOn: mockTurnOn }),
}));
jest.mock('@/lib/imageUpload', () => ({}));
jest.mock('@/lib/fileUpload', () => ({}));
jest.mock('@/lib/reminders/deliverReminders', () => ({ leavePermissionToScreen: jest.fn() }));
// A date is typed into a native picker: here a button that picks one
jest.mock('@/components/redeemy/StepDatePicker', () => {
  const { Text } = require('react-native');
  return {
    StepDatePicker: ({ label, onChange }: { label: string; onChange: (d: Date) => void }) =>
      <Text onPress={() => onChange(new Date(2027, 7, 14))}>{`date ${label}`}</Text>,
  };
});

/** The server: every new item gets an id and comes back through the listener. */
let mockFailing: string | null = null;
let mockNextId = 0;
function mockCreate(add: (item: never) => void) {
  return async (data: { serviceName?: string }) => {
  if (mockFailing && data.serviceName === mockFailing) throw new Error('offline');
  const id = `server${++mockNextId}`;
  add({ ...data, id, createdAt: new Date(), updatedAt: new Date() } as never);
  return id;
  };
}
jest.mock('@/lib/firestoreDocuments', () => ({
  createDocument: mockCreate((d) => require('@/stores/documentsStore').useDocumentsStore.getState().addDocument(d)), updateDocument: jest.fn(async () => {}),
}));
jest.mock('@/lib/firestoreSubscriptions', () => ({
  createSubscription: mockCreate((d) => require('@/stores/subscriptionsStore').useSubscriptionsStore.getState().addSubscription(d)), updateSubscription: jest.fn(),
}));
jest.mock('@/lib/firestoreOccasions', () => ({ createOccasion: jest.fn(), updateOccasion: jest.fn() }));
jest.mock('@/lib/firestoreCredits', () => ({ createCredit: jest.fn(), updateCredit: jest.fn() }));

const t = (key: string, options?: Record<string, unknown>) => i18n.t(key, options ?? {});
const press = (text: string | RegExp) => fireEvent.press(screen.getByText(text));
const tick = (name: string) => fireEvent.press(screen.getByLabelText(name));

beforeAll(() => initI18n('he'));
beforeEach(() => {
  jest.useFakeTimers({ now: new Date(2026, 11, 31, 10), doNotFake: ['setImmediate', 'queueMicrotask', 'nextTick'] });
  mockPermission = 'ask';
  mockFailing = null;
  mockTurnOn.mockClear();
  jest.spyOn(Alert, 'alert').mockImplementation(() => {});
  jest.spyOn(console, 'error').mockImplementation(() => {});
  useAuthStore.setState({ currentUser: { uid: 'u', displayName: 'יואב לוי' } as never });
  useSettingsStore.setState({ familyId: null, notificationsEnabled: true });
  useUIStore.setState({ offlineMode: false });
  useDocumentsStore.setState({ documents: [] });
  useSubscriptionsStore.setState({ subscriptions: [] });
  useCreditsStore.setState({ credits: [] });
  useOccasionsStore.getState().clear();
});
afterEach(() => { jest.useRealTimers(); jest.restoreAllMocks(); });

const save = async (label: string) => { await act(async () => { press(label); }); };

it('takes someone new from ticking to the first reminder', async () => {
  const onSaved = jest.fn();
  const onFinish = jest.fn();
  render(<QuickAdd firstTime onLeave={jest.fn()} onSaved={onSaved} onFinish={onFinish} />);
  expect(screen.getByText(t('quickAdd.pick.nothing'))).toBeTruthy();
  tick('דרכון');
  tick('תעודת זהות');
  tick('Netflix');
  press(t('quickAdd.pick.continue', { count: 3 }));

  // In the order of the list, whatever the order they were ticked in; a new user is not asked whose it is
  expect(screen.queryByText(t('quickAdd.fill.whose'))).toBeNull();
  press(/הבא: .*דרכון/);
  press(/^date דרכון/);
  // The ID card is saved without its date; the price was not given, so Netflix is not
  await save(t('quickAdd.fill.stop'));

  await waitFor(() => expect(screen.getByText(t('quickAdd.done.title', { count: 2 }))).toBeTruthy());
  expect(onSaved).toHaveBeenCalledTimes(1);
  expect(onFinish).not.toHaveBeenCalled();
  // Half a year before 14.8.2027; their own passport needs no name
  expect(screen.getByText('לחדש את הדרכון')).toBeTruthy();
  expect(screen.getByText('נזכיר ב־15/02/2027')).toBeTruthy();
  expect(screen.getByText(t('quickAdd.done.dateMissing'))).toBeTruthy();
  expect(screen.getByText(t('quickAdd.done.notSaved.price'))).toBeTruthy();
  expect(useDocumentsStore.getState().documents.map((d) => [d.type, d.ownerName, !!d.dateMissing]))
    .toEqual(expect.arrayContaining([['id_card', 'יואב', true], ['passport', 'יואב', false]]));
  expect(useSubscriptionsStore.getState().subscriptions).toEqual([]);

  await save(t('quickAdd.ask.turnOn'));
  expect(mockTurnOn).toHaveBeenCalled();
  expect(onFinish).toHaveBeenCalled();
});

it('tries again only what failed, and never saves twice', async () => {
  mockFailing = 'Netflix';
  render(<QuickAdd firstTime onLeave={jest.fn()} onFinish={jest.fn()} />);
  tick('Netflix');
  tick('Spotify');
  press(t('quickAdd.pick.continue', { count: 2 }));
  fireEvent.changeText(screen.getByLabelText(`Netflix: ${t('quickAdd.fill.perMonth')}`), '54.90');
  press(/הבא: .*Spotify/);
  fireEvent.changeText(screen.getByLabelText(`Spotify: ${t('quickAdd.fill.perMonth')}`), '22.90');
  await save(t('quickAdd.fill.save', { count: 2 }));

  await waitFor(() => expect(screen.getByText(t('quickAdd.done.notSaved.failed'))).toBeTruthy());
  expect(Alert.alert).toHaveBeenCalled();
  mockFailing = null;
  press(t('quickAdd.done.complete'));
  await save(t('quickAdd.fill.save', { count: 1 }));
  await waitFor(() => expect(screen.getByText(t('quickAdd.done.title', { count: 2 }))).toBeTruthy());
  expect(useSubscriptionsStore.getState().subscriptions.map((s) => s.serviceName).sort()).toEqual(['Netflix', 'Spotify']);
});

it('shows someone who uses the app what they have, and asks whose the next one is', () => {
  useDocumentsStore.setState({ documents: [
    { id: 'd1', userId: 'u', type: 'passport', ownerName: 'יואב', expirationDate: new Date(2030, 1, 1), createdAt: new Date(), updatedAt: new Date() },
    { id: 'd2', userId: 'u', type: 'id_card', ownerName: 'דנה', expirationDate: new Date(2030, 1, 1), createdAt: new Date(), updatedAt: new Date() },
  ] });
  render(<QuickAdd firstTime={false} onLeave={jest.fn()} onFinish={jest.fn()} />);
  expect(screen.getByText(t('quickAdd.pick.pickOne'))).toBeTruthy();
  tick('דרכון, כבר יש: יואב');
  press(t('quickAdd.pick.continue', { count: 1 }));
  // Yoav's is here, so Dana's is the likely one
  expect(screen.getByRole('radio', { name: 'דנה' }).props['aria-checked'] ?? screen.getByRole('radio', { name: 'דנה' }).props.accessibilityState?.checked).toBe(true);
});
