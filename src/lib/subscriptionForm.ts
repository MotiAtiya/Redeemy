import {
  SubscriptionBillingCycle,
  SubscriptionStatus,
  type Subscription,
} from '@/types/subscriptionTypes';
import type { CurrencyCode } from '@/constants/currencySymbols';
import { CLUB_CATEGORY, isClub, type PerkType } from './clubs';
import { addMonths, calendarDaysUntil, normalizeTimestamp, startOfDay } from './dateUtils';
import {
  getNextBillingDate,
  getRegularAmountAgorot,
  isBillingDayUnknown,
  isSpecialPeriodActive,
  isTrialSubscription,
} from './subscriptionUtils';

/**
 * What the form asks, and how it maps to a stored subscription.
 *
 * The form asks for the dates that matter (next charge, until when the current
 * price holds, until when the user is bound) and never derives them from a
 * signup date and durations: every service counts those differently.
 */

export type Billing = 'monthly' | 'annual' | 'free';

/** What is paid right now, compared with the regular price. */
export type Offer = 'regular' | 'trial' | 'discount';

/**
 * open        goes on until cancelled (annual: renews every year)
 * commitment  monthly only: bound until a date, then goes on month to month
 * fixed       ends on a date unless the user renews it (annual: at the end of the year)
 */
export type Term = 'open' | 'commitment' | 'fixed';

/**
 * A service, or a customer club. A club is free or has a membership fee until a
 * date (billing 'annual', offer 'regular'), and may have a benefit month.
 */
export type Kind = 'subscription' | 'club';
export type Perk = PerkType | 'none';

/** 0 = no periodic review. */
export const NO_REVIEW = 0;
export const REVIEW_MONTHS = [NO_REVIEW, 3, 6, 12];
export const DEFAULT_REVIEW_MONTHS = 6;
/** A club reminds of its dates (benefit month, renewal), not "is it still worth it". */
export const DEFAULT_CLUB_REVIEW_MONTHS = NO_REVIEW;
/** Assumed length of a new term when the user says "I renewed". */
export const DEFAULT_TERM_MONTHS = 12;

export interface SubscriptionForm {
  kind: Kind;
  serviceName: string;
  category: string;
  currency: CurrencyCode;
  notes: string;
  billing: Billing;
  /** The regular price per charge (per month, or per year). */
  amountAgorot: number;
  offer: Offer;
  /** The price per charge while the discount lasts. */
  discountAgorot: number;
  /** On a trial this is also the day the trial ends. Null: a monthly one whose billing day is not known. */
  nextCharge: Date | null;
  discountEnd: Date;
  term: Term;
  termEnd: Date;
  /** NO_REVIEW for none. */
  reviewMonths: number;
  perk: Perk;
  /** 1–12; only with a perk. */
  perkMonth?: number;
}

export type SubscriptionDetails = Omit<Subscription, 'id' | 'userId' | 'createdAt' | 'updatedAt'>;

/** Dates to start from until the user picks one. */
export function defaultNextCharge(billing: Billing, offer: Offer): Date {
  return addMonths(startOfDay(new Date()), billing === 'annual' && offer !== 'trial' ? 12 : 1);
}
export function defaultPeriodEnd(): Date {
  return addMonths(startOfDay(new Date()), 12);
}

/** Subscriptions that nothing will ever end or renew get a periodic "still worth it?" reminder. */
export function hasPeriodicReview(billing: Billing, term: Term): boolean {
  return billing === 'free' || (billing === 'monthly' && term === 'open');
}

type StoredAnswers = Pick<
  SubscriptionForm,
  'kind' | 'billing' | 'offer' | 'term' | 'amountAgorot' | 'discountAgorot' | 'reviewMonths' | 'perk' | 'perkMonth'
> & {
  nextCharge?: Date;
  discountEnd?: Date;
  termEnd?: Date;
};

/** The answers behind a saved subscription. A trial or discount that is over counts as the regular price. */
export function answersFromSubscription(sub: Subscription): StoredAnswers {
  const billing: Billing = sub.isFree
    ? 'free'
    : sub.billingCycle === SubscriptionBillingCycle.ANNUAL ? 'annual' : 'monthly';
  const offer: Offer = sub.isFree || !isSpecialPeriodActive(sub)
    ? 'regular'
    : isTrialSubscription(sub) ? 'trial' : 'discount';
  const termEnd = billing === 'monthly' && sub.hasFixedPeriod !== false
    ? normalizeTimestamp(sub.commitmentEndDate)
    : undefined;

  let term: Term = 'open';
  if (billing === 'annual') term = sub.renewalType === 'manual' ? 'fixed' : 'open';
  else if (termEnd) term = sub.renewalType === 'manual' ? 'fixed' : 'commitment';

  return {
    kind: isClub(sub) ? 'club' : 'subscription',
    billing,
    offer,
    term,
    amountAgorot: getRegularAmountAgorot(sub),
    discountAgorot: offer === 'discount' ? (sub.specialPeriodPriceAgorot ?? 0) : 0,
    reviewMonths: sub.noReviewReminder ? NO_REVIEW : sub.freeReviewReminderMonths ?? DEFAULT_REVIEW_MONTHS,
    perk: sub.perkType && sub.perkMonth ? sub.perkType : 'none',
    perkMonth: sub.perkType ? sub.perkMonth : undefined,
    nextCharge: billing === 'free' || isBillingDayUnknown(sub) ? undefined : getNextBillingDate(sub),
    discountEnd: offer === 'discount' ? normalizeTimestamp(sub.trialEndsDate) : undefined,
    termEnd,
  };
}

function isSameDay(a: Date | undefined, b: Date): boolean {
  return !!a && calendarDaysUntil(a, b) === 0;
}

/**
 * The fields to store. Answers that were not changed in an edit keep their stored
 * dates: a billing day of 31 must survive an edit in a month that has only 30 days.
 * Fields that don't apply are undefined, so that an edit removes them.
 */
export function subscriptionDetails(
  form: SubscriptionForm,
  existing: Subscription | undefined,
  reminderDays: number,
): SubscriptionDetails {
  const isClubKind = form.kind === 'club';
  // A club is free or paid until a date, at its regular price
  const billing: Billing = isClubKind && form.billing === 'monthly' ? 'free' : form.billing;
  const offer: Offer = isClubKind ? 'regular' : form.offer;
  const hasPerk = isClubKind && form.perk !== 'none' && !!form.perkMonth;
  const review = hasPeriodicReview(billing, form.term);
  const isFree = billing === 'free';
  const isMonthly = billing === 'monthly';
  const isAnnual = billing === 'annual';
  const isTrial = !isFree && offer === 'trial';
  const isDiscount = !isFree && offer === 'discount';

  const before = existing && answersFromSubscription(existing);
  const sameCharge =
    !!before &&
    before.billing === billing &&
    (before.offer === 'trial') === isTrial &&
    !!form.nextCharge &&
    isSameDay(before.nextCharge, form.nextCharge);

  const nextCharge = startOfDay(form.nextCharge ?? new Date());
  const hasTermEnd = isMonthly && form.term !== 'open';
  const sameTermEnd = hasTermEnd && isSameDay(before?.termEnd, form.termEnd);

  return {
    serviceName: form.serviceName.trim(),
    // The club category on a free or yearly service would make it a club
    category: isClubKind ? CLUB_CATEGORY : form.category === CLUB_CATEGORY && billing !== 'monthly' ? 'other' : form.category,
    notes: form.notes.trim() || undefined,
    currency: isFree ? undefined : form.currency,
    // Saving an ended subscription brings it back
    status: SubscriptionStatus.ACTIVE,
    cancelledAt: undefined,
    expiredAt: undefined,
    reminderDays,

    isFree,
    billingCycle: isAnnual ? SubscriptionBillingCycle.ANNUAL : SubscriptionBillingCycle.MONTHLY,
    amountAgorot: isFree || isTrial ? 0 : form.amountAgorot,

    billingDayOfMonth: !isMonthly || !form.nextCharge
      ? undefined
      : sameCharge ? existing!.billingDayOfMonth : nextCharge.getDate(),
    // The end of the paid year. On a trial the first year starts when the trial ends.
    nextBillingDate: !isAnnual
      ? undefined
      : sameCharge ? existing!.nextBillingDate : isTrial ? addMonths(nextCharge, 12) : nextCharge,

    isFreeTrial: isTrial,
    specialPeriodType: isTrial ? 'trial' : isDiscount ? 'discounted' : undefined,
    trialEndsDate: isTrial ? nextCharge : isDiscount ? startOfDay(form.discountEnd) : undefined,
    priceAfterTrialAgorot: isTrial ? form.amountAgorot : undefined,
    specialPeriodPriceAgorot: isDiscount ? form.discountAgorot : undefined,
    reminderSpecialPeriodEnabled: isTrial || isDiscount ? true : undefined,
    // Durations from older versions: the end date says it all.
    specialPeriodUnit: undefined,
    specialPeriodMonths: undefined,
    specialPeriodDays: undefined,
    freeTrialMonths: undefined,

    hasFixedPeriod: isMonthly ? hasTermEnd : undefined,
    commitmentEndDate: !hasTermEnd
      ? undefined
      : sameTermEnd ? existing!.commitmentEndDate : startOfDay(form.termEnd),
    commitmentMonths: hasTermEnd ? (existing?.commitmentMonths ?? DEFAULT_TERM_MONTHS) : undefined,
    renewalType: isAnnual || hasTermEnd ? (form.term === 'fixed' ? 'manual' : 'auto') : undefined,

    freeReviewReminderMonths: review && form.reviewMonths !== NO_REVIEW ? form.reviewMonths : undefined,
    noReviewReminder: review && form.reviewMonths === NO_REVIEW ? true : undefined,

    perkType: hasPerk ? (form.perk as PerkType) : undefined,
    perkMonth: hasPerk ? form.perkMonth : undefined,
  };
}
