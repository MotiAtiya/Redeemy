import { SubscriptionBillingCycle, SubscriptionStatus, type Subscription } from '@/types/subscriptionTypes';
import {
  addMonths,
  addYears,
  calendarDaysUntil,
  hasDayPassed,
  lastDayOfMonth,
  normalizeTimestamp,
  normalizeTimestampOrNow,
  startOfDay,
} from './dateUtils';
import { sumByCurrency } from './formatCurrency';

/** This month's billing date of a MONTHLY subscription (billing on the 31st → 28 Feb, 30 Apr, …). */
function getBillingDateThisMonth(sub: Subscription): Date {
  return addMonths(startOfDay(new Date()), 0, sub.billingDayOfMonth ?? 1);
}

/**
 * Computes the next billing date for a subscription — today, if it bills today.
 * ANNUAL: returns nextBillingDate directly.
 * MONTHLY: finds the next occurrence of billingDayOfMonth.
 */
export function getNextBillingDate(sub: Subscription): Date {
  if (sub.billingCycle === SubscriptionBillingCycle.ANNUAL) {
    return normalizeTimestampOrNow(sub.nextBillingDate);
  }
  const thisMonth = getBillingDateThisMonth(sub);
  return hasDayPassed(thisMonth)
    ? addMonths(thisMonth, 1, sub.billingDayOfMonth ?? 1)
    : thisMonth;
}

/** Calendar days until `date`, or 0 if it already passed. */
function daysLeftUntil(date: Date): number {
  return Math.max(0, calendarDaysUntil(date));
}

/**
 * Returns calendar days until next billing event.
 * Returns 0 if billing is today or in the past.
 */
export function daysUntilBilling(sub: Subscription): number {
  return daysLeftUntil(getNextBillingDate(sub));
}

/**
 * Returns calendar days until the subscription itself ends.
 * - Free trial → trialEndsDate
 * - MONTHLY with a commitment → commitmentEndDate
 * - ANNUAL → nextBillingDate (end of the current annual term)
 * - Otherwise falls back to the next billing date.
 */
export function daysUntilSubscriptionEnd(sub: Subscription): number {
  const endDate = (() => {
    if (sub.isFreeTrial && sub.trialEndsDate) return sub.trialEndsDate;
    if (sub.billingCycle === SubscriptionBillingCycle.MONTHLY) return sub.commitmentEndDate;
    return sub.nextBillingDate;
  })();
  return endDate ? daysLeftUntil(normalizeTimestampOrNow(endDate)) : daysUntilBilling(sub);
}

// ---------------------------------------------------------------------------
// Special period (free trial / discounted price)
// ---------------------------------------------------------------------------

/** The day the regular price starts: registration + the special period, at local midnight. */
export function computeSpecialPeriodEndDate(
  registrationDate: Date,
  duration: number,
  unit: 'days' | 'months',
): Date {
  const start = startOfDay(registrationDate);
  if (unit === 'months') return addMonths(start, duration);
  start.setDate(start.getDate() + duration);
  return start;
}

/** True while the trial or discounted price still applies (trialEndsDate is the first regular day). */
export function isSpecialPeriodActive(sub: Subscription): boolean {
  return !!sub.trialEndsDate && calendarDaysUntil(normalizeTimestampOrNow(sub.trialEndsDate)) > 0;
}

export function isTrialSubscription(sub: Subscription): boolean {
  return sub.isFreeTrial || sub.specialPeriodType === 'trial';
}

/** The regular price per billing period, outside any trial or discount. */
export function getRegularAmountAgorot(sub: Subscription): number {
  if (sub.isFree) return 0;
  // While on trial amountAgorot is 0; after the trial was converted it holds the price.
  return sub.isFreeTrial ? (sub.priceAfterTrialAgorot ?? 0) : sub.amountAgorot;
}

/** What the user pays per billing period right now: 0 on a trial, the discounted price during a discount. */
export function getCurrentAmountAgorot(sub: Subscription): number {
  if (!sub.isFree && isSpecialPeriodActive(sub)) {
    if (isTrialSubscription(sub)) return 0;
    if (sub.specialPeriodType === 'discounted' && sub.specialPeriodPriceAgorot) {
      return sub.specialPeriodPriceAgorot;
    }
  }
  return getRegularAmountAgorot(sub);
}

// ---------------------------------------------------------------------------
// Badge / reminder info
// ---------------------------------------------------------------------------

export type ReminderType = 'trial' | 'discounted' | 'review' | 'renews' | 'expires';

export interface ReminderInfo {
  days: number;
  type: ReminderType;
}

/**
 * Returns the relevant "next event" for the subscription badge:
 *
 * 1. Still in trial/discounted period → time until it ends
 * 2. Free or monthly no-fixed → time until next periodic review reminder
 * 3. Auto-renewing (fixed/annual) → time until next billing (badge says "מתחדש")
 * 4. Manual renewal → time until next billing (badge says "פג")
 */
export function getNextReminderInfo(sub: Subscription): ReminderInfo {
  // 1. In special period?
  if (sub.trialEndsDate && isSpecialPeriodActive(sub)) {
    return {
      days: daysLeftUntil(normalizeTimestampOrNow(sub.trialEndsDate)),
      type: sub.specialPeriodType === 'discounted' ? 'discounted' : 'trial',
    };
  }

  // 2. Free or monthly no-fixed → periodic review reminder
  if (sub.isFree || sub.hasFixedPeriod === false) {
    return { days: daysLeftUntil(getNextReviewDate(sub)), type: 'review' };
  }

  // 3. Manual renewal → expires at commitmentEndDate (if set), else nextBillingDate
  if (sub.renewalType === 'manual') {
    const expiryDate = normalizeTimestamp(sub.commitmentEndDate) ?? getNextBillingDate(sub);
    return { days: daysLeftUntil(expiryDate), type: 'expires' };
  }

  // 4. Auto-renewing → next billing date
  return { days: daysUntilBilling(sub), type: 'renews' };
}

/**
 * The next periodic review date (free and open-ended monthly subscriptions):
 * registration + a whole number of review intervals, today or later.
 */
export function getNextReviewDate(sub: Subscription): Date {
  const interval = Math.max(1, sub.freeReviewReminderMonths ?? 6);
  const registration = normalizeTimestampOrNow(sub.registrationDate);
  let months = interval;
  while (hasDayPassed(addMonths(registration, months))) months += interval;
  return addMonths(registration, months);
}

/**
 * Normalizes the amount paid right now to monthly agorot.
 * Free subscriptions and active trials return 0.
 */
export function normalizeToMonthlyAgorot(sub: Subscription): number {
  const amount = getCurrentAmountAgorot(sub);
  return sub.billingCycle === SubscriptionBillingCycle.ANNUAL ? Math.round(amount / 12) : amount;
}

/**
 * Sums all active non-free subscriptions normalized to monthly agorot.
 */
export function computeMonthlyTotal(subscriptions: Subscription[]): number {
  return subscriptions
    .filter((s) => s.status === SubscriptionStatus.ACTIVE && !s.isFree)
    .reduce((acc, s) => acc + normalizeToMonthlyAgorot(s), 0);
}

/**
 * Returns a map of currency code → monthly agorot for all active non-free subscriptions.
 * e.g. { ILS: 15000, USD: 1700 }
 */
export function computeMonthlyTotalByCurrency(
  subscriptions: Subscription[]
): Partial<Record<string, number>> {
  return sumByCurrency(
    subscriptions
      .filter((s) => s.status === SubscriptionStatus.ACTIVE && !s.isFree)
      .map((s) => ({ currency: s.currency, amount: normalizeToMonthlyAgorot(s) })),
  );
}

/**
 * Computes the commitment end date for a monthly subscription.
 * firstBillingDate + commitmentMonths months (with day clamping).
 */
export function computeCommitmentEndDate(firstBillingDate: Date, commitmentMonths: number): Date {
  return addMonths(firstBillingDate, commitmentMonths);
}

/**
 * The next yearly billing date for a signup date: the first anniversary after today.
 */
export function computeNextAnnualBillingDate(signupDate: Date): Date {
  const signup = startOfDay(signupDate);
  let years = 1;
  while (calendarDaysUntil(addYears(signup, years)) <= 0) years++;
  return addYears(signup, years);
}

/**
 * Moves the end of a term forward. An end date that was shortened to fit a short
 * month (31 Aug + 6 months → 28 Feb) goes back to the registration day.
 */
function extendTerm(sub: Subscription, termEnd: Date, months: number): Date {
  const registrationDay = normalizeTimestamp(sub.registrationDate)?.getDate() ?? 0;
  const day = termEnd.getDate();
  const wasShortened = day === lastDayOfMonth(termEnd) && registrationDay > day;
  return addMonths(termEnd, months, wasShortened ? registrationDay : day);
}

/**
 * Advances a subscription's billing cycle by one period after the billing date has passed.
 * The billing day itself still belongs to the current cycle ("renews today").
 *
 * For ANNUAL: nextBillingDate moves +1 year.
 * For MONTHLY: the billing date is derived from billingDayOfMonth at read-time, so we
 * don't mutate any stored date — we only reset notificationIds so the caller re-schedules.
 *
 * Returns a patch suitable for `updateSubscription(sub.id, patch)`.
 * Returns null when no advance is needed (nextBillingDate not passed yet / missing data).
 */
export function advanceBillingCycle(sub: Subscription): Partial<Subscription> | null {
  const resetNotifications = { notificationIds: [], renewalNotificationId: undefined };
  if (sub.billingCycle === SubscriptionBillingCycle.ANNUAL) {
    if (!sub.nextBillingDate) return null;
    const current = normalizeTimestampOrNow(sub.nextBillingDate);
    if (!hasDayPassed(current)) return null;
    return { nextBillingDate: extendTerm(sub, current, 12), ...resetNotifications };
  }
  // MONTHLY — only advance if the billing day has already passed this month.
  if (!sub.billingDayOfMonth || !hasDayPassed(getBillingDateThisMonth(sub))) return null;
  return resetNotifications;
}

/**
 * Checks whether a free trial has ended (today ≥ trialEndsDate).
 * Returns a patch that converts the subscription to a regular paid one: the price
 * becomes priceAfterTrialAgorot and every special-period field is cleared, so that
 * editing it later doesn't start the trial again.
 * An ANNUAL subscription keeps its nextBillingDate — the trial doesn't move the term.
 * Returns null when not applicable.
 */
export function endFreeTrialIfDue(sub: Subscription): Partial<Subscription> | null {
  if (!sub.isFreeTrial || !sub.trialEndsDate || !sub.priceAfterTrialAgorot) return null;
  if (isSpecialPeriodActive(sub)) return null;
  return {
    isFree: false,
    isFreeTrial: false,
    amountAgorot: sub.priceAfterTrialAgorot,
    specialPeriodType: undefined,
    specialPeriodUnit: undefined,
    specialPeriodMonths: undefined,
    specialPeriodDays: undefined,
    specialPeriodPriceAgorot: undefined,
    priceAfterTrialAgorot: undefined,
    trialEndsDate: undefined,
    freeTrialMonths: undefined,
    reminderSpecialPeriodEnabled: undefined,
    specialPeriodNotificationId: undefined,
    notificationIds: [],
    renewalNotificationId: undefined,
  };
}

/**
 * Returns the date that the current commitment period ends — the date past
 * which the user must explicitly confirm "I renewed" before the subscription
 * can continue.
 *
 *   ANNUAL                      → `nextBillingDate` (one year from registration)
 *   MONTHLY + hasFixedPeriod    → `commitmentEndDate` (registration + commitmentMonths)
 *   MONTHLY without commitment  → null (open-ended subscription, never asks for renewal)
 *
 * Returns null when the subscription has no concept of a commitment end —
 * those subs never trigger the renewal prompt.
 */
function getCurrentCommitmentEnd(sub: Subscription): Date | null {
  if (sub.billingCycle === SubscriptionBillingCycle.ANNUAL) {
    if (!sub.nextBillingDate) return null;
    return normalizeTimestampOrNow(sub.nextBillingDate);
  }
  if (sub.billingCycle === SubscriptionBillingCycle.MONTHLY) {
    if (!sub.hasFixedPeriod || !sub.commitmentEndDate) return null;
    return normalizeTimestampOrNow(sub.commitmentEndDate);
  }
  return null;
}

/**
 * True iff this subscription's current commitment period has ended (from the
 * commitment-end date itself) and the user has not yet confirmed renewal:
 *
 *   - Annual manual: prompt fires when 12 months have passed since registration.
 *   - Monthly manual + commitmentMonths: prompt fires when commitmentMonths have
 *     passed since registration.
 *   - Monthly manual without commitment: never prompts (open-ended).
 *
 * Auto-renewal subs always return false. The day-of-month a monthly sub bills
 * on is irrelevant to this prompt — that's purely a display concern.
 */
export function subscriptionNeedsRenewalConfirmation(sub: Subscription): boolean {
  if (sub.renewalType !== 'manual') return false;
  if (sub.status !== SubscriptionStatus.ACTIVE) return false;

  const commitmentEnd = getCurrentCommitmentEnd(sub);
  if (!commitmentEnd) return false;

  return calendarDaysUntil(commitmentEnd) <= 0;
}

/**
 * Returns the patch to write when the user confirms renewal — pushes the
 * relevant commitment-end date forward by one cycle:
 *
 *   ANNUAL                   → nextBillingDate += 12 months
 *   MONTHLY + commitment     → commitmentEndDate += commitmentMonths
 *
 * Also clears notification IDs so the listener reschedules them for the new
 * cycle. Returns null when no advance is possible (caller should not have
 * shown the prompt in that case).
 */
export function advanceRenewalCycle(sub: Subscription): Partial<Subscription> | null {
  if (sub.billingCycle === SubscriptionBillingCycle.ANNUAL) {
    if (!sub.nextBillingDate) return null;
    const current = normalizeTimestampOrNow(sub.nextBillingDate);
    return {
      nextBillingDate: extendTerm(sub, current, 12),
      notificationIds: [],
      renewalNotificationId: undefined,
    };
  }
  if (sub.billingCycle === SubscriptionBillingCycle.MONTHLY) {
    if (!sub.hasFixedPeriod || !sub.commitmentMonths || !sub.commitmentEndDate) return null;
    const current = normalizeTimestampOrNow(sub.commitmentEndDate);
    return {
      commitmentEndDate: extendTerm(sub, current, sub.commitmentMonths),
      notificationIds: [],
      renewalNotificationId: undefined,
    };
  }
  return null;
}
