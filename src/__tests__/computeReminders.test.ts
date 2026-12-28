import i18next from 'i18next';
import { computeReminders, type ReminderItems, type ReminderSettings } from '@/lib/reminders/computeReminders';
import { SubscriptionBillingCycle, SubscriptionStatus, type Subscription } from '@/types/subscriptionTypes';
import { CreditStatus, type Credit } from '@/types/creditTypes';
import { WarrantyStatus, type Warranty } from '@/types/warrantyTypes';
import type { Document } from '@/types/documentTypes';
import type { Occasion } from '@/types/occasionTypes';
import en from '@/locales/en.json';
import he from '@/locales/he.json';

const NOW = new Date(2026, 5, 15, 10, 0);
const SETTINGS: ReminderSettings = {
  notificationsEnabled: true, notificationHour: 9, notificationMinute: 30,
  creditReminderDays: 7, creditLastDayAlert: true,
  warrantyReminderDays: 7, warrantyLastDayAlert: true,
  subscriptionReminderDays: 3, subscriptionLastDayAlert: true,
  occasionEarlyReminderDays: 0, occasionOnDayAlert: true,
  documentReminderDays: 30, documentExpiryAlert: true,
};

const run = (items: Partial<ReminderItems>, settings: Partial<ReminderSettings> = {}, now = NOW) =>
  computeReminders(
    { credits: [], warranties: [], subscriptions: [], occasions: [], documents: [], ...items },
    { ...SETTINGS, ...settings },
    { now, language: 'he', t: (k, p) => (p ? `${k} ${JSON.stringify(p)}` : k), formatAmount: (a, c) => `${c ?? 'ILS'}${a / 100}` },
  );
/** The same, in the words the user reads. */
const i18n = i18next.createInstance();
void i18n.init({ lng: 'he', initAsync: false, resources: { he: { translation: he }, en: { translation: en } }, interpolation: { escapeValue: false } });
const read = (items: Partial<ReminderItems>, settings: Partial<ReminderSettings> = {}, language = 'he') =>
  computeReminders(
    { credits: [], warranties: [], subscriptions: [], occasions: [], documents: [], ...items },
    { ...SETTINGS, ...settings },
    { now: NOW, language, t: i18n.getFixedT(language), formatAmount: (a) => `₪${a / 100}` },
  ).map((r) => [r.key, r.title, r.body]);
const summary = (r: ReturnType<typeof run>) =>
  r.map((x) => [x.key, `${x.date.getFullYear()}-${x.date.getMonth() + 1}-${x.date.getDate()} ${x.date.getHours()}:${x.date.getMinutes()}`]);

const credit = (o: Partial<Credit> = {}) =>
  ({ id: 'c', userId: 'me', storeName: 'Zara', amount: 2000, currency: 'USD', status: CreditStatus.ACTIVE, expirationDate: new Date(2026, 6, 20, 18), ...o }) as Credit;
const sub = (o: Partial<Subscription> = {}) =>
  ({ id: 's', userId: 'me', serviceName: 'Netflix', status: SubscriptionStatus.ACTIVE, isFree: false, isFreeTrial: false, billingCycle: SubscriptionBillingCycle.MONTHLY, billingDayOfMonth: 20, hasFixedPeriod: false, registrationDate: new Date(2026, 4, 20), ...o }) as Subscription;

beforeAll(() => jest.useFakeTimers().setSystemTime(NOW));
afterAll(() => jest.useRealTimers());

describe('credits, warranties and documents', () => {
  it('reminds before expiry and on the last day, at the chosen time', () => {
    expect(summary(run({ credits: [credit()] }))).toEqual([['credit:c:soon', '2026-7-13 9:30'], ['credit:c:last', '2026-7-20 9:30']]);
  });
  it('uses the currency of the credit itself', () => {
    expect(run({ credits: [credit()] })[0].body).toContain('USD20');
  });
  it('has nothing for redeemed, undated or unsaved credits', () => {
    expect(run({ credits: [credit({ status: CreditStatus.REDEEMED }), credit({ expirationDate: undefined }), credit({ id: 'temp-1' })] })).toEqual([]);
  });
  it('reminds about a relative\'s items too', () => {
    expect(run({ credits: [credit({ userId: 'relative' })] })).toHaveLength(2);
  });
  it('opens the warranty, with warranty texts', () => {
    const w = { id: 'w', userId: 'me', storeName: 'KSP', productName: 'TV', status: WarrantyStatus.ACTIVE, noExpiry: false, expirationDate: new Date(2026, 6, 20) } as Warranty;
    const [first] = run({ warranties: [w] });
    expect(first.url).toBe('/warranty/w');
    expect(first.title).toBe('reminders.warranty.title');
    expect(run({ warranties: [{ ...w, noExpiry: true }] })).toEqual([]);
  });
  it('reminds half a year before a passport expires, and three months before a lease ends', () => {
    const passport = { id: 'p', userId: 'me', type: 'passport', ownerName: 'Dana', expirationDate: new Date(2027, 2, 1) } as Document;
    const lease = { id: 'l', userId: 'me', type: 'rental_contract', ownerName: 'Herzl 5', expirationDate: new Date(2026, 11, 31) } as Document;
    const reminders = run({ documents: [passport, lease] });
    expect(summary(reminders).filter(([key]) => key.endsWith(':early'))).toEqual([
      ['document:p:early', '2026-9-2 9:30'],
      ['document:l:early', '2026-10-2 9:30'],
    ]);
    expect(reminders.find((r) => r.key === 'document:l:early')?.body).toContain('reminders.document.early.rental_contract');
    // Turned off with the user's own document reminders
    expect(run({ documents: [passport] }, { documentReminderDays: 0 }).some((r) => r.key.endsWith(':early'))).toBe(false);
  });
  it('has no early reminder for other documents, or one whose day passed', () => {
    const id = { id: 'i', userId: 'me', type: 'id_card', ownerName: 'Dana', expirationDate: new Date(2027, 2, 1) } as Document;
    const soonPassport = { id: 'p', userId: 'me', type: 'passport', ownerName: 'Dana', expirationDate: new Date(2026, 9, 1) } as Document;
    expect(run({ documents: [id, soonPassport] }).some((r) => r.key.endsWith(':early'))).toBe(false);
  });
  it('reminds about documents', () => {
    const d = { id: 'd', userId: 'me', type: 'passport', ownerName: 'Dana', expirationDate: new Date(2026, 8, 1) } as Document;
    expect(summary(run({ documents: [d] }))).toEqual([['document:d:soon', '2026-8-2 9:30'], ['document:d:last', '2026-9-1 9:30']]);
  });
  it('has nothing for a document without an expiry', () => {
    const d = { id: 'd', userId: 'me', type: 'passport', ownerName: 'Dana', noExpiry: true, expirationDate: new Date(2099, 11, 31) } as Document;
    expect(run({ documents: [d] })).toEqual([]);
  });
  it('an item added after its reminder day is reminded about a day before', () => {
    const late = credit({ createdAt: new Date(2026, 5, 15, 9, 45), expirationDate: new Date(2026, 5, 20) });
    expect(summary(run({ credits: [late] }))).toEqual([['credit:c:soon', '2026-6-19 9:30'], ['credit:c:last', '2026-6-20 9:30']]);
    expect(run({ credits: [late] })[0].body).toContain('timeLeft.tomorrow');
    // Added in time: the day that passed was already used
    expect(run({ credits: [{ ...late, createdAt: new Date(2026, 4, 1) }] })).toHaveLength(1);
  });
  it('is empty when notifications are off', () => {
    expect(run({ credits: [credit()] }, { notificationsEnabled: false })).toEqual([]);
  });
});

describe('subscriptions', () => {
  it('reminds before a trial ends even when the subscription is open-ended', () => {
    const keys = run({ subscriptions: [sub({ isFreeTrial: true, specialPeriodType: 'trial', specialPeriodUnit: 'months', specialPeriodMonths: 1, trialEndsDate: new Date(2026, 6, 1), reminderSpecialPeriodEnabled: true })] });
    expect(summary(keys)[0]).toEqual(['subscription:s:special', '2026-6-24 9:30']);
    expect(keys.map((k) => k.key)).toContain('subscription:s:review');
  });
  it('states the real number of days for a short trial', () => {
    const [r] = run({ subscriptions: [sub({ specialPeriodType: 'trial', registrationDate: new Date(2026, 5, 14), trialEndsDate: new Date(2026, 5, 20), reminderSpecialPeriodEnabled: true })] });
    expect(r.date.getDate()).toBe(17);
    expect(read({ subscriptions: [sub({ specialPeriodType: 'trial', registrationDate: new Date(2026, 5, 14), trialEndsDate: new Date(2026, 5, 20), reminderSpecialPeriodEnabled: true })] })[0][2])
      .toBe('תקופת הניסיון של Netflix מסתיימת בעוד 3 ימים, ואז מתחיל החיוב');
  });
  it('never reminds before an intermediate billing day of a commitment', () => {
    const r = run({ subscriptions: [sub({ hasFixedPeriod: true, commitmentMonths: 12, commitmentEndDate: new Date(2027, 4, 20), renewalType: 'manual' })] });
    expect(summary(r)).toEqual([['subscription:s:soon', '2027-5-17 9:30'], ['subscription:s:last', '2027-5-19 9:30']]);
    expect(r[0].title).toBe('reminders.subscription.endsTitle');
  });
  it('treats an old monthly record without term data as open-ended, not by billing day', () => {
    expect(run({ subscriptions: [sub({ hasFixedPeriod: undefined })] }).map((r) => r.key)).toEqual(['subscription:s:review']);
  });
  it('uses the annual term end', () => {
    const annual = sub({ billingCycle: SubscriptionBillingCycle.ANNUAL, hasFixedPeriod: undefined, nextBillingDate: new Date(2026, 7, 10), renewalType: 'auto' });
    expect(summary(run({ subscriptions: [annual] }))).toEqual([['subscription:s:soon', '2026-8-7 9:30'], ['subscription:s:last', '2026-8-9 9:30']]);
    expect(run({ subscriptions: [annual] }, { subscriptionReminderDays: 1 })).toHaveLength(1);
  });
  it('a trial also gets a reminder the day before paying starts; a discount does not', () => {
    const special = { trialEndsDate: new Date(2026, 6, 1), reminderSpecialPeriodEnabled: true };
    const keys = (o: Partial<Subscription>) => summary(run({ subscriptions: [sub({ ...special, ...o })] })).filter(([key]) => key.includes('special'));
    expect(keys({ specialPeriodType: 'trial' })).toEqual([['subscription:s:special', '2026-6-24 9:30'], ['subscription:s:special-last', '2026-6-30 9:30']]);
    expect(keys({ specialPeriodType: 'discounted' })).toHaveLength(1);
  });
  it('before a commitment ends it suggests checking the price, and after it only reviews', () => {
    const s = (commitmentEndDate: Date) => sub({ hasFixedPeriod: true, renewalType: 'auto', commitmentEndDate });
    expect(run({ subscriptions: [s(new Date(2027, 4, 20))] })[0].title).toBe('reminders.subscription.commitmentTitle');
    expect(run({ subscriptions: [s(new Date(2026, 4, 20))] }).map((r) => r.key)).toEqual(['subscription:s:review']);
  });
  it('reminds about the coming year even if the app was not opened since the last renewal', () => {
    const annual = (renewalType: 'auto' | 'manual') => sub({ billingCycle: SubscriptionBillingCycle.ANNUAL, nextBillingDate: new Date(2024, 7, 10), renewalType });
    expect(summary(run({ subscriptions: [annual('auto')] }))[0]).toEqual(['subscription:s:soon', '2026-8-7 9:30']);
    expect(run({ subscriptions: [annual('manual')] })).toEqual([]);
  });
  it('keeps the review on its own day until the reminder time has passed', () => {
    const s = sub({ isFree: true, freeReviewReminderMonths: 1, registrationDate: new Date(2026, 4, 15) });
    expect(summary(run({ subscriptions: [s] }, {}, new Date(2026, 5, 15, 8)))).toEqual([['subscription:s:review', '2026-6-15 9:30']]);
    expect(summary(run({ subscriptions: [s] }, {}, new Date(2026, 5, 15, 10)))).toEqual([['subscription:s:review', '2026-7-15 9:30']]);
  });
  it('clamps month ends instead of overflowing', () => {
    const s = sub({ isFree: true, freeReviewReminderMonths: 1, registrationDate: new Date(2026, 4, 31) });
    expect(summary(run({ subscriptions: [s] }))).toEqual([['subscription:s:review', '2026-6-30 9:30']]);
  });
  it('has no review when the user chose none', () => {
    expect(run({ subscriptions: [sub({ isFree: true, noReviewReminder: true })] })).toEqual([]);
    expect(run({ subscriptions: [sub({ noReviewReminder: true })] })).toEqual([]);
  });
});

describe('club benefits', () => {
  const club = (o: Partial<Subscription> = {}) =>
    sub({ category: 'loyalty', isFree: true, noReviewReminder: true, perkType: 'birthday', perkMonth: 9, ...o });

  it('reminds on the 1st of the benefit month, opening the club', () => {
    const [r] = run({ subscriptions: [club({ serviceName: 'Fox' })] });
    expect(summary([r])).toEqual([['club-perks:9', '2026-9-1 9:30']]);
    expect(r.url).toBe('/subscription/s');
    expect(r.body).toContain('reminders.clubPerk.body_birthday');
    expect(r.body).toContain('Fox');
  });
  it('sends one reminder for all the clubs of a month', () => {
    const r = run({ subscriptions: [
      club({ id: 'a', serviceName: 'Fox' }),
      club({ id: 'b', serviceName: 'Castro', perkType: 'anniversary' }),
      club({ id: 'c', serviceName: 'ACE', perkMonth: 2 }),
    ] });
    expect(summary(r)).toEqual([['club-perks:9', '2026-9-1 9:30'], ['club-perks:2', '2027-2-1 9:30']]);
    expect(r[0].body).toBe('reminders.clubPerk.bodyMany {"names":"Castro, Fox"}');
    expect(r[0].url).toBe('/subscriptions');
  });
  it('moves to next year once this month\'s reminder time has passed', () => {
    const june = club({ perkMonth: 6 });
    expect(summary(run({ subscriptions: [june] }, {}, new Date(2026, 5, 1, 8)))).toEqual([['club-perks:6', '2026-6-1 9:30']]);
    expect(summary(run({ subscriptions: [june] }, {}, new Date(2026, 5, 1, 10)))).toEqual([['club-perks:6', '2027-6-1 9:30']]);
  });
  it('has nothing for a club that was left, or one without a benefit', () => {
    expect(run({ subscriptions: [club({ status: SubscriptionStatus.CANCELLED }), club({ perkType: undefined })] })).toEqual([]);
  });
});

describe('occasions', () => {
  it('distinguishes early and on-day reminders and names the person clearly', () => {
    const o = { id: 'o', userId: 'me', type: 'birthday', name: 'Dana', nameNote: 'work', eventDate: new Date(1990, 7, 1), useHebrewDate: false, afterSunset: false } as Occasion;
    const r = run({ occasions: [o] }, { occasionEarlyReminderDays: 7 });
    expect(summary(r).slice(0, 2)).toEqual([['occasion:o:soon:2026-8-1', '2026-7-25 9:30'], ['occasion:o:today:2026-8-1', '2026-8-1 9:30']]);
    expect(r[0].body).not.toBe(r[1].body);
    expect(r[0].title).toContain('Dana (work)');
  });

  describe('in a shared list, by the level each member chose', () => {
    const o = { id: 'o', userId: 'cousin', listId: 'L', type: 'birthday', name: 'Dana', eventDate: new Date(1990, 7, 1), useHebrewDate: false, afterSunset: false } as Occasion;
    const firstTwo = (levels?: Record<string, 'all' | 'day' | 'none'>, settings: Partial<ReminderSettings> = {}) =>
      summary(run({ occasions: [o], occasionListLevels: levels }, { occasionEarlyReminderDays: 7, ...settings })).slice(0, 2).map(([key]) => key);

    it('reminds as usual when nothing was chosen', () => {
      expect(firstTwo()).toEqual(['occasion:o:soon:2026-8-1', 'occasion:o:today:2026-8-1']);
      expect(firstTwo({ L: 'all' })).toEqual(['occasion:o:soon:2026-8-1', 'occasion:o:today:2026-8-1']);
    });
    it('only on the day itself, even when that alert is off', () => {
      expect(firstTwo({ L: 'day' }, { occasionOnDayAlert: false })).toEqual(['occasion:o:today:2026-8-1', 'occasion:o:today:2027-8-1']);
    });
    it('not at all', () => {
      expect(run({ occasions: [o], occasionListLevels: { L: 'none' } })).toEqual([]);
    });
    it('leaves one\'s own occasions alone', () => {
      expect(run({ occasions: [{ ...o, listId: undefined }], occasionListLevels: { L: 'none' } })).not.toEqual([]);
    });
  });
});

it('has every plural form each language needs', () => {
  const missing: string[] = [];
  const walk = (node: Record<string, unknown>, path: string, forms: string[]) => {
    for (const [k, v] of Object.entries(node)) {
      if (typeof v === 'object') walk(v as Record<string, unknown>, `${path}.${k}`, forms);
      else if (k.endsWith('_other')) for (const f of forms) if (!(k.replace('_other', f) in node)) missing.push(`${path}.${k.replace('_other', f)}`);
    }
  };
  walk(he.reminders, 'he', ['_one', '_two']);
  walk(en.reminders, 'en', ['_one']);
  expect(missing).toEqual([]);
});

it('keeps both reminders when a Hebrew date falls twice in one Gregorian year', () => {
  jest.useFakeTimers({ now: new Date(2028, 0, 1) });
  try {
    // 10 Tevet falls in both January and December of some years
    const occasion = {
      id: 'h', userId: 'me', type: 'yahrzeit', name: 'x', useHebrewDate: true, hebrewDay: 10, hebrewMonth: 10,
      eventDate: new Date(2020, 0, 7), createdAt: new Date(), updatedAt: new Date(),
    } as unknown as Occasion;
    const keys = [2028, 2029, 2030, 2031].flatMap((year) => {
      jest.setSystemTime(new Date(year, 0, 1));
      const r = computeReminders(
        { credits: [], warranties: [], subscriptions: [], documents: [], occasions: [occasion] },
        { ...getSettingsForHebrewCase() }, { now: new Date(), language: 'he', t: (k) => k, formatAmount: () => '' },
      );
      expect(new Set(r.map((x) => x.key)).size).toBe(r.length);
      expect(r).toHaveLength(2); // its evening, twice
      return r;
    });
    const sameYear = [0, 2, 4, 6].some((i) => keys[i].date.getFullYear() === keys[i + 1].date.getFullYear());
    expect(sameYear).toBe(true); // the case really occurs in the checked years
  } finally {
    jest.useRealTimers();
  }
});

function getSettingsForHebrewCase() {
  return {
    notificationsEnabled: true, notificationHour: 9, notificationMinute: 0,
    creditReminderDays: 0, creditLastDayAlert: false, warrantyReminderDays: 0, warrantyLastDayAlert: false,
    subscriptionReminderDays: 0, subscriptionLastDayAlert: false, occasionEarlyReminderDays: 0, occasionOnDayAlert: true,
    documentReminderDays: 0, documentExpiryAlert: false,
  };
}

describe('the words of each reminder', () => {
  // The Hebrew date test above goes back to the real clock
  beforeAll(() => jest.useFakeTimers().setSystemTime(NOW));
  const warranty = { id: 'w', userId: 'me', storeName: 'KSP', productName: 'מקרר', brand: 'Samsung', status: WarrantyStatus.ACTIVE, noExpiry: false, expirationDate: new Date(2026, 6, 20) } as Warranty;
  const passport = { id: 'p', userId: 'me', type: 'passport', ownerName: 'דנה', expirationDate: new Date(2026, 11, 31) } as Document;
  const birthday = { id: 'o', userId: 'me', type: 'birthday', name: 'דנה', eventDate: new Date(1990, 7, 1), useHebrewDate: false, afterSunset: false } as Occasion;
  const annual = (o: Partial<Subscription> = {}) => sub({ billingCycle: SubscriptionBillingCycle.ANNUAL, nextBillingDate: new Date(2026, 7, 10), renewalType: 'auto', ...o });

  it('credits: before, and on the day it is still valid', () => {
    expect(read({ credits: [credit()] })).toEqual([
      ['credit:c:soon', 'זיכוי עומד לפוג', 'הזיכוי של Zara (₪20) פג בעוד 7 ימים'],
      ['credit:c:last', 'היום האחרון לנצל את הזיכוי', 'הזיכוי של Zara (₪20) בתוקף עד סוף היום'],
    ]);
  });
  it('warranties, with the brand where each language puts it', () => {
    const fridge = { ...warranty, productName: undefined, productType: 'refrigerator' } as Warranty;
    expect(read({ warranties: [fridge] }, { warrantyReminderDays: 30 })[0][2]).toBe('האחריות על מקרר Samsung מסתיימת בעוד 4 שבועות. זה הזמן לבדוק שהכל עובד.');
    expect(read({ warranties: [fridge] }, { warrantyReminderDays: 30 }, 'en')[0][2]).toBe('The Samsung Refrigerator warranty ends in 4 weeks. A good time to check everything works.');
    expect(read({ warranties: [warranty] })[0][2]).toContain('האחריות על מקרר Samsung');
    expect(read({ warranties: [{ ...warranty, productName: undefined, brand: undefined }] })[0][2]).toContain('האחריות על KSP ');
  });
  it('documents, in weeks and months rather than 90 days', () => {
    expect(read({ documents: [passport] }, { documentReminderDays: 90 })).toEqual([
      ['document:p:early', 'מסמך עומד לפוג', expect.stringContaining('דרכון — דנה: התוקף פג בעוד חצי שנה')],
      ['document:p:soon', 'מסמך עומד לפוג', 'דרכון — דנה: התוקף פג בעוד כמעט 3 חודשים'],
      ['document:p:last', 'יום אחרון בתוקף', 'דרכון — דנה: בתוקף עד סוף היום'],
    ]);
  });
  it('subscriptions: renewal, its last day, a manual end and a review', () => {
    expect(read({ subscriptions: [annual()] }).map(([, title, body]) => [title, body])).toEqual([
      ['מנוי עומד להתחדש', 'המנוי של Netflix מתחדש בעוד 3 ימים. לא צריכים אותו? זה הזמן לבטל'],
      ['מנוי עומד להתחדש', 'המנוי של Netflix מתחדש מחר. לא צריכים אותו? זה הזמן לבטל'],
    ]);
    expect(read({ subscriptions: [annual({ renewalType: 'manual' })] }, { subscriptionReminderDays: 14 })[0][2])
      .toBe('המנוי של Netflix מסתיים בעוד שבועיים ולא יתחדש אוטומטית');
    expect(read({ subscriptions: [sub({ isFree: true })] })[0].slice(1))
      .toEqual(['המנוי עדיין משתלם?', 'המנוי של Netflix עדיין בשימוש? אם לא, זה הזמן לבטל']);
  });
  it('a customer club speaks of its membership, not of a subscription', () => {
    const club = (o: Partial<Subscription>) => sub({ serviceName: 'Fox', category: 'loyalty', ...o });
    expect(read({ subscriptions: [club({ billingCycle: SubscriptionBillingCycle.ANNUAL, nextBillingDate: new Date(2026, 7, 10), renewalType: 'auto' })] })[0].slice(1))
      .toEqual(['חברות במועדון מתחדשת', 'החברות במועדון של Fox מתחדשת בעוד 3 ימים, ודמי החבר ייגבו שוב. לא צריכים אותה? זה הזמן לבטל']);
    expect(read({ subscriptions: [club({ billingCycle: SubscriptionBillingCycle.ANNUAL, nextBillingDate: new Date(2026, 7, 10), renewalType: 'manual' })] })[0][2])
      .toBe('החברות במועדון של Fox מסתיימת בעוד 3 ימים. רוצים להמשיך? צריך לחדש אותה');
    expect(read({ subscriptions: [club({ isFree: true })] })[0].slice(1))
      .toEqual(['המועדון עדיין משתלם?', 'המועדון של Fox עדיין בשימוש? אם לא, אפשר לצאת ממנו']);
  });
  it('a discount, and the commitment of a monthly subscription', () => {
    expect(read({ subscriptions: [sub({ specialPeriodType: 'discounted', trialEndsDate: new Date(2026, 6, 1), reminderSpecialPeriodEnabled: true })] })[0][2])
      .toBe('מחיר המבצע של Netflix מסתיים בעוד 7 ימים, ואז חוזרים למחיר הרגיל');
    expect(read({ subscriptions: [sub({ hasFixedPeriod: true, renewalType: 'auto', commitmentEndDate: new Date(2027, 4, 20) })] }, { subscriptionReminderDays: 30 })[0][2])
      .toBe('ההתחייבות מול Netflix מסתיימת בעוד 4 שבועות. זה הזמן לבדוק מחיר או לבטל');
  });
  it('occasions: before, and on the day', () => {
    expect(read({ occasions: [birthday] }, { occasionEarlyReminderDays: 30 }).slice(0, 2)).toEqual([
      ['occasion:o:soon:2026-8-1', 'יום ההולדת של דנה', 'בעוד 4 שבועות'],
      ['occasion:o:today:2026-8-1', 'יום ההולדת של דנה', 'היום!'],
    ]);
    expect(read({ occasions: [birthday] }, { occasionEarlyReminderDays: 1 }, 'en')[0][2]).toBe('Tomorrow');
  });
  it('a yahrzeit by the Hebrew date is reminded of once, at sunset when its day begins', () => {
    const yahrzeit = { ...birthday, type: 'yahrzeit', useHebrewDate: true, hebrewDay: 1, hebrewMonth: 6 } as Occasion;
    const keys = read({ occasions: [yahrzeit] }, { occasionEarlyReminderDays: 1 }).slice(0, 2);
    expect(keys.map(([key]) => key.split(':')[2])).toEqual(['start', 'start']); // this year and next
    expect(keys[0][2]).toBe('יום האזכרה מתחיל עכשיו, עם השקיעה. זה הזמן להדליק נר נשמה');
  });
});
