import { fireEvent, render, screen } from '@testing-library/react-native';
import HomeScreen from '@/app/(tabs)/index';
import i18n, { initI18n } from '@/lib/i18n';
import { useAuthStore } from '@/stores/authStore';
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
let mockBannerVisible = false;
jest.mock('@/components/redeemy/ReminderBanner', () => ({
  ReminderBanner: ({ onVisible }: { onVisible?: (visible: boolean) => void }) => {
    require('react').useEffect(() => onVisible?.(mockBannerVisible), [onVisible]);
    return null;
  },
}));
let mockRemindersOn = true;
jest.mock('@/hooks/useReminderPermission', () => ({ useRemindersOn: () => mockRemindersOn }));
jest.mock('@/lib/firestoreDocuments', () => ({ updateDocument: jest.fn(async () => {}) }));
jest.mock('@/lib/firestoreCredits', () => ({ updateCredit: jest.fn(async () => {}) }));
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
    expect(mockPush).toHaveBeenCalledWith('/quick-add');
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

  it('shows a passport whose reminder is near although it expires later', () => {
    // Half a year before 20 January is 24 July: 44 days from now
    useDocumentsStore.setState({ documents: [document('Noa', { expirationDate: day(1, 20, 2027) }), document('Dan', { expirationDate: day(6, 1, 2030) })] });
    render(<HomeScreen />);
    expect(screen.getByText(/Noa/)).toBeTruthy();
    expect(screen.getByText(/נזכיר ב־24\/07\/2026/)).toBeTruthy();
    expect(screen.queryByText(/Dan/)).toBeNull();
  });

  describe('suggests one thing to complete at a time', () => {
    const undated = document('Noa', { type: 'id_card', noExpiry: true, dateMissing: true, createdAt: day(6, 9) });
    const unpictured = document('Dan', { type: 'driving_license', expirationDate: day(6, 1, 2030), createdAt: day(6, 9) });
    const dateQuestion = 'עד מתי תעודת הזהות בתוקף?';
    const photoTitle = 'אין עדיין תמונה של רישיון הנהיגה';
    beforeEach(() => {
      mockBannerVisible = false;
      useSettingsStore.setState({ dismissedSuggestions: [] });
      useAuthStore.setState({ currentUser: { uid: 'u1' } as never });
      useDocumentsStore.setState({ documents: [unpictured, undated] });
    });

    it('a missing date, then a photo, and neither again after "not now"', () => {
      render(<HomeScreen />);
      expect(screen.getByText(dateQuestion)).toBeTruthy();
      expect(screen.queryByText(photoTitle)).toBeNull();
      expect(screen.queryByText(t('home.suggest.subscriptions'))).toBeNull();
      fireEvent.press(screen.getByText(t('home.nudge.notNow')));
      expect(screen.getByText(photoTitle)).toBeTruthy();
      fireEvent.press(screen.getByText(t('home.nudge.addPhoto')));
      expect(mockPush).toHaveBeenCalledWith('/add-document?documentId=Dan&step=photo');
      fireEvent.press(screen.getByText(t('home.nudge.notNow')));
      expect(screen.queryByText(photoTitle)).toBeNull();
      expect(screen.getByText(t('home.suggest.subscriptions'))).toBeTruthy();
    });

    it('nothing while reminders are off', () => {
      mockBannerVisible = true;
      mockRemindersOn = false;
      render(<HomeScreen />);
      // And no promise to remind
      expect(screen.queryByText(/נזכיר/)).toBeNull();
      mockRemindersOn = true;
      expect(screen.queryByText(dateQuestion)).toBeNull();
      expect(screen.queryByText(t('home.suggest.subscriptions'))).toBeNull();
    });

    it("nothing about a relative's items, or a document kept for long without a photo", () => {
      useDocumentsStore.setState({ documents: [{ ...undated, userId: 'other' }, { ...unpictured, createdAt: day(1, 1) }] });
      render(<HomeScreen />);
      expect(screen.queryByText(t('home.nudge.notNow'))).toBeNull();
    });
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
