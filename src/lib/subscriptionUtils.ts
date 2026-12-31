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
 * On a trial: the day it ends, which is when paying starts.
 * ANNUAL: returns nextBillingDate directly.
 * MONTHLY: finds the next occurrence of billingDayOfMonth.
 */
export function getNextBillingDate(sub: Subscription): Date {
  if (isTrialSubscription(sub) && isSpecialPeriodActive(sub)) {
    return startOfDay(normalizeTimestampOrNow(sub.trialEndsDate));
  }
  if (sub.billingCycle === SubscriptionBillingCycle.ANNUAL) {
    return normalizeTimestampOrNow(sub.nextBillingDate);
  }
  const thisMonth = getBillingDateThisMonth(sub);
  return hasDayPassed(thisMonth)
    ? addMonths(thisMonth, 1, sub.billingDayOfMonth ?? 1)
    : thisMonth;
}

/** A paid monthly subscription whose billing day the user has not given (quick add doesn't ask it). */
export function isBillingDayUnknown(sub: Subscription): boolean {
  return !sub.isFree
    && sub.billingCycle === SubscriptionBillingCycle.MONTHLY
    && sub.billingDayOfMonth === undefined
    && !(isTrialSubscription(sub) && isSpecialPeriodActive(sub));
}

/**
 * When money is next taken, or null when nothing will be: a free or ended
 * subscription, one that waits for "did you renew?", and one that ends before
 * its next charge. Also null when the billing day is not known.
 */
export function getNextChargeDate(sub: Subscription): Date | null {
  if (sub.isFree || sub.status !== SubscriptionStatus.ACTIVE || subscriptionNeedsRenewalConfirmation(sub)) return null;
  if (isBillingDayUnknown(sub)) return null;
  const next = getNextBillingDate(sub);
  if (sub.renewalType !== 'manual' || isSpecialPeriodActive(sub)) return next;
  const end = getCurrentCommitmentEnd(sub);
  return end && calendarDaysUntil(next, end) >= 0 ? null : next;
}

/** Calendar days until `date`, or 0 if it already passed. */
function daysLeftUntil(date: Date): number {
  return Math.max(0, calendarDaysUntil(date));
}

/** Sorted after every known billing day. */
const UNKNOWN_BILLING_DAYS = 10_000;

/**
 * Returns calendar days until next billing event.
 * Returns 0 if billing is today or in the past.
 */
export function daysUntilBilling(sub: Subscription): number {
  if (isBillingDayUnknown(sub)) return UNKNOWN_BILLING_DAYS;
  return daysLeftUntil(getNextBillingDate(sub));
}

// ---------------------------------------------------------------------------
// Special period (free trial / discounted price)
// ---------------------------------------------------------------------------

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

export type ReminderType = 'trial' | 'discounted' | 'review' | 'renews' | 'commitment' | 'expires';

export interface ReminderInfo {
  days: number;
  type: ReminderType;
}

/**
 * The next date worth knowing about, for the badge on the card:
 *
 * 1. Trial or discount → when the price changes
 * 2. Free → the next "still need it?" reminder
 * 3. Annual → when it renews, or expires if the user has to renew it
 * 4. Monthly with an end date → when the commitment ends, or when it expires
 * 5. Month to month → null: the next billing date says everything
 */
export function getNextReminderInfo(sub: Subscription): ReminderInfo | null {
  if (sub.trialEndsDate && isSpecialPeriodActive(sub)) {
    return {
      days: daysLeftUntil(normalizeTimestampOrNow(sub.trialEndsDate)),
      type: sub.specialPeriodType === 'discounted' ? 'discounted' : 'trial',
    };
  }
  if (sub.isFree) return sub.noReviewReminder ? null : { days: daysLeftUntil(getNextReviewDate(sub)), type: 'review' };

  const isManual = sub.renewalType === 'manual';
  if (sub.billingCycle === SubscriptionBillingCycle.ANNUAL) {
    return { days: daysUntilBilling(sub), type: isManual ? 'expires' : 'renews' };
  }
  const end = getCurrentCommitmentEnd(sub);
  if (!end) return null;
  return { days: daysLeftUntil(end), type: isManual ? 'expires' : 'commitment' };
}

/**
 * The next periodic review date (free and open-ended monthly subscriptions):
 * registration (or the day it was added) + a whole number of review intervals, today or later.
 */
export function getNextReviewDate(sub: Subscription): Date {
  const interval = Math.max(1, sub.freeReviewReminderMonths ?? 6);
  const registration = normalizeTimestampOrNow(sub.registrationDate ?? sub.createdAt);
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
 * What the active subscriptions cost in a year at today's prices, per currency:
 * twelve monthly charges, or one annual charge. Same prices as the monthly total
 * beside it (a discount at its price, a trial at nothing), so the two agree.
 */
export function computeYearlyTotalByCurrency(
  subscriptions: Subscription[]
): Partial<Record<string, number>> {
  return sumByCurrency(
    subscriptions
      .filter((s) => s.status === SubscriptionStatus.ACTIVE && !s.isFree)
      .map((s) => ({
        currency: s.currency,
        amount: getCurrentAmountAgorot(s) * (s.billingCycle === SubscriptionBillingCycle.ANNUAL ? 1 : 12),
      })),
  );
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
 * Moves the stored end of an ANNUAL term past today. The billing day itself still
 * belongs to the current year ("renews today"). Null when there is nothing to move;
 * monthly billing dates are derived from billingDayOfMonth and never stored.
 */
export function advanceBillingCycle(sub: Subscription): Partial<Subscription> | null {
  if (sub.billingCycle !== SubscriptionBillingCycle.ANNUAL || !sub.nextBillingDate) return null;
  const current = normalizeTimestampOrNow(sub.nextBillingDate);
  if (!hasDayPassed(current)) return null;
  let months = 12;
  while (hasDayPassed(extendTerm(sub, current, months))) months += 12;
  return { nextBillingDate: extendTerm(sub, current, months), notificationIds: [], renewalNotificationId: undefined };
}

/**
 * A monthly subscription that goes on by itself after its commitment becomes a
 * plain month-to-month one: nobody is bound any more, and nothing new starts.
 */
export function endCommitmentIfDue(sub: Subscription): Partial<Subscription> | null {
  if (sub.billingCycle !== SubscriptionBillingCycle.MONTHLY || sub.renewalType === 'manual') return null;
  const end = getCurrentCommitmentEnd(sub);
  if (!end || !hasDayPassed(end)) return null;
  return {
    hasFixedPeriod: false,
    commitmentMonths: undefined,
    commitmentEndDate: undefined,
    renewalType: undefined,
    freeReviewReminderMonths: sub.freeReviewReminderMonths ?? 6,
  };
}

/**
 * Everything that time alone changes in a subscription, as one patch.
 * Null when it is up to date, or waiting for the user to answer "did you renew?".
 */
export function getDueUpdate(sub: Subscription): Partial<Subscription> | null {
  if (sub.status !== SubscriptionStatus.ACTIVE || subscriptionNeedsRenewalConfirmation(sub)) return null;
  const patches = [endFreeTrialIfDue(sub), advanceBillingCycle(sub), endCommitmentIfDue(sub)].filter((p) => p !== null);
  return patches.length ? Object.assign({}, ...patches) : null;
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
 * Where the next term would end: one more term after the one that is over, and
 * never in the past. Only a suggestion, the user says what was actually agreed.
 */
export function suggestedRenewalEnd(sub: Subscription): Date | null {
  const end = getCurrentCommitmentEnd(sub);
  if (!end) return null;
  const term = sub.billingCycle === SubscriptionBillingCycle.ANNUAL ? 12 : sub.commitmentMonths ?? 12;
  let months = term;
  while (calendarDaysUntil(extendTerm(sub, end, months)) <= 0) months += term;
  return extendTerm(sub, end, months);
}

/** What to store when the user renewed until `end`. */
export function renewUntil(sub: Subscription, end: Date): Partial<Subscription> {
  return {
    ...(sub.billingCycle === SubscriptionBillingCycle.ANNUAL ? { nextBillingDate: end } : { commitmentEndDate: end }),
    notificationIds: [],
    renewalNotificationId: undefined,
  };
}
