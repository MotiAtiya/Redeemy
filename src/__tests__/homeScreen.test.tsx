import { fireEvent, render, screen } from '@testing-library/react-native';
import HomeScreen from '@/app/(tabs)/index';
import i18n, { initI18n } from '@/lib/i18n';
import { useCreditsStore } from '@/stores/creditsStore';
import { useDocumentsStore } from '@/stores/documentsStore';
import { useOccasionsStore } from '@/stores/occasionsStore';
import { useSettingsStore } from '@/stores/settingsStore';
import { useSubscriptionsStore } from '@/stores/subscriptionsStore';
import { useWarrantiesStore } from '@/stores/warrantiesStore';
import type { Credit } from '@/types/creditTypes';
import type { Document } from '@/types/documentTypes';
import type { Subscription } from '@/types/subscriptionTypes';

const mockPush = jest.fn();
jest.mock('expo-localization', () => ({ getLocales: () => [{ languageCode: 'he' }] }));
jest.mock('@/lib/rtl', () => ({}));
jest.mock('expo-router', () => ({
  useRouter: () => ({ push: mockPush, back: jest.fn() }),
  useFocusEffect: (effect: () => void) => require('react').useEffect(effect, []),
}));
jest.mock('@expo/vector-icons', () => {
  const { Text } = require('react-native');
  return { Ionicons: ({ name }: { name: string }) => <Text testID={`icon-${name}`} /> };
});
jest.mock('react-native-safe-area-context', () => ({
  SafeAreaView: require('react-native').View,
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));
jest.mock('@/components/redeemy/ReminderBanner', () => ({ ReminderBanner: () => null }));
jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

// Wednesday 10 June 2026
const NOW = new Date(2026, 5, 10, 9, 0);
const day = (month: number, date: number, year = 2026) => new Date(year, month - 1, date, 12);
const base = { userId: 'u1', createdAt: day(1, 1), updatedAt: day(1, 1) };

const credit = (id: string, extra: object = {}) =>
  ({ ...base, id, storeName: id, amount: 5000, currency: 'ILS', category: 'food', status: 'active', reminderDays: 7, expirationDate: day(6, 12), ...extra }) as Credit;
const subscription = (id: string, extra: object = {}) =>
  ({ ...base, id, serviceName: id, billingCycle: 'monthly', billingDayOfMonth: 11, hasFixedPeriod: false, amountAgorot: 5000, currency: 'ILS', isFree: false, isFreeTrial: false, category: 'ai', status: 'active', reminderDays: 7, ...extra }) as Subscription;
const document = (id: string, extra: object = {}) =>
  ({ ...base, id, ownerName: id, type: 'passport', expirationDate: day(7, 20), ...extra }) as Document;

const t = (key: string, options?: Record<string, unknown>) => i18n.t(key, options ?? {});

beforeAll(() => initI18n('he'));
beforeEach(() => {
  jest.useFakeTimers({ now: NOW });
  mockPush.mockClear();
  useSettingsStore.setState({ currency: 'ILS', dateFormat: 'DD/MM/YYYY' });
  useCreditsStore.setState({ credits: [], isLoading: false });
  useWarrantiesStore.setState({ warranties: [], isLoading: false });
  useSubscriptionsStore.setState({ subscriptions: [], isLoading: false });
  useOccasionsStore.setState({ occasions: [], isLoading: false });
  useDocumentsStore.setState({ documents: [], isLoading: false });
});
afterEach(() => jest.useRealTimers());

describe('home screen', () => {
  it('welcomes a new user and offers to add the first item', () => {
    render(<HomeScreen />);
    expect(screen.getByText(t('home.empty.title'))).toBeTruthy();
    fireEvent.press(screen.getByText(t('home.empty.action')));
    expect(screen.getByText(t('home.add.title'))).toBeTruthy();
  });

  it('shows what is coming this week, and never a monthly billing day', () => {
    useCreditsStore.setState({ credits: [credit('Zara')] });
    useSubscriptionsStore.setState({ subscriptions: [subscription('Netflix')] });
    render(<HomeScreen />);
    expect(screen.getByText(t('home.section.week'))).toBeTruthy();
    expect(screen.getByText(/Zara/)).toBeTruthy();
    expect(screen.queryByText(/Netflix/)).toBeNull();
    expect(screen.getByText(t('home.footer'))).toBeTruthy();
  });

  it('says "last day" for a credit on its last day, and how long is left otherwise', () => {
    useCreditsStore.setState({ credits: [credit('Zara', { expirationDate: day(6, 10) }), credit('Fox', { expirationDate: day(6, 12) })] });
    render(<HomeScreen />);
    expect(screen.getByText('יום אחרון')).toBeTruthy();
    expect(screen.getByText('הזיכוי פג בעוד יומיים')).toBeTruthy();
  });

  it('opens an item with nothing more to do straight away', () => {
    useCreditsStore.setState({ credits: [credit('Zara')] });
    render(<HomeScreen />);
    fireEvent.press(screen.getByText(/Zara/));
    expect(mockPush).toHaveBeenCalledWith('/credit/Zara');
  });

  it('shows the actions of an item that has more, on a tap', () => {
    useSubscriptionsStore.setState({
      subscriptions: [subscription('Spotify', { hasFixedPeriod: true, commitmentEndDate: day(6, 14), link: 'https://spotify.com' })],
    });
    render(<HomeScreen />);
    expect(screen.queryByText(t('home.action.manage'))).toBeNull();
    fireEvent.press(screen.getByText(/Spotify/));
    expect(screen.getByText(t('home.action.manage'))).toBeTruthy();
    fireEvent.press(screen.getByText(t('home.action.open')));
    expect(mockPush).toHaveBeenCalledWith('/subscription/Spotify');
  });

  it('says when the week is quiet, and suggests something to add', () => {
    useDocumentsStore.setState({ documents: [document('Noa')] });
    render(<HomeScreen />);
    expect(screen.getByText(t('home.quiet.title'))).toBeTruthy();
    expect(screen.getByText(t('home.section.later'))).toBeTruthy();
    expect(screen.getByText(t('home.suggest.subscriptions'))).toBeTruthy();
  });

  it('shows what was saved this year', () => {
    useCreditsStore.setState({ credits: [credit('Zara', { status: 'redeemed', redeemedAt: day(3, 1), amount: 124000 })] });
    render(<HomeScreen />);
    const chip = t('home.savings.chip', { amount: '₪1,240.00' });
    expect(screen.getByText(chip)).toBeTruthy();
    fireEvent.press(screen.getByText(chip));
    expect(screen.getByText(t('home.savings.credits'))).toBeTruthy();
  });
});
