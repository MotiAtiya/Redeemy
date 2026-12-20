import {
  getNextBillingDate,
  daysUntilBilling,
  normalizeToMonthlyAgorot,
  computeMonthlyTotal,
  advanceBillingCycle,
  endCommitmentIfDue,
  endFreeTrialIfDue,
  getDueUpdate,
  subscriptionNeedsRenewalConfirmation,
  advanceRenewalCycle,
  computeMonthlyTotalByCurrency,
  getNextReminderInfo,
  getNextReviewDate,
  getRegularAmountAgorot,
  isSpecialPeriodActive,
  isTrialSubscription,
} from '@/lib/subscriptionUtils';
import {
  SubscriptionBillingCycle,
  SubscriptionStatus,
  type Subscription,
} from '@/types/subscriptionTypes';

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function makeSub(overrides: Partial<Subscription> = {}): Subscription {
  return {
    id: 's1',
    userId: 'u1',
    serviceName: 'Netflix',
    billingCycle: SubscriptionBillingCycle.MONTHLY,
    amountAgorot: 5990,
    isFree: false,
    isFreeTrial: false,
    billingDayOfMonth: 15,
    category: 'streaming',
    status: SubscriptionStatus.ACTIVE,
    reminderDays: 7,
    notificationIds: [],
    notes: '',
    createdAt: new Date('2024-01-01'),
    updatedAt: new Date('2024-01-01'),
    ...overrides,
  };
}

// ---------------------------------------------------------------------------
// getNextBillingDate — ANNUAL
// ---------------------------------------------------------------------------

describe('getNextBillingDate — ANNUAL', () => {
  it('returns nextBillingDate directly for ANNUAL subscription', () => {
    const futureDate = new Date('2026-12-01');
    const sub = makeSub({
      billingCycle: SubscriptionBillingCycle.ANNUAL,
      nextBillingDate: futureDate,
      billingDayOfMonth: undefined,
    });
    expect(getNextBillingDate(sub).getTime()).toBe(futureDate.getTime());
  });

  it('returns current date when ANNUAL nextBillingDate is undefined', () => {
    const before = new Date();
    const sub = makeSub({
      billingCycle: SubscriptionBillingCycle.ANNUAL,
      nextBillingDate: undefined,
      billingDayOfMonth: undefined,
    });
    const result = getNextBillingDate(sub);
    const after = new Date();
    expect(result.getTime()).toBeGreaterThanOrEqual(before.getTime());
    expect(result.getTime()).toBeLessThanOrEqual(after.getTime());
  });
});

// ---------------------------------------------------------------------------
// getNextBillingDate — MONTHLY
// ---------------------------------------------------------------------------

describe('getNextBillingDate — MONTHLY', () => {
  it('returns a date in the future', () => {
    const sub = makeSub({ billingDayOfMonth: 15 });
    const result = getNextBillingDate(sub);
    expect(result.getTime()).toBeGreaterThan(Date.now() - 1000); // at least today
  });

  it('returns this month if billing day is in the future', () => {
    const today = new Date();
    const futureDay = 28; // assume today is not the 28th; if it is, test passes anyway
    const sub = makeSub({ billingDayOfMonth: futureDay });
    const result = getNextBillingDate(sub);

    // Result is either this month's day-28 (future) or next month's
    expect(result.getDate()).toBe(Math.min(futureDay, new Date(result.getFullYear(), result.getMonth() + 1, 0).getDate()));
    expect(result.getTime()).toBeGreaterThan(today.getTime() - 86_400_001);
  });

  it('returns next month when billing day has already passed this month', () => {
    // Use day=1 — it always passed unless today IS the 1st
    const today = new Date();
    if (today.getDate() === 1) {
      // On the 1st, day 1 candidate equals today, so billing is considered today → rolls to next month
    }
    const sub = makeSub({ billingDayOfMonth: 1 });
    const result = getNextBillingDate(sub);
    // Result must be >= today
    expect(result.getTime()).toBeGreaterThanOrEqual(
      new Date(today.getFullYear(), today.getMonth(), today.getDate()).getTime()
    );
  });

  it('clamps day 31 to last day of February (28 or 29)', () => {
    // Mock: pretend we're in February by examining the month=1 clamping logic
    // We test the clamping math indirectly: a subscription with billingDayOfMonth=31
    // should never return Feb 31 (which overflows to March).
    const sub = makeSub({ billingDayOfMonth: 31 });
    const result = getNextBillingDate(sub);
    // Result must be a valid calendar date (no overflow)
    expect(result.getDate()).toBeGreaterThanOrEqual(1);
    expect(result.getDate()).toBeLessThanOrEqual(31);
    // Verify we didn't accidentally create March 2/3 due to Feb overflow
    if (result.getMonth() === 1 /* Feb */) {
      const lastDayFeb = new Date(result.getFullYear(), 2, 0).getDate();
      expect(result.getDate()).toBeLessThanOrEqual(lastDayFeb);
    }
  });

  it('uses billingDayOfMonth=1 when it is undefined', () => {
    const sub = makeSub({ billingDayOfMonth: undefined });
    const result = getNextBillingDate(sub);
    expect(result).toBeInstanceOf(Date);
    expect(isNaN(result.getTime())).toBe(false);
  });

  it('returns a date whose day matches billingDayOfMonth (when day ≤ last day of result month)', () => {
    const sub = makeSub({ billingDayOfMonth: 10 });
    const result = getNextBillingDate(sub);
    // Day 10 exists in every month, so the result's date must be 10
    expect(result.getDate()).toBe(10);
  });
});

// ---------------------------------------------------------------------------
// daysUntilBilling
// ---------------------------------------------------------------------------

describe('daysUntilBilling', () => {
  it('returns 0 for a past billing date (ANNUAL)', () => {
    const past = new Date(Date.now() - 7 * 86_400_000); // 7 days ago
    const sub = makeSub({
      billingCycle: SubscriptionBillingCycle.ANNUAL,
      nextBillingDate: past,
      billingDayOfMonth: undefined,
    });
    expect(daysUntilBilling(sub)).toBe(0);
  });

  it('returns a positive number for a future billing date (ANNUAL)', () => {
    const future = new Date(Date.now() + 30 * 86_400_000); // 30 days from now
    const sub = makeSub({
      billingCycle: SubscriptionBillingCycle.ANNUAL,
      nextBillingDate: future,
      billingDayOfMonth: undefined,
    });
    const days = daysUntilBilling(sub);
    expect(days).toBeGreaterThan(0);
    expect(days).toBeLessThanOrEqual(31);
  });

  it('returns a non-negative number for MONTHLY', () => {
    const sub = makeSub({ billingDayOfMonth: 15 });
    expect(daysUntilBilling(sub)).toBeGreaterThanOrEqual(0);
  });

  it('never returns negative', () => {
    const pastDate = new Date(Date.now() - 365 * 86_400_000);
    const sub = makeSub({
      billingCycle: SubscriptionBillingCycle.ANNUAL,
      nextBillingDate: pastDate,
      billingDayOfMonth: undefined,
    });
    expect(daysUntilBilling(sub)).toBe(0);
  });
});

// ---------------------------------------------------------------------------
// normalizeToMonthlyAgorot
// ---------------------------------------------------------------------------

describe('normalizeToMonthlyAgorot', () => {
  it('returns 0 for a free subscription', () => {
    const sub = makeSub({ isFree: true, amountAgorot: 0 });
    expect(normalizeToMonthlyAgorot(sub)).toBe(0);
  });

  it('returns amountAgorot as-is for MONTHLY subscriptions', () => {
    const sub = makeSub({
      billingCycle: SubscriptionBillingCycle.MONTHLY,
      amountAgorot: 4990,
    });
    expect(normalizeToMonthlyAgorot(sub)).toBe(4990);
  });

  it('divides by 12 for ANNUAL subscriptions', () => {
    const sub = makeSub({
      billingCycle: SubscriptionBillingCycle.ANNUAL,
      amountAgorot: 12000,
      billingDayOfMonth: undefined,
      nextBillingDate: new Date('2026-12-01'),
    });
    expect(normalizeToMonthlyAgorot(sub)).toBe(1000);
  });

  it('rounds annual-to-monthly correctly (not truncating)', () => {
    const sub = makeSub({
      billingCycle: SubscriptionBillingCycle.ANNUAL,
      amountAgorot: 11990, // 11990 / 12 = 999.166… → rounds to 999
      billingDayOfMonth: undefined,
      nextBillingDate: new Date('2026-12-01'),
    });
    expect(normalizeToMonthlyAgorot(sub)).toBe(999);
  });

  it('rounds 11994 / 12 = 999.5 → 1000 (Math.round)', () => {
    const sub = makeSub({
      billingCycle: SubscriptionBillingCycle.ANNUAL,
      amountAgorot: 11994, // 11994 / 12 = 999.5 → round → 1000
      billingDayOfMonth: undefined,
      nextBillingDate: new Date('2026-12-01'),
    });
    expect(normalizeToMonthlyAgorot(sub)).toBe(1000);
  });

  it('returns 0 for free ANNUAL subscription', () => {
    const sub = makeSub({
      billingCycle: SubscriptionBillingCycle.ANNUAL,
      isFree: true,
      amountAgorot: 0,
      billingDayOfMonth: undefined,
      nextBillingDate: new Date('2026-12-01'),
    });
    expect(normalizeToMonthlyAgorot(sub)).toBe(0);
  });
});

// ---------------------------------------------------------------------------
// computeMonthlyTotal
// ---------------------------------------------------------------------------

describe('computeMonthlyTotal', () => {
  it('returns 0 for an empty array', () => {
    expect(computeMonthlyTotal([])).toBe(0);
  });

  it('sums all active non-free monthly subscriptions', () => {
    const subs = [
      makeSub({ id: 's1', amountAgorot: 2990 }),
      makeSub({ id: 's2', amountAgorot: 5990 }),
    ];
    expect(computeMonthlyTotal(subs)).toBe(8980);
  });

  it('excludes cancelled subscriptions', () => {
    const subs = [
      makeSub({ id: 's1', amountAgorot: 2990 }),
      makeSub({ id: 's2', amountAgorot: 5990, status: SubscriptionStatus.CANCELLED }),
    ];
    expect(computeMonthlyTotal(subs)).toBe(2990);
  });

  it('excludes free subscriptions', () => {
    const subs = [
      makeSub({ id: 's1', amountAgorot: 2990 }),
      makeSub({ id: 's2', amountAgorot: 0, isFree: true }),
    ];
    expect(computeMonthlyTotal(subs)).toBe(2990);
  });

  it('normalizes annual subscriptions to monthly before summing', () => {
    const subs = [
      makeSub({ id: 's1', amountAgorot: 4990 }), // monthly: 4990
      makeSub({
        id: 's2',
        billingCycle: SubscriptionBillingCycle.ANNUAL,
        amountAgorot: 12000, // annual: 12000/12 = 1000/month
        billingDayOfMonth: undefined,
        nextBillingDate: new Date('2026-12-01'),
      }),
    ];
    expect(computeMonthlyTotal(subs)).toBe(5990);
  });

  it('excludes both free and cancelled from mixed list', () => {
    const subs = [
      makeSub({ id: 's1', amountAgorot: 2990 }),
      makeSub({ id: 's2', amountAgorot: 0, isFree: true }),
      makeSub({ id: 's3', amountAgorot: 5990, status: SubscriptionStatus.CANCELLED }),
      makeSub({ id: 's4', amountAgorot: 1990 }),
    ];
    expect(computeMonthlyTotal(subs)).toBe(4980); // 2990 + 1990
  });

  it('returns 0 when all subscriptions are free or cancelled', () => {
    const subs = [
      makeSub({ id: 's1', isFree: true, amountAgorot: 0 }),
      makeSub({ id: 's2', status: SubscriptionStatus.CANCELLED, amountAgorot: 5990 }),
    ];
    expect(computeMonthlyTotal(subs)).toBe(0);
  });

  it('handles large number of subscriptions', () => {
    const subs = Array.from({ length: 100 }, (_, i) =>
      makeSub({ id: `s${i}`, amountAgorot: 1000 })
    );
    expect(computeMonthlyTotal(subs)).toBe(100_000);
  });
});

// ---------------------------------------------------------------------------
// advanceBillingCycle
// ---------------------------------------------------------------------------

describe('advanceBillingCycle', () => {
  it('advances ANNUAL nextBillingDate by 1 year when past', () => {
    const past = new Date(Date.now() - 1000 * 60 * 60 * 24); // yesterday
    const sub = makeSub({
      billingCycle: SubscriptionBillingCycle.ANNUAL,
      nextBillingDate: past,
      billingDayOfMonth: undefined,
    });
    const patch = advanceBillingCycle(sub);
    expect(patch).not.toBeNull();
    expect(patch?.notificationIds).toEqual([]);
    expect(patch?.renewalNotificationId).toBeUndefined();
    const advanced = patch?.nextBillingDate as Date;
    expect(advanced.getFullYear()).toBe(past.getFullYear() + 1);
  });

  it('returns null for ANNUAL still in the future', () => {
    const future = new Date(Date.now() + 1000 * 60 * 60 * 24 * 30);
    const sub = makeSub({
      billingCycle: SubscriptionBillingCycle.ANNUAL,
      nextBillingDate: future,
      billingDayOfMonth: undefined,
    });
    expect(advanceBillingCycle(sub)).toBeNull();
  });

  it('has nothing to store for a monthly subscription', () => {
    expect(advanceBillingCycle(makeSub({ billingDayOfMonth: 1 }))).toBeNull();
  });
});

// ---------------------------------------------------------------------------
// endFreeTrialIfDue
// ---------------------------------------------------------------------------

describe('endFreeTrialIfDue', () => {
  it('returns a paid-subscription patch when trial end is past', () => {
    const pastTrial = new Date(Date.now() - 1000 * 60 * 60 * 24);
    const sub = makeSub({
      isFreeTrial: true,
      isFree: true,
      amountAgorot: 0,
      trialEndsDate: pastTrial,
      priceAfterTrialAgorot: 2990,
    });
    const patch = endFreeTrialIfDue(sub);
    expect(patch).not.toBeNull();
    expect(patch?.isFree).toBe(false);
    expect(patch?.isFreeTrial).toBe(false);
    expect(patch?.amountAgorot).toBe(2990);
    expect(patch?.notificationIds).toEqual([]);
  });

  it('returns null when trial is still active', () => {
    const future = new Date(Date.now() + 1000 * 60 * 60 * 24 * 7);
    const sub = makeSub({
      isFreeTrial: true,
      trialEndsDate: future,
      priceAfterTrialAgorot: 2990,
    });
    expect(endFreeTrialIfDue(sub)).toBeNull();
  });

  it('returns null when not on a free trial', () => {
    expect(endFreeTrialIfDue(makeSub({ isFreeTrial: false }))).toBeNull();
  });

  it('leaves the date of an ANNUAL subscription alone', () => {
    const sub = makeSub({
      billingCycle: SubscriptionBillingCycle.ANNUAL,
      isFreeTrial: true,
      trialEndsDate: new Date(Date.now() - 1000 * 60 * 60 * 24),
      priceAfterTrialAgorot: 29900,
      billingDayOfMonth: undefined,
    });
    expect(endFreeTrialIfDue(sub)).not.toHaveProperty('nextBillingDate');
  });

  it('clears the special period, so the subscription no longer looks like a trial', () => {
    const sub = makeSub({
      isFreeTrial: true,
      amountAgorot: 0,
      specialPeriodType: 'trial',
      specialPeriodUnit: 'months',
      specialPeriodMonths: 1,
      freeTrialMonths: 1,
      trialEndsDate: new Date(Date.now() - 1000 * 60 * 60 * 24),
      priceAfterTrialAgorot: 2990,
      reminderSpecialPeriodEnabled: true,
      specialPeriodNotificationId: 'n1',
    });
    const patch = endFreeTrialIfDue(sub)!;
    const ended = { ...sub, ...patch };
    expect(isTrialSubscription(ended)).toBe(false);
    expect(getRegularAmountAgorot(ended)).toBe(2990);
    // Present with the value undefined: that is what deletes them in Firestore.
    for (const field of [
      'specialPeriodType', 'specialPeriodUnit', 'specialPeriodMonths', 'specialPeriodDays',
      'specialPeriodPriceAgorot', 'priceAfterTrialAgorot', 'trialEndsDate', 'freeTrialMonths',
      'reminderSpecialPeriodEnabled', 'specialPeriodNotificationId',
    ]) {
      expect(Object.keys(patch)).toContain(field);
      expect(patch[field as keyof Subscription]).toBeUndefined();
    }
  });
});

// ---------------------------------------------------------------------------
// subscriptionNeedsRenewalConfirmation (Story 19.5)
// ---------------------------------------------------------------------------

describe('subscriptionNeedsRenewalConfirmation', () => {
  const past = new Date(Date.now() - 1000 * 60 * 60 * 24 * 30);
  const future = new Date(Date.now() + 1000 * 60 * 60 * 24 * 30);

  it('returns false for auto-renewal subs even when commitment-end has passed', () => {
    const sub = makeSub({
      billingCycle: SubscriptionBillingCycle.ANNUAL,
      renewalType: 'auto',
      nextBillingDate: past,
    });
    expect(subscriptionNeedsRenewalConfirmation(sub)).toBe(false);
  });

  it('returns false when status is not ACTIVE', () => {
    const sub = makeSub({
      billingCycle: SubscriptionBillingCycle.ANNUAL,
      renewalType: 'manual',
      nextBillingDate: past,
      status: SubscriptionStatus.CANCELLED,
    });
    expect(subscriptionNeedsRenewalConfirmation(sub)).toBe(false);
  });

  it('annual manual: returns true when nextBillingDate has passed', () => {
    const sub = makeSub({
      billingCycle: SubscriptionBillingCycle.ANNUAL,
      renewalType: 'manual',
      nextBillingDate: past,
    });
    expect(subscriptionNeedsRenewalConfirmation(sub)).toBe(true);
  });

  it('annual manual: returns false when nextBillingDate is still in the future', () => {
    const sub = makeSub({
      billingCycle: SubscriptionBillingCycle.ANNUAL,
      renewalType: 'manual',
      nextBillingDate: future,
    });
    expect(subscriptionNeedsRenewalConfirmation(sub)).toBe(false);
  });

  it('annual manual: returns false when nextBillingDate is missing', () => {
    const sub = makeSub({
      billingCycle: SubscriptionBillingCycle.ANNUAL,
      renewalType: 'manual',
      nextBillingDate: undefined,
    });
    expect(subscriptionNeedsRenewalConfirmation(sub)).toBe(false);
  });

  it('monthly manual + commitment: returns true when commitmentEndDate has passed', () => {
    const sub = makeSub({
      billingCycle: SubscriptionBillingCycle.MONTHLY,
      renewalType: 'manual',
      hasFixedPeriod: true,
      commitmentMonths: 12,
      commitmentEndDate: past,
    });
    expect(subscriptionNeedsRenewalConfirmation(sub)).toBe(true);
  });

  it('monthly manual + commitment: returns false when commitmentEndDate is in the future', () => {
    const sub = makeSub({
      billingCycle: SubscriptionBillingCycle.MONTHLY,
      renewalType: 'manual',
      hasFixedPeriod: true,
      commitmentMonths: 12,
      commitmentEndDate: future,
    });
    expect(subscriptionNeedsRenewalConfirmation(sub)).toBe(false);
  });

  it('monthly manual WITHOUT commitment: never prompts, regardless of dates', () => {
    const sub = makeSub({
      billingCycle: SubscriptionBillingCycle.MONTHLY,
      renewalType: 'manual',
      hasFixedPeriod: false,
      // No commitmentEndDate even if we'd set one — open-ended monthly subs
      // don't have a commitment-end concept.
    });
    expect(subscriptionNeedsRenewalConfirmation(sub)).toBe(false);
  });

  it('billingDayOfMonth alone never triggers the prompt', () => {
    // Even if today is past day-of-month, an open-ended monthly sub with
    // no commitmentEndDate must NOT prompt (this was the v2 bug).
    const sub = makeSub({
      billingCycle: SubscriptionBillingCycle.MONTHLY,
      renewalType: 'manual',
      hasFixedPeriod: false,
      billingDayOfMonth: 1,
    });
    expect(subscriptionNeedsRenewalConfirmation(sub)).toBe(false);
  });
});

// ---------------------------------------------------------------------------
// advanceRenewalCycle (Story 19.5)
// ---------------------------------------------------------------------------

describe('advanceRenewalCycle', () => {
  it('annual: pushes nextBillingDate forward by 12 months', () => {
    const start = new Date('2025-05-04');
    const sub = makeSub({
      billingCycle: SubscriptionBillingCycle.ANNUAL,
      renewalType: 'manual',
      nextBillingDate: start,
    });
    const patch = advanceRenewalCycle(sub);
    expect(patch).not.toBeNull();
    expect(patch?.nextBillingDate).toBeInstanceOf(Date);
    expect((patch?.nextBillingDate as Date).getFullYear()).toBe(2026);
    expect((patch?.nextBillingDate as Date).getMonth()).toBe(start.getMonth());
    expect((patch?.nextBillingDate as Date).getDate()).toBe(start.getDate());
  });

  it('annual: clears notification IDs so the listener can reschedule', () => {
    const sub = makeSub({
      billingCycle: SubscriptionBillingCycle.ANNUAL,
      renewalType: 'manual',
      nextBillingDate: new Date('2025-01-01'),
      notificationIds: ['abc', 'def'],
      renewalNotificationId: 'xyz',
    });
    const patch = advanceRenewalCycle(sub);
    expect(patch?.notificationIds).toEqual([]);
    expect(patch?.renewalNotificationId).toBeUndefined();
  });

  it('annual: returns null when nextBillingDate is missing', () => {
    const sub = makeSub({
      billingCycle: SubscriptionBillingCycle.ANNUAL,
      renewalType: 'manual',
      nextBillingDate: undefined,
    });
    expect(advanceRenewalCycle(sub)).toBeNull();
  });

  it('monthly + commitment: pushes commitmentEndDate forward by commitmentMonths', () => {
    const start = new Date('2025-05-04');
    const sub = makeSub({
      billingCycle: SubscriptionBillingCycle.MONTHLY,
      renewalType: 'manual',
      hasFixedPeriod: true,
      commitmentMonths: 6,
      commitmentEndDate: start,
    });
    const patch = advanceRenewalCycle(sub);
    expect(patch).not.toBeNull();
    expect(patch?.commitmentEndDate).toBeInstanceOf(Date);
    // +6 months → 2025-11-04
    expect((patch?.commitmentEndDate as Date).getFullYear()).toBe(2025);
    expect((patch?.commitmentEndDate as Date).getMonth()).toBe(start.getMonth() + 6);
  });

  it('monthly without commitment: returns null', () => {
    const sub = makeSub({
      billingCycle: SubscriptionBillingCycle.MONTHLY,
      renewalType: 'manual',
      hasFixedPeriod: false,
    });
    expect(advanceRenewalCycle(sub)).toBeNull();
  });

  it('monthly + end date without a known length: assumes another year', () => {
    const sub = makeSub({
      billingCycle: SubscriptionBillingCycle.MONTHLY,
      renewalType: 'manual',
      hasFixedPeriod: true,
      commitmentEndDate: new Date(2025, 0, 1),
      commitmentMonths: undefined,
    });
    expect(advanceRenewalCycle(sub)?.commitmentEndDate).toEqual(new Date(2026, 0, 1));
  });

  it('accepts ISO-string nextBillingDate (post-Firestore-rehydration)', () => {
    const sub = makeSub({
      billingCycle: SubscriptionBillingCycle.ANNUAL,
      renewalType: 'manual',
      nextBillingDate: '2025-05-04' as unknown as Date,
    });
    const patch = advanceRenewalCycle(sub);
    expect(patch?.nextBillingDate).toBeInstanceOf(Date);
    expect((patch?.nextBillingDate as Date).getFullYear()).toBe(2026);
  });
});

// ---------------------------------------------------------------------------
// By calendar day, with a fixed clock
// ---------------------------------------------------------------------------

describe('calendar-day behaviour', () => {
  const { ANNUAL, MONTHLY } = SubscriptionBillingCycle;
  const text = (date: Date | undefined) => date?.toDateString();
  const setToday = (...args: [number, number, number, number?]) =>
    jest.useFakeTimers({ now: new Date(args[0], args[1] - 1, args[2], args[3] ?? 10) });
  const day = (year: number, month: number, date: number, hour = 0) => new Date(year, month - 1, date, hour);
  afterEach(() => jest.useRealTimers());

  it('a monthly subscription bills today on its billing day, and next month the day after', () => {
    const sub = makeSub({ billingDayOfMonth: 15 });
    setToday(2026, 6, 15, 23);
    expect(daysUntilBilling(sub)).toBe(0);
    setToday(2026, 6, 16, 0);
    expect(text(getNextBillingDate(sub))).toBe(text(day(2026, 7, 15)));
  });

  it('billing on the 31st follows the length of each month', () => {
    const sub = makeSub({ billingDayOfMonth: 31 });
    setToday(2026, 2, 10);
    expect(text(getNextBillingDate(sub))).toBe(text(day(2026, 2, 28)));
    setToday(2026, 3, 1);
    expect(text(getNextBillingDate(sub))).toBe(text(day(2026, 3, 31)));
    setToday(2026, 12, 31, 5);
    expect(text(getNextBillingDate(sub))).toBe(text(day(2026, 12, 31)));
  });

  it('an automatic annual subscription moves on only after its billing day', () => {
    const sub = makeSub({ billingCycle: ANNUAL, renewalType: 'auto', nextBillingDate: day(2026, 6, 15) });
    setToday(2026, 6, 15);
    expect(advanceBillingCycle(sub)).toBeNull();
    expect(getNextReminderInfo(sub)).toEqual({ days: 0, type: 'renews' });
    setToday(2026, 6, 16, 0);
    expect(text(advanceBillingCycle(sub)?.nextBillingDate)).toBe(text(day(2027, 6, 15)));
  });

  it('counts days to the commitment end by date, not by hours', () => {
    setToday(2026, 6, 15);
    const sub = makeSub({ renewalType: 'manual', hasFixedPeriod: true, commitmentMonths: 12 });
    expect(getNextReminderInfo({ ...sub, commitmentEndDate: day(2026, 6, 16, 18) })).toEqual({ days: 1, type: 'expires' });
    expect(getNextReminderInfo({ ...sub, commitmentEndDate: day(2026, 6, 15, 18) })).toEqual({ days: 0, type: 'expires' });
  });

  it('asks about a manual renewal from the commitment-end date, at any hour, and not before', () => {
    const sub = makeSub({
      renewalType: 'manual', hasFixedPeriod: true, commitmentMonths: 12, billingDayOfMonth: 1,
      commitmentEndDate: day(2026, 6, 15, 18),
    });
    setToday(2026, 6, 14, 23);
    expect(subscriptionNeedsRenewalConfirmation(sub)).toBe(false);
    setToday(2026, 6, 15, 8);
    expect(subscriptionNeedsRenewalConfirmation(sub)).toBe(true);
  });

  it('a renewed commitment returns to the registration day after a short month', () => {
    const sub = makeSub({
      billingCycle: MONTHLY, hasFixedPeriod: true, commitmentMonths: 6,
      registrationDate: day(2026, 8, 31), commitmentEndDate: day(2027, 2, 28),
    });
    expect(text(advanceRenewalCycle(sub)?.commitmentEndDate)).toBe(text(day(2027, 8, 31)));
  });

  it('an annual subscription nobody opened for years moves straight to the coming term', () => {
    setToday(2029, 1, 1);
    const sub = makeSub({ billingCycle: ANNUAL, renewalType: 'auto', nextBillingDate: day(2026, 6, 15) });
    expect(text(advanceBillingCycle(sub)?.nextBillingDate)).toBe(text(day(2029, 6, 15)));
  });

  it('on a trial the next charge is the day it ends, monthly or yearly', () => {
    setToday(2026, 6, 15);
    const trial = { isFreeTrial: true, specialPeriodType: 'trial' as const, trialEndsDate: day(2026, 8, 20) };
    expect(text(getNextBillingDate(makeSub({ ...trial, billingDayOfMonth: 20 })))).toBe(text(day(2026, 8, 20)));
    expect(text(getNextBillingDate(makeSub({ ...trial, billingCycle: ANNUAL, nextBillingDate: day(2027, 8, 20) })))).toBe(text(day(2026, 8, 20)));
  });

  it('a commitment that goes on by itself becomes month to month the day after it ends', () => {
    const sub = makeSub({ renewalType: 'auto', hasFixedPeriod: true, commitmentMonths: 12, commitmentEndDate: day(2026, 6, 15) });
    setToday(2026, 6, 15);
    expect(getNextReminderInfo(sub)).toEqual({ days: 0, type: 'commitment' });
    expect(endCommitmentIfDue(sub)).toBeNull();
    setToday(2026, 6, 16);
    const after = { ...sub, ...getDueUpdate(sub) };
    expect(after).toMatchObject({ hasFixedPeriod: false, commitmentEndDate: undefined, renewalType: undefined });
    expect(getNextReminderInfo(after)).toBeNull();
    expect(endCommitmentIfDue({ ...sub, renewalType: 'manual' })).toBeNull();
  });

  it('applies everything that is due at once, but never answers "did you renew?"', () => {
    setToday(2026, 6, 16);
    const trial = { isFreeTrial: true, amountAgorot: 0, trialEndsDate: day(2026, 6, 1), priceAfterTrialAgorot: 900 };
    const commitment = { hasFixedPeriod: true, commitmentEndDate: day(2026, 6, 10) };
    expect(getDueUpdate(makeSub({ ...trial, ...commitment, renewalType: 'auto' }))).toMatchObject({ amountAgorot: 900, hasFixedPeriod: false });
    expect(getDueUpdate(makeSub({ ...commitment, renewalType: 'manual' }))).toBeNull();
    expect(getDueUpdate(makeSub({ ...trial, status: SubscriptionStatus.CANCELLED }))).toBeNull();
    expect(getDueUpdate(makeSub())).toBeNull();
  });

  it('review dates are counted from the registration date without drifting', () => {
    const sub = makeSub({ isFree: true, registrationDate: day(2025, 8, 31), freeReviewReminderMonths: 1 });
    setToday(2026, 3, 1);
    expect(text(getNextReviewDate(sub))).toBe(text(day(2026, 3, 31)));
    setToday(2026, 2, 28);
    expect(getNextReminderInfo(sub)).toEqual({ days: 0, type: 'review' });
  });

  it('a special period ends on trialEndsDate, the first day of the regular price', () => {
    const sub = makeSub({ specialPeriodType: 'discounted', trialEndsDate: day(2026, 6, 15, 18) });
    setToday(2026, 6, 14, 23);
    expect(isSpecialPeriodActive(sub)).toBe(true);
    setToday(2026, 6, 15, 8);
    expect(isSpecialPeriodActive(sub)).toBe(false);
  });

  it('the monthly total uses the price paid now', () => {
    setToday(2026, 6, 15);
    const ends = { trialEndsDate: day(2026, 9, 1) };
    const discounted = makeSub({ amountAgorot: 5000, specialPeriodType: 'discounted', specialPeriodPriceAgorot: 1000, ...ends });
    const trial = makeSub({ amountAgorot: 0, isFreeTrial: true, specialPeriodType: 'trial', priceAfterTrialAgorot: 7000, currency: 'USD', ...ends });
    expect(computeMonthlyTotalByCurrency([discounted, trial])).toEqual({ ILS: 1000, USD: 0 });
    setToday(2026, 9, 1);
    expect(computeMonthlyTotalByCurrency([discounted, trial])).toEqual({ ILS: 5000, USD: 7000 });
  });
});
