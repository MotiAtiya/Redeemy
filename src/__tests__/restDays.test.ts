import i18next from 'i18next';
import { HDate } from '@hebcal/core';
import { computeReminders, type ReminderItems, type ReminderSettings } from '@/lib/reminders/computeReminders';
import { candleLightingOn, havdalahOn, restDayOf, restWindowAt, sunsetOn } from '@/lib/reminders/restDays';
import { occasionReminderTimes } from '@/lib/reminders/occasionReminderTimes';
import { CreditStatus, type Credit } from '@/types/creditTypes';
import { SubscriptionBillingCycle, SubscriptionStatus, type Subscription } from '@/types/subscriptionTypes';
import type { Occasion } from '@/types/occasionTypes';
import he from '@/locales/he.json';

const NOW = new Date(2026, 5, 15, 10, 0); // a Monday
const HOUR = 60 * 60_000;
const day = (m: number, d: number) => new Date(2026, m - 1, d);

describe('Shabbat and festivals in Israel', () => {
  it('knows Shabbat, one day of each festival, and ordinary days', () => {
    expect(restDayOf(day(7, 4))).toBe('shabbat');
    expect(restDayOf(day(9, 21))).toBe('holiday'); // Yom Kippur
    expect(restDayOf(day(5, 22))).toBe('holiday'); // Shavuot, a Friday
    expect(restDayOf(day(5, 24))).toBeNull(); // no second day in Israel
    expect(restDayOf(day(7, 1))).toBeNull();
  });
  it('runs from candle lighting on the eve to Havdalah on the last day', () => {
    const shabbat = restWindowAt(new Date(2026, 6, 4, 12))!;
    expect(shabbat.start).toEqual(candleLightingOn(day(7, 3)));
    expect(shabbat.end).toEqual(havdalahOn(day(7, 4)));
    expect(shabbat.start.getTime()).toBe(sunsetOn(day(7, 3)).getTime() - 40 * 60_000);
    expect(shabbat.end.getTime()).toBe(sunsetOn(day(7, 4)).getTime() + 72 * 60_000); // Rabbeinu Tam: the latest
  });
  it("keeps Jerusalem's clock times on any device", () => {
    const clock = (d: Date) => `${d.getHours()}:${String(d.getMinutes()).padStart(2, '0')}`;
    expect(clock(sunsetOn(day(12, 25)))).toBe('16:41');
    expect(clock(sunsetOn(day(6, 19)))).toMatch(/^19:4\d$/);
  });
  it('joins a festival next to Shabbat into one', () => {
    // Rosh Hashana on Saturday and Sunday; Shavuot on Friday, then Shabbat
    expect(restWindowAt(new Date(2026, 8, 13, 9))!.days).toEqual([day(9, 12), day(9, 13)]);
    expect(restWindowAt(new Date(2026, 4, 23, 9))!.eve).toEqual(day(5, 21));
  });
  it('has nothing before candle lighting or after Havdalah', () => {
    expect(restWindowAt(new Date(candleLightingOn(day(7, 3)).getTime() - 60_000))).toBeNull();
    expect(restWindowAt(new Date(havdalahOn(day(7, 4)).getTime() + 60_000))).toBeNull();
    expect(restWindowAt(new Date(2026, 6, 1, 12))).toBeNull();
  });
});

const SETTINGS: ReminderSettings = {
  notificationsEnabled: true, notificationHour: 9, notificationMinute: 30,
  creditReminderDays: 0, creditLastDayAlert: true, warrantyReminderDays: 0, warrantyLastDayAlert: false,
  subscriptionReminderDays: 3, subscriptionLastDayAlert: true, occasionEarlyReminderDays: 0, occasionOnDayAlert: true,
  documentReminderDays: 0, documentExpiryAlert: false,
};
const i18n = i18next.createInstance();
void i18n.init({ lng: 'he', initAsync: false, resources: { he: { translation: he } }, interpolation: { escapeValue: false } });
const remind = (items: Partial<ReminderItems>, settings: Partial<ReminderSettings> = {}) =>
  computeReminders(
    { credits: [], warranties: [], subscriptions: [], occasions: [], documents: [], ...items },
    { ...SETTINGS, ...settings },
    { now: NOW, language: 'he', t: i18n.getFixedT('he'), formatAmount: (a) => `₪${a / 100}` },
  );
const shabbatMode = { shabbatMode: true };

/** An occasion kept by the Hebrew date that falls on `target` this year. */
const hebrew = (target: Date, type: Occasion['type']) => {
  const h = new HDate(target);
  return {
    id: 'o', userId: 'me', type, name: 'דנה', useHebrewDate: true, afterSunset: false, hebrewDay: h.getDate(), hebrewMonth: h.getMonth(),
    eventDate: new HDate(h.getDate(), h.getMonth(), h.getFullYear() - 30).greg(),
  } as Occasion;
};
const first = (r: ReturnType<typeof remind>) => r[0] && { key: r[0].key, date: r[0].date, body: r[0].body };

beforeAll(() => jest.useFakeTimers().setSystemTime(NOW));
afterAll(() => jest.useRealTimers());

describe('an occasion kept by the Hebrew date is reminded of when its day begins', () => {
  it('a yahrzeit: at sunset, like any other, and not again in the morning', () => {
    const r = remind({ occasions: [hebrew(day(7, 1), 'yahrzeit')] });
    expect(first(r)).toEqual({
      key: 'occasion:o:start:2026-7-1', date: sunsetOn(day(6, 30)),
      body: 'יום האזכרה מתחיל עכשיו, עם השקיעה. זה הזמן להדליק נר נשמה',
    });
    expect(r.filter((x) => x.key.includes('2026-7-1'))).toHaveLength(1);
  });
  it('a birthday: at sunset, with wishes, and not again in the morning', () => {
    const r = remind({ occasions: [hebrew(day(7, 1), 'birthday')] }, { occasionEarlyReminderDays: 1 });
    expect(first(r)).toEqual({
      key: 'occasion:o:start:2026-7-1', date: sunsetOn(day(6, 30)),
      body: 'לפי הלוח העברי היום מתחיל עכשיו, עם השקיעה. זה הזמן לאחל מזל טוב',
    });
    expect(r.filter((x) => x.key.includes('2026-7-1'))).toHaveLength(1);
  });
  it('one that begins as Shabbat comes in: at sunset, or before candle lighting for those who keep it', () => {
    const birthday = hebrew(day(7, 4), 'birthday');
    expect(first(remind({ occasions: [birthday] }))!.date).toEqual(sunsetOn(day(7, 3)));
    expect(first(remind({ occasions: [birthday] }, shabbatMode))).toEqual({
      key: 'occasion:o:start:2026-7-4', date: new Date(candleLightingOn(day(7, 3)).getTime() - HOUR),
      body: 'לפי הלוח העברי היום מתחיל הערב, עם כניסת השבת. זה הזמן לאחל מזל טוב',
    });
  });
  it('one that begins as Shabbat goes out: after Havdalah, for those who keep it', () => {
    const birthday = hebrew(day(7, 5), 'birthday');
    expect(first(remind({ occasions: [birthday] }))!.date).toEqual(sunsetOn(day(7, 4)));
    expect(first(remind({ occasions: [birthday] }, shabbatMode))!.date).toEqual(havdalahOn(day(7, 4)));
  });
  describe('a yahrzeit never says to light a candle on Shabbat or a festival, whatever the setting', () => {
    it('as Shabbat comes in: an hour before candle lighting', () => {
      expect(first(remind({ occasions: [hebrew(day(7, 4), 'yahrzeit')] }))).toEqual({
        key: 'occasion:o:start:2026-7-4', date: new Date(candleLightingOn(day(7, 3)).getTime() - HOUR),
        body: 'יום האזכרה מתחיל הערב, עם כניסת השבת. את נר הנשמה מדליקים לפני הדלקת הנרות',
      });
    });
    it('as Shabbat goes out: after Havdalah', () => {
      expect(first(remind({ occasions: [hebrew(day(7, 5), 'yahrzeit')] }))).toEqual({
        key: 'occasion:o:start:2026-7-5', date: havdalahOn(day(7, 4)),
        body: 'השבת יצאה, ויום האזכרה התחיל. זה הזמן להדליק נר נשמה',
      });
    });
    it('in the middle of a festival (the second day of Rosh Hashana): before it, with a candle that lasts', () => {
      expect(first(remind({ occasions: [hebrew(day(9, 13), 'yahrzeit')] }))).toEqual({
        key: 'occasion:o:start:2026-9-13', date: new Date(candleLightingOn(day(9, 11)).getTime() - HOUR),
        body: 'יום האזכרה מתחיל מחר בערב, בשבת או בחג. את נר הנשמה מדליקים לפני כניסתם, ולכן כדאי נר ארוך (של 48 או 72 שעות)',
      });
    });
  });
  it('the detail screen says the same', () => {
    const times = (type: Occasion['type'], early = 0) =>
      occasionReminderTimes({ type, useHebrewDate: true }, { occasionEarlyReminderDays: early, occasionOnDayAlert: true }).map((x) => x.kind);
    expect(times('yahrzeit')).toEqual(['start']);
    expect(times('birthday', 1)).toEqual(['start']);
    expect(times('birthday', 7)).toEqual(['before', 'start']);
    expect(occasionReminderTimes({ type: 'birthday', useHebrewDate: false }, { occasionEarlyReminderDays: 1, occasionOnDayAlert: true }).map((x) => x.kind)).toEqual(['before', 'day']);
  });
});

describe('with no reminders on Shabbat and festivals', () => {
  const credit = (expiry: Date) =>
    ({ id: 'c', userId: 'me', storeName: 'Zara', amount: 2000, status: CreditStatus.ACTIVE, expirationDate: expiry }) as Credit;

  it('leaves a reminder that comes after Havdalah where it is', () => {
    expect(first(remind({ credits: [credit(day(7, 4))] }, { ...shabbatMode, notificationHour: 21 }))!.date).toEqual(new Date(2026, 6, 4, 21, 30));
  });
  it('one saved after its Friday moment comes after Havdalah instead, if its day is not over', () => {
    const friday = new Date(2026, 6, 3, 14);
    const at = (savedAt: Date, expiry = day(7, 5)) => computeReminders(
      { credits: [{ ...credit(expiry), updatedAt: savedAt }], warranties: [], subscriptions: [], occasions: [], documents: [] },
      { ...SETTINGS, ...shabbatMode, creditReminderDays: 1, creditLastDayAlert: false },
      { now: friday, language: 'he', t: i18n.getFixedT('he'), formatAmount: (a) => `₪${a / 100}` },
    ).map((r) => ({ date: r.date, body: r.body }));
    expect(at(new Date(2026, 6, 3, 12))).toEqual([{ date: havdalahOn(day(7, 4)), body: 'הזיכוי של Zara (₪20) פג מחר' }]);
    expect(at(new Date(2026, 6, 2, 12))).toEqual([]); // it came this morning
  });
  it('marks what must not come on Shabbat: everything in this mode, and a yahrzeit always', () => {
    expect(first(remind({ credits: [credit(day(7, 1))] }))).not.toHaveProperty('notOnShabbat');
    expect(remind({ credits: [credit(day(7, 1))] }, shabbatMode)[0].notOnShabbat).toBe(true);
    expect(remind({ occasions: [hebrew(day(7, 1), 'yahrzeit')] })[0].notOnShabbat).toBe(true);
  });
  it('changes nothing when it is off', () => {
    expect(first(remind({ credits: [credit(day(7, 4))] }))!.date).toEqual(new Date(2026, 6, 4, 9, 30));
  });
  it('a deadline on Shabbat is reminded of on Friday, in words that fit Friday', () => {
    expect(first(remind({ credits: [credit(day(7, 4))] }, shabbatMode))).toEqual({
      key: 'credit:c:last', date: new Date(2026, 6, 3, 9, 30), body: 'הזיכוי של Zara (₪20) פג מחר',
    });
  });
  it('is not said twice when it lands on the day of another reminder', () => {
    const r = remind({ credits: [credit(day(7, 4))] }, { ...shabbatMode, creditReminderDays: 1 });
    expect(r.map((x) => [x.key, x.date])).toEqual([['credit:c:soon', new Date(2026, 6, 3, 9, 30)]]);
  });
  it('comes an hour before candle lighting when the chosen hour is later', () => {
    jest.setSystemTime(new Date(2026, 11, 1));
    try {
      const r = computeReminders(
        { credits: [credit(new Date(2026, 11, 26))], warranties: [], subscriptions: [], occasions: [], documents: [] },
        // 17:00 is still Shabbat in December, and on Friday it is after candle lighting
        { ...SETTINGS, ...shabbatMode, notificationHour: 17, notificationMinute: 0 },
        { now: new Date(2026, 11, 1), language: 'he', t: i18n.getFixedT('he'), formatAmount: () => '' },
      );
      expect(r[0].date).toEqual(new Date(candleLightingOn(new Date(2026, 11, 25)).getTime() - HOUR));
    } finally {
      jest.setSystemTime(NOW);
    }
  });
  it('a festival day next to Shabbat moves back past both (Rosh Hashana)', () => {
    expect(first(remind({ credits: [credit(day(9, 13))] }, shabbatMode))).toMatchObject({
      date: new Date(2026, 8, 11, 9, 30), body: 'הזיכוי של Zara (₪20) פג בעוד יומיים',
    });
  });
  it('a review comes before Shabbat: it falls on the day the subscription renews', () => {
    // "Still worth it?" every 6 months from 4 January: 4 July is a Saturday
    const s = { id: 's', userId: 'me', serviceName: 'Netflix', status: SubscriptionStatus.ACTIVE, isFree: false, billingCycle: SubscriptionBillingCycle.MONTHLY, hasFixedPeriod: false, registrationDate: day(1, 4) } as Subscription;
    expect(first(remind({ subscriptions: [s] }, shabbatMode))!.date).toEqual(new Date(2026, 6, 3, 9, 30));
  });
  it("an occasion's own day comes before Shabbat, in time to prepare", () => {
    const birthday = { id: 'b', userId: 'me', type: 'birthday', name: 'דנה', useHebrewDate: false, afterSunset: false, eventDate: new Date(1990, 6, 4) } as Occasion;
    expect(first(remind({ occasions: [birthday] }, shabbatMode))).toMatchObject({ date: new Date(2026, 6, 3, 9, 30), body: 'מחר' });
  });
  it("the month's club benefits wait for Havdalah: the day before is another month", () => {
    // 1 August 2026 is a Saturday
    const club = { id: 'k', userId: 'me', serviceName: 'Fox', status: SubscriptionStatus.ACTIVE, category: 'loyalty', isFree: true, noReviewReminder: true, perkType: 'birthday', perkMonth: 8, billingCycle: SubscriptionBillingCycle.MONTHLY, registrationDate: day(1, 4) } as Subscription;
    expect(first(remind({ subscriptions: [club] }, shabbatMode))).toMatchObject({ key: 'club-perks:8', date: havdalahOn(day(8, 1)) });
  });
});
