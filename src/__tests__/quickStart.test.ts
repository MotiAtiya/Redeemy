import { SUBSCRIPTION_CATEGORIES } from '@/constants/subscriptionCategories';
import { getCategoryForService } from '@/data/subscriptionServices';
import { buildHomeEntries } from '@/lib/homeTimeline';
import {
  canSaveQuick,
  EMPTY_ANSWER,
  providerLabel,
  QUICK_GROUPS,
  QUICK_ITEMS,
  quickBirthdayDetails,
  quickCreditDetails,
  quickDocumentDetails,
  quickExisting,
  quickMissing,
  quickSubscriptionDetails,
  type QuickAnswer,
} from '@/lib/quickStart';
import { upcomingReminders } from '@/lib/reminders/upcoming';
import { useSettingsStore } from '@/stores/settingsStore';
import { getNextChargeDate } from '@/lib/subscriptionUtils';
import he from '@/locales/he.json';
import en from '@/locales/en.json';
import type { Document } from '@/types/documentTypes';
import type { Occasion } from '@/types/occasionTypes';
import { SubscriptionBillingCycle, SubscriptionStatus, type Subscription } from '@/types/subscriptionTypes';

jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

const NOW = new Date(2026, 11, 31, 10, 0);
const saved = { id: 'x', userId: 'u', createdAt: NOW, updatedAt: NOW };
const item = (id: string) => QUICK_ITEMS.find((i) => i.id === id)!;
const answer = (change: Partial<QuickAnswer> = {}): QuickAnswer => ({ ...EMPTY_ANSWER, ...change });

beforeEach(() => jest.useFakeTimers().setSystemTime(NOW));
afterEach(() => jest.useRealTimers());

describe('what each item needs', () => {
  it('saves a document without its date, and says it is missing', () => {
    expect(quickMissing(item('passport'), answer())).toBe('date');
    expect(canSaveQuick(item('passport'), answer())).toBe(true);
    expect(quickMissing(item('passport'), answer({ date: NOW }))).toBeNull();
    // Someone else's, and not said whose
    expect(canSaveQuick(item('passport'), answer({ date: NOW, otherName: true }))).toBe(false);
  });

  it('never saves a price, a provider or a birthday that was not given', () => {
    expect(canSaveQuick(item('Netflix'), answer())).toBe(false);
    expect(canSaveQuick(item('Netflix'), answer({ price: '54.90' }))).toBe(true);
    expect(quickMissing(item('cell'), answer({ price: '50' }))).toBe('provider');
    expect(canSaveQuick(item('cell'), answer({ price: '50' }))).toBe(false);
    expect(quickMissing(item('birthday'), answer({ name: 'אבא' }))).toBe('date');
    expect(canSaveQuick(item('birthday'), answer({ name: 'אבא' }))).toBe(false);
  });

  it('takes "no expiry" as the answer about a credit', () => {
    const given = answer({ name: 'פוקס', price: '200' });
    expect(quickMissing(item('credit'), given)).toBe('date');
    expect(canSaveQuick(item('credit'), given)).toBe(true);
    expect(quickMissing(item('credit'), { ...given, noExpiry: true })).toBeNull();
  });
});

describe('what is saved', () => {
  it('stores a document with its expiry at noon', () => {
    expect(quickDocumentDetails('passport', new Date(2031, 4, 2, 0, 0), 'Noa'))
      .toEqual({ type: 'passport', ownerName: 'Noa', expirationDate: new Date(2031, 4, 2, 12, 0) });
  });

  it('never gives an undated document a date: older versions show no expiry, and nothing reminds of it', () => {
    const doc = { ...saved, ...quickDocumentDetails('id_card', null, 'Noa') } as Document;
    expect(doc).toMatchObject({ noExpiry: true, dateMissing: true });
    expect(upcomingReminders({ documents: [doc] }, useSettingsStore.getState(), { now: NOW })).toEqual([]);
    expect(buildHomeEntries({ credits: [], subscriptions: [], warranties: [], documents: [doc], occasions: [] }, NOW)).toEqual([]);
  });

  it('stores a subscription month to month without making up its billing day', () => {
    const details = quickSubscriptionDetails('Netflix', 5490, 'ILS', 3);
    expect(details).toMatchObject({
      serviceName: 'Netflix', category: 'entertainment', currency: 'ILS', status: SubscriptionStatus.ACTIVE,
      isFree: false, isFreeTrial: false, billingCycle: SubscriptionBillingCycle.MONTHLY, amountAgorot: 5490,
      hasFixedPeriod: false, reminderDays: 3,
    });
    expect(details.billingDayOfMonth).toBeUndefined();
    expect(getNextChargeDate({ ...saved, ...details } as Subscription)).toBeNull();
  });

  it('keeps the category it is given, even for a name the service list does not know', () => {
    expect(quickSubscriptionDetails('ביטוח משלים מכבי', 4500, 'ILS', 3, 'health')).toMatchObject({ category: 'health' });
  });

  it('marks a birthday by the calendar its date was given in', () => {
    const hebrew = quickBirthdayDetails(answer({ name: ' אבא ', calendar: 'hebrew', hebrew: { day: 12, month: 11, year: 5720 } }));
    expect(hebrew).toMatchObject({ type: 'birthday', name: 'אבא', useHebrewDate: true, hebrewDay: 12, hebrewMonth: 11, afterSunset: false });
    const occasion = { ...saved, ...hebrew } as Occasion;
    // 12 Shevat 5787 is 20 January; reminded of the evening before
    const [first] = upcomingReminders({ occasions: [occasion] }, useSettingsStore.getState(), { now: NOW });
    expect([first.purpose, first.date.getMonth(), first.date.getDate()]).toEqual(['start', 0, 19]);

    const gregorian = quickBirthdayDetails(answer({ name: 'נועה', date: new Date(2010, 4, 12) }));
    expect(gregorian).toMatchObject({ useHebrewDate: false, eventDate: new Date(2010, 4, 12, 12) });
    expect(gregorian.hebrewDay).toBeUndefined();
  });

  it('tells a credit that never expires from one whose date is missing', () => {
    const given = answer({ name: 'פוקס', price: '200' });
    const undated = quickCreditDetails(given, 'ILS', 7, 'fashion');
    expect(undated).toMatchObject({ storeName: 'פוקס', amount: 20000, dateMissing: true });
    const forever = quickCreditDetails({ ...given, noExpiry: true }, 'ILS', 7, 'fashion');
    expect([forever.expirationDate, forever.dateMissing]).toEqual([undefined, undefined]);
  });
});

describe('the list', () => {
  it('has a known category and its own wording for every bill and service', () => {
    const categories = SUBSCRIPTION_CATEGORIES.map((c) => c.id);
    for (const group of Object.values(QUICK_GROUPS)) {
      expect(categories).toContain(group.category);
      for (const locale of [he, en]) {
        expect(locale.quickAdd.groups[group.id].label).toBeTruthy();
        expect(locale.quickAdd.groups[group.id].name).toContain('{{provider}}');
      }
    }
    for (const i of QUICK_ITEMS) if (i.kind === 'service') expect(getCategoryForService(i.name)).not.toBeNull();
  });

  it('names a provider in the app language', () => {
    const [bezeq] = QUICK_GROUPS.internet.providers;
    expect([providerLabel(bezeq, 'he'), providerLabel(bezeq, 'en')]).toEqual(['בזק', 'Bezeq']);
  });

  it('knows what is already saved, and does not take a phone line for the internet', () => {
    const doc = (type: string, ownerName: string) => ({ ...saved, type, ownerName }) as Document;
    const sub = (serviceName: string, category: string, status = SubscriptionStatus.ACTIVE) =>
      ({ ...saved, serviceName, category, status }) as Subscription;
    const lists = {
      documents: [doc('passport', 'דנה'), doc('passport', 'דנה'), doc('id_card', 'יואב')],
      subscriptions: [sub('פרטנר', 'communication'), sub('netflix', 'entertainment'), sub('Spotify', 'entertainment', SubscriptionStatus.CANCELLED)],
    };
    expect(quickExisting(item('passport'), lists)).toEqual(['דנה']);
    expect(quickExisting(item('cell'), lists)).toEqual(['פרטנר']);
    expect(quickExisting(item('internet'), lists)).toEqual([]);
    expect(quickExisting(item('Netflix'), lists)).toBe(true);
    expect(quickExisting(item('Spotify'), lists)).toBe(false);
  });
});
