import { act, fireEvent, render, screen } from '@testing-library/react-native';
import type { ComponentType } from 'react';
import CreditsTab from '@/app/(tabs)/credits';
import { WarrantiesList as WarrantiesTab } from '@/components/redeemy/vault/WarrantiesList';
import SubscriptionsTab from '@/app/(tabs)/subscriptions';
import OccasionsTab from '@/app/(tabs)/occasions';
import { DocumentsList as DocumentsTab } from '@/components/redeemy/vault/DocumentsList';
import History from '@/app/history';
import Stores from '@/app/stores';
import { expiryBadge } from '@/lib/expiryBadge';
import i18n, { initI18n } from '@/lib/i18n';
import { useCreditsStore } from '@/stores/creditsStore';
import { useDocumentsStore } from '@/stores/documentsStore';
import { useListViewStore } from '@/stores/listViewStore';
import { useOccasionsStore } from '@/stores/occasionsStore';
import { useSubscriptionsStore } from '@/stores/subscriptionsStore';
import { useWarrantiesStore } from '@/stores/warrantiesStore';
import { useSettingsStore } from '@/stores/settingsStore';
import type { Credit } from '@/types/creditTypes';
import type { Document } from '@/types/documentTypes';
import type { Occasion } from '@/types/occasionTypes';
import type { Subscription } from '@/types/subscriptionTypes';
import type { Warranty } from '@/types/warrantyTypes';

jest.mock('expo-localization', () => ({ getLocales: () => [{ languageCode: 'he' }] }));
jest.mock('@/lib/rtl', () => ({}));
jest.mock('expo-router', () => ({ useRouter: () => ({ push: jest.fn(), back: jest.fn() }) }));
jest.mock('expo-image', () => ({ Image: () => null }));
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

const NOW = new Date(2026, 5, 10, 9, 0);
const day = (year: number, month: number, date: number, hour = 0) => new Date(year, month - 1, date, hour);
const base = { userId: 'u1', createdAt: day(2025, 1, 1), updatedAt: day(2025, 1, 1) };

const credit = (id: string, extra: object) =>
  ({ ...base, id, storeName: id, amount: 5000, currency: 'ILS', category: 'food', status: 'active', reminderDays: 7, ...extra }) as Credit;
const warranty = (id: string, extra: object) =>
  ({ ...base, id, storeName: id, productType: 'laptop', noExpiry: false, expirationDate: day(2027, 1, 1), status: 'active', reminderDays: 7, notes: '', ...extra }) as Warranty;
const subscription = (id: string, extra: object) =>
  ({ ...base, id, serviceName: id, billingCycle: 'monthly', billingDayOfMonth: 20, hasFixedPeriod: false, amountAgorot: 5000, currency: 'ILS', isFree: false, isFreeTrial: false, category: 'ai', status: 'active', reminderDays: 7, notificationIds: [], registrationDate: day(2026, 1, 20), ...extra }) as Subscription;
const occasion = (id: string, extra: object) =>
  ({ ...base, id, name: id, type: 'birthday', eventDate: day(1990, 7, 1), afterSunset: false, useHebrewDate: false, ...extra }) as Occasion;
const document = (id: string, extra: object) =>
  ({ ...base, id, ownerName: id, type: 'passport', expirationDate: day(2027, 1, 1), ...extra }) as Document;

const t = (key: string, options?: Record<string, unknown>) => i18n.t(key, options ?? {});
const search = (key: string, value: string) => fireEvent.changeText(screen.getByPlaceholderText(t(key)), value);

beforeAll(() => initI18n('he'));
beforeEach(() => {
  jest.useFakeTimers({ now: NOW });
  useSettingsStore.setState({ currency: 'ILS', dateFormat: 'DD/MM/YYYY' });
  useCreditsStore.setState({ credits: [], isLoading: false, searchQuery: '' });
  useWarrantiesStore.setState({ warranties: [], isLoading: false });
  useSubscriptionsStore.setState({ subscriptions: [], isLoading: false });
  useOccasionsStore.setState({ occasions: [], isLoading: false });
  useDocumentsStore.setState({ documents: [], isLoading: false });
  useListViewStore.setState({ values: {} });
});
afterEach(() => jest.useRealTimers());

describe('the chip filter resets when its last item leaves the list', () => {
  const cases: [string, ComponentType, () => string, () => void, () => void][] = [
    ['credits', CreditsTab, () => t('category.food'),
      () => useCreditsStore.setState({ credits: [credit('A', {}), credit('B', { category: 'fashion' })] }),
      () => useCreditsStore.setState({ credits: [credit('A', { status: 'redeemed' }), credit('B', { category: 'fashion' })] })],
    ['warranties', WarrantiesTab, () => 'מחשב נייד',
      () => useWarrantiesStore.setState({ warranties: [warranty('A', {}), warranty('B', { productType: 'tv' })] }),
      () => useWarrantiesStore.setState({ warranties: [warranty('A', { status: 'closed' }), warranty('B', { productType: 'tv' })] })],
    ['subscriptions', SubscriptionsTab, () => t('subscriptions.category.ai'),
      () => useSubscriptionsStore.setState({ subscriptions: [subscription('A', {}), subscription('B', { category: 'news' })] }),
      () => useSubscriptionsStore.setState({ subscriptions: [subscription('A', { status: 'cancelled' }), subscription('B', { category: 'news' })] })],
    ['occasions', OccasionsTab, () => t('occasions.types.birthday'),
      () => useOccasionsStore.setState({ occasions: [occasion('A', {}), occasion('B', { type: 'yahrzeit' })] }),
      () => useOccasionsStore.setState({ occasions: [occasion('B', { type: 'yahrzeit' })] })],
    // Documents are filtered by category: a passport is "identity", a driving licence "vehicle"
    ['documents', DocumentsTab, () => t('documents.categories.identity'),
      () => useDocumentsStore.setState({ documents: [document('A', {}), document('B', { type: 'driving_license' })] }),
      () => useDocumentsStore.setState({ documents: [document('B', { type: 'driving_license' })] })],
  ];

  it.each(cases)('%s', (_name, Screen, chip, seed, removeLast) => {
    seed();
    render(<Screen />);
    expect(screen.queryByText(/B/)).toBeTruthy();
    fireEvent.press(screen.getAllByText(chip())[0]); // the chips come before the cards
    expect(screen.queryByText(/B/)).toBeNull();
    act(removeLast);
    expect(screen.queryByText(/B/)).toBeTruthy();
    act(seed); // the old choice does not come back
    expect(screen.queryByText(/B/)).toBeTruthy();
  });
});

describe('empty lists', () => {
  it.each<[string, ComponentType, () => void]>([
    ['credits', CreditsTab, () => useCreditsStore.setState({ isLoading: true })],
    ['warranties', WarrantiesTab, () => useWarrantiesStore.setState({ isLoading: true })],
    ['subscriptions', SubscriptionsTab, () => useSubscriptionsStore.setState({ isLoading: true })],
    ['occasions', OccasionsTab, () => useOccasionsStore.setState({ isLoading: true })],
    ['documents', DocumentsTab, () => useDocumentsStore.setState({ isLoading: true })],
  ])('%s invites to add a first item, but not while loading', (name, Screen, startLoading) => {
    render(<Screen />);
    expect(screen.getByText(t(`${name}.empty.title`))).toBeTruthy();
    act(startLoading);
    expect(screen.queryByText(t(`${name}.empty.title`))).toBeNull();
  });

  it('history tells "nothing found" from "empty"', () => {
    render(<History />);
    expect(screen.getByText(t('history.empty.title'))).toBeTruthy();
    search('history.search', 'x');
    expect(screen.getByText(t('history.noResults'))).toBeTruthy();
  });
});

describe('search', () => {
  it('finds a document by its Hebrew type, own type name and detail', () => {
    useDocumentsStore.setState({
      documents: [document('Dana', {}), document('Noa', { type: 'other', customTypeName: 'דרכון זר', typeDetail: 'פורטוגל' })],
    });
    render(<DocumentsTab />);
    search('documents.search', 'דרכון ');
    expect(screen.getByText('Dana')).toBeTruthy();
    search('documents.search', 'פורטוגל');
    expect(screen.queryByText('Dana')).toBeNull();
    expect(screen.getByText('Noa')).toBeTruthy();
  });
});

describe('stores', () => {
  it('shows a separate total for each currency', () => {
    useCreditsStore.setState({
      credits: [credit('1', { storeName: 'Zara', currency: 'USD', amount: 10000 }), credit('2', { storeName: 'Zara' })],
    });
    render(<Stores />);
    expect(screen.getByText('$100.00 + ₪50.00')).toBeTruthy();
    expect(screen.getByText('שני זיכויים פעילים')).toBeTruthy();
  });
});

describe('a warranty is valid through its last day', () => {
  const lastDay = () => useWarrantiesStore.setState({ warranties: [warranty('KSP', { expirationDate: day(2026, 6, 10, 6) })] });

  it('is in the tab, and not in the history, until midnight', () => {
    lastDay();
    const tab = render(<WarrantiesTab />);
    expect(tab.getByText('KSP')).toBeTruthy();
    expect(tab.getByText(t('badge.today'))).toBeTruthy();
    tab.unmount();
    render(<History />);
    expect(screen.queryByText('KSP')).toBeNull();
  });

  it('is in the history, and not in the tab, the day after', () => {
    jest.setSystemTime(day(2026, 6, 11, 0));
    lastDay();
    const tab = render(<WarrantiesTab />);
    expect(tab.queryByText('KSP')).toBeNull();
    tab.unmount();
    render(<History />);
    expect(screen.getByText('KSP')).toBeTruthy();
  });
});

describe('history filters and sorting', () => {
  beforeEach(() => {
    useWarrantiesStore.setState({
      warranties: [
        warranty('Old', { status: 'closed', closedAt: day(2024, 1, 1), brand: 'Fender', category: 'food' }),
        warranty('New', { status: 'closed', closedAt: day(2026, 6, 2) }),
      ],
    });
    useSubscriptionsStore.setState({
      subscriptions: [
        // As they arrive from a listener that doesn't convert expiredAt
        subscription('Sub1', { status: 'expired', expiredAt: { toDate: () => day(2026, 6, 1) } }),
        subscription('Sub2', { status: 'expired', expiredAt: { toDate: () => day(2024, 6, 1) } }),
      ],
    });
    render(<History />);
  });
  const names = () => screen.queryAllByText(/^(Old|New|Sub1|Sub2)$/).map((node) => node.props.children);

  it('shows everything, newest first in each section', () => {
    expect(names()).toEqual(['New', 'Old', 'Sub1', 'Sub2']);
  });

  it('applies the date range', () => {
    fireEvent.press(screen.getByTestId('icon-filter-outline'));
    fireEvent.press(screen.getByText(t('history.dateRange.thisMonth')));
    expect(names()).toEqual(['New', 'Sub1']);
  });

  it('offers a category for credits only, and drops it with the type', () => {
    act(() => useCreditsStore.setState({ credits: [credit('Cafe', { status: 'redeemed', redeemedAt: NOW }), credit('Shop', { status: 'redeemed', redeemedAt: NOW, category: 'fashion' })] }));
    const shops = () => screen.queryAllByText(/^(Cafe|Shop)$/).map((node) => node.props.children);
    fireEvent.press(screen.getByTestId('icon-filter-outline'));
    expect(screen.queryByText(t('history.filter.category'))).toBeNull();
    fireEvent.press(screen.getByText(t('history.filter.typeCredits')));
    fireEvent.press(screen.getAllByText(t('category.food')).at(-1)!); // the chips come after the cards
    expect(shops()).toEqual(['Cafe']);
    expect(names()).toEqual([]);
    fireEvent.press(screen.getByText(t('history.filter.typeAll')));
    expect(shops()).toHaveLength(2);
    expect(names()).toHaveLength(4);
  });

  it('searches the brand and the Hebrew product type of warranties', () => {
    search('history.search', 'fender ');
    expect(names()).toEqual(['Old']);
    search('history.search', 'מחשב נייד');
    expect(names()).toEqual(['New', 'Old']);
  });

  it('sorts warranties by store name', () => {
    act(() => useWarrantiesStore.setState({
      warranties: [
        warranty('New', { status: 'closed', closedAt: day(2024, 1, 1) }),
        warranty('Old', { status: 'closed', closedAt: day(2026, 6, 2) }),
      ],
    }));
    expect(names().slice(0, 2)).toEqual(['Old', 'New']);
    fireEvent.press(screen.getByTestId('icon-swap-vertical-outline'));
    fireEvent.press(screen.getByText(t('history.sort.storeAZ')));
    expect(names().slice(0, 2)).toEqual(['New', 'Old']);
  });
});

describe('cards', () => {
  it('an occasion shows "today" and the years it marks', () => {
    useOccasionsStore.setState({ occasions: [occasion('Dana', { eventDate: day(1990, 6, 10) })] });
    render(<OccasionsTab />);
    expect(screen.getByText(t('occasions.today'))).toBeTruthy();
    expect(screen.getByText(t('occasions.yearsCount', { count: 36 }))).toBeTruthy();
  });

  it('a subscription waiting for "did you renew?" shows no next billing date', () => {
    useSubscriptionsStore.setState({
      subscriptions: [subscription('Gym', { billingCycle: 'annual', renewalType: 'manual', nextBillingDate: day(2026, 6, 1) })],
    });
    render(<SubscriptionsTab />);
    expect(screen.getByText(t('subscriptionCard.needsRenewal'))).toBeTruthy();
    expect(screen.queryByText(/החיוב הבא/)).toBeNull();
  });

  it('the subscriptions total matches the discounted price on the card', () => {
    useSubscriptionsStore.setState({
      subscriptions: [subscription('TV', { specialPeriodType: 'discounted', specialPeriodPriceAgorot: 1000, trialEndsDate: day(2026, 9, 1) })],
    });
    render(<SubscriptionsTab />);
    expect(screen.getByLabelText('₪10 לחודש')).toBeTruthy();
    expect(screen.getByLabelText('₪120 בשנה')).toBeTruthy();
  });

  it('a subscription still in its free trial is not called free', () => {
    useSubscriptionsStore.setState({
      subscriptions: [subscription('TV', { isFreeTrial: true, specialPeriodType: 'trial', amountAgorot: 0, priceAfterTrialAgorot: 3990, trialEndsDate: day(2026, 9, 1) })],
    });
    render(<SubscriptionsTab />);
    expect(screen.queryByText(t('subscriptions.allFree'))).toBeNull();
  });

  it('says so when every subscription is free', () => {
    useSubscriptionsStore.setState({ subscriptions: [subscription('Free', { isFree: true, amountAgorot: 0 })] });
    render(<SubscriptionsTab />);
    expect(screen.getByText(t('subscriptions.allFree'))).toBeTruthy();
  });

  it('the credits total sums the active credits per currency', () => {
    useCreditsStore.setState({
      credits: [
        credit('A', {}),
        credit('B', { amount: 2550 }),
        credit('C', { currency: 'USD', amount: 10000 }),
        credit('D', { status: 'redeemed' }),
      ],
    });
    render(<CreditsTab />);
    expect(screen.getByLabelText('₪75.50 + $100 ב-3 זיכויים')).toBeTruthy();
  });

  it.each([
    ['later today', day(2026, 6, 10, 18), 'יום אחרון'],
    ['tomorrow evening', day(2026, 6, 11, 18), 'נותר יום אחד'],
    ['yesterday evening', day(2026, 6, 9, 18), 'פג תוקף'],
    ['2 days', day(2026, 6, 12), 'נותרו יומיים'],
    ['8 days', day(2026, 6, 18, 8), 'נותרו 8 ימים'],
    ['31 days', day(2026, 7, 11, 8), 'נותרו 4 שבועות'],
    ['a day less than a year', day(2027, 6, 9), 'נותרה כמעט שנה'],
    ['a year and a day', day(2027, 6, 11), 'נותרה שנה'],
    ['almost two years', day(2028, 5, 8), 'נותרו כמעט שנתיים'],
  ])('expiry badge: %s', (_name, date, expected) => {
    expect(expiryBadge(date, i18n.t).text).toBe(expected);
  });
});
