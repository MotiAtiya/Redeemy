import { buildHomeEntries, buildMonthGrid, buildWeekStrip, groupHomeEntries, LATER_LIMIT, type HomeLists } from '@/lib/homeTimeline';
import { chargesSkipped, computeSavings } from '@/lib/savings';
import { CreditStatus, type Credit } from '@/types/creditTypes';
import type { Document } from '@/types/documentTypes';
import type { Occasion } from '@/types/occasionTypes';
import { SubscriptionBillingCycle, SubscriptionStatus, type Subscription } from '@/types/subscriptionTypes';
import { WarrantyStatus, type Warranty } from '@/types/warrantyTypes';

// Monday 15 June 2026, mid-morning. The subscription and occasion helpers read the clock.
const NOW = new Date(2026, 5, 15, 10, 0);
const on = (month: number, day: number, year = 2026) => new Date(year, month, day, 12);

beforeEach(() => {
  jest.useFakeTimers();
  jest.setSystemTime(NOW);
});
afterEach(() => jest.useRealTimers());

const credit = (o: Partial<Credit> = {}) =>
  ({ id: 'c', storeName: 'Zara', amount: 2000, status: CreditStatus.ACTIVE, expirationDate: on(5, 18), ...o }) as Credit;
const sub = (o: Partial<Subscription> = {}) =>
  ({
    id: 's', serviceName: 'Netflix', billingCycle: SubscriptionBillingCycle.MONTHLY, amountAgorot: 5000,
    isFree: false, isFreeTrial: false, billingDayOfMonth: 16, status: SubscriptionStatus.ACTIVE, ...o,
  }) as Subscription;
const warranty = (o: Partial<Warranty> = {}) =>
  ({ id: 'w', storeName: 'KSP', status: WarrantyStatus.ACTIVE, noExpiry: false, expirationDate: on(6, 1), ...o }) as Warranty;
const doc = (o: Partial<Document> = {}) =>
  ({ id: 'd', type: 'passport', ownerName: 'Noa', expirationDate: on(7, 1), ...o }) as Document;
const occasion = (o: Partial<Occasion> = {}) =>
  ({ id: 'o', type: 'birthday', name: 'Noa', eventDate: on(5, 20, 1990), afterSunset: false, useHebrewDate: false, ...o }) as Occasion;

const lists = (o: Partial<HomeLists>): HomeLists =>
  ({ credits: [], subscriptions: [], warranties: [], documents: [], occasions: [], ...o });
const keys = (o: Partial<HomeLists>) => buildHomeEntries(lists(o), NOW).map((e) => `${e.key}@${e.days}`);

describe('buildHomeEntries', () => {
  it('collects the dated items of all five lists, nearest first', () => {
    expect(keys({
      credits: [credit()],
      warranties: [warranty()],
      documents: [doc()],
      occasions: [occasion()],
    })).toEqual(['credit:c@3', 'occasion:o@5', 'warranty:w@16', 'document:d@47']);
  });

  it('never shows a monthly billing day', () => {
    expect(keys({ subscriptions: [sub()] })).toEqual([]);
  });

  it('shows a commitment end, a trial end and an annual renewal', () => {
    expect(keys({
      subscriptions: [
        sub({ id: 'commit', hasFixedPeriod: true, commitmentEndDate: on(5, 25) }),
        sub({ id: 'trial', isFreeTrial: true, specialPeriodType: 'trial', amountAgorot: 0, trialEndsDate: on(5, 22) }),
        sub({ id: 'annual', billingCycle: SubscriptionBillingCycle.ANNUAL, nextBillingDate: on(8, 1) }),
      ],
    })).toEqual(['subscription:trial@7', 'subscription:commit@10', 'subscription:annual@78']);
  });

  it('skips free, cancelled and ended items, and items with no expiry', () => {
    expect(keys({
      credits: [credit({ status: CreditStatus.REDEEMED }), credit({ id: 'nodate', expirationDate: undefined })],
      subscriptions: [sub({ isFree: true }), sub({ status: SubscriptionStatus.CANCELLED, hasFixedPeriod: true, commitmentEndDate: on(5, 25) })],
      warranties: [warranty({ noExpiry: true }), warranty({ id: 'closed', status: WarrantyStatus.CLOSED })],
      documents: [doc({ noExpiry: true })],
    })).toEqual([]);
  });

  it('keeps an expired document for a month, to be renewed', () => {
    expect(keys({ documents: [doc({ id: 'recent', expirationDate: on(5, 1) }), doc({ id: 'old', expirationDate: on(3, 1) })] }))
      .toEqual(['document:recent@-14']);
    expect(buildHomeEntries(lists({ documents: [doc({ expirationDate: on(5, 1) })] }), NOW)[0].tone).toBe('danger');
  });

  it('leaves out what is more than four months away', () => {
    expect(keys({ documents: [doc({ type: 'id_card', expirationDate: on(11, 1) })] })).toEqual([]);
  });

  it('shows a club benefit during its month only, until the month ends', () => {
    const club = (perkMonth: number) =>
      sub({ id: `club${perkMonth}`, category: 'loyalty', isFree: true, noReviewReminder: true, perkType: 'birthday', perkMonth });
    expect(keys({ subscriptions: [club(6), club(7)] })).toEqual(['subscription:club6:perk@15']);
    expect(keys({ subscriptions: [{ ...club(6), status: SubscriptionStatus.CANCELLED }] })).toEqual([]);
  });
});

describe('a document to renew long before it ends', () => {
  const NOW = new Date(2026, 5, 10, 9);
  const passport = (id: string, expirationDate: Date) =>
    ({ id, userId: 'u', type: 'passport', ownerName: id, expirationDate, createdAt: NOW, updatedAt: NOW }) as never;
  const lists = (documents: never[], occasions: never[] = []) => ({ credits: [], subscriptions: [], warranties: [], documents, occasions });

  it('shows when its reminder is near, and stays after it came', () => {
    const near = passport('near', new Date(2027, 0, 20, 12));
    const due = passport('due', new Date(2026, 10, 20, 12));
    const far = passport('far', new Date(2030, 0, 1, 12));
    const reminders = new Map([['near', new Date(2026, 6, 24, 9)], ['due', new Date(2026, 9, 21, 9)], ['far', new Date(2029, 6, 5, 9)]]);
    const entries = buildHomeEntries(lists([near, due, far]), NOW, reminders);
    expect(entries.map((e) => [e.key, 'remindOn' in e, 'isDue' in e]))
      .toEqual([['document:due', false, true], ['document:near', true, false]]);
  });

  it('is not pushed out by six nearer dates that matter later', () => {
    const birthdays = Array.from({ length: 6 }, (_, i) => ({
      id: `b${i}`, userId: 'u', type: 'birthday', name: 'x', eventDate: new Date(2000, 8, i + 1, 12), afterSunset: false, useHebrewDate: false,
      createdAt: NOW, updatedAt: NOW,
    })) as never[];
    const near = passport('near', new Date(2027, 0, 20, 12));
    const entries = buildHomeEntries(lists([near], birthdays), NOW, new Map([['near', new Date(2026, 6, 24, 9)]]));
    const [later] = groupHomeEntries(entries);
    expect(later.entries).toHaveLength(6);
    expect(later.entries[5].key).toBe('document:near');
  });
});

describe('groupHomeEntries', () => {
  it('splits into this week, this month and a few beyond, without empty sections', () => {
    const entries = buildHomeEntries(lists({
      credits: [credit()],
      documents: Array.from({ length: LATER_LIMIT + 2 }, (_, i) => doc({ id: `d${i}`, expirationDate: on(7, 1 + i) })),
    }), NOW);
    const sections = groupHomeEntries(entries);
    expect(sections.map((s) => [s.key, s.entries.length])).toEqual([['week', 1], ['later', LATER_LIMIT]]);
  });
});

describe('buildWeekStrip', () => {
  it('marks each day with the loudest tone on it', () => {
    const entries = buildHomeEntries(lists({
      credits: [credit({ expirationDate: on(5, 16) })],
      occasions: [occasion({ eventDate: on(5, 16, 1990) }), occasion({ id: 'o2', eventDate: on(5, 20, 1990) })],
    }), NOW);
    const strip = buildWeekStrip(entries, NOW);
    expect(strip).toHaveLength(7);
    expect(strip.map((d) => d.tone)).toEqual([null, 'danger', null, null, null, 'accent', null]);
    expect(strip[1].count).toBe(2);
    expect(strip[0].date.getDate()).toBe(15);
  });
});

describe('buildMonthGrid', () => {
  it('fills whole weeks from Sunday around this month, with the same marks as the week', () => {
    const entries = buildHomeEntries(lists({ credits: [credit({ expirationDate: on(5, 16) })] }), NOW);
    const { month, days } = buildMonthGrid(entries, NOW);
    expect(month.getMonth()).toBe(5);
    // 1 June 2026 is a Monday: from Sunday 31 May to Saturday 4 July
    expect(days).toHaveLength(35);
    expect(days[0].date.getDate()).toBe(31);
    expect(days[0].inMonth).toBe(false);
    expect(days[34].date.getDate()).toBe(4);
    const today = days.find((d) => d.offset === 0)!;
    expect(today.date.getDate()).toBe(15);
    expect(days.find((d) => d.offset === 1)!.tone).toBe('danger');
    // Days already gone carry nothing
    expect(days.filter((d) => d.offset < 0).every((d) => d.count === 0)).toBe(true);
  });

  it('moves to a later month', () => {
    const { month, days } = buildMonthGrid([], NOW, 2);
    expect(month.getMonth()).toBe(7);
    expect(days.filter((d) => d.inMonth)).toHaveLength(31);
    expect(days[0].date.getDay()).toBe(0);
  });
});

describe('savings', () => {
  it('counts credits used this year, at what was left on them', () => {
    const s = computeSavings([
      credit({ status: CreditStatus.REDEEMED, redeemedAt: on(2, 1), amount: 3000 }),
      credit({ status: CreditStatus.REDEEMED, redeemedAt: on(11, 1, 2025), amount: 9900 }),
      credit({ amount: 5000 }),
    ], [], NOW);
    expect(s.credits).toEqual({ ILS: 3000 });
    expect(s.total).toEqual({ ILS: 3000 });
  });

  it('counts the monthly charges skipped since a cancellation, this year only', () => {
    expect(chargesSkipped(sub({ status: SubscriptionStatus.CANCELLED, cancelledAt: on(2, 10) }), NOW)).toBe(3);
    expect(chargesSkipped(sub({ status: SubscriptionStatus.CANCELLED, cancelledAt: on(10, 10, 2025) }), NOW)).toBe(6);
    expect(chargesSkipped(sub({ status: SubscriptionStatus.CANCELLED, cancelledAt: on(5, 1) }), NOW)).toBe(0);
  });

  it('counts an annual renewal that did not happen', () => {
    const annual = { billingCycle: SubscriptionBillingCycle.ANNUAL, status: SubscriptionStatus.EXPIRED };
    expect(chargesSkipped(sub({ ...annual, nextBillingDate: on(3, 1), expiredAt: on(2, 1) }), NOW)).toBe(1);
    expect(chargesSkipped(sub({ ...annual, nextBillingDate: on(8, 1), expiredAt: on(2, 1) }), NOW)).toBe(0);
  });

  it('keeps currencies apart and ignores free subscriptions', () => {
    const s = computeSavings(
      [credit({ status: CreditStatus.REDEEMED, redeemedAt: on(4, 1), amount: 1000, currency: 'USD' })],
      [
        sub({ status: SubscriptionStatus.CANCELLED, cancelledAt: on(3, 10), amountAgorot: 4000 }),
        sub({ id: 'free', isFree: true, status: SubscriptionStatus.CANCELLED, cancelledAt: on(0, 20) }),
      ],
      NOW,
    );
    expect(s.subscriptions).toEqual({ ILS: 8000 });
    expect(s.total).toEqual({ USD: 1000, ILS: 8000 });
  });
});
