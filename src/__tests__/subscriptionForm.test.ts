import {
  answersFromSubscription,
  defaultNextCharge,
  subscriptionDetails,
  type SubscriptionForm,
} from '@/lib/subscriptionForm';
import {
  getCurrentAmountAgorot,
  getDueUpdate,
  getNextBillingDate,
  subscriptionNeedsRenewalConfirmation,
} from '@/lib/subscriptionUtils';
import type { Subscription } from '@/types/subscriptionTypes';

const day = (year: number, month: number, date: number) => new Date(year, month - 1, date);
const setToday = (year: number, month: number, date: number) =>
  jest.useFakeTimers({ now: new Date(year, month - 1, date, 10) });
beforeEach(() => setToday(2026, 6, 15));
afterEach(() => jest.useRealTimers());

const form = (o: Partial<SubscriptionForm> = {}): SubscriptionForm => ({
  kind: 'subscription', perk: 'none', serviceName: ' Gym ', category: 'fitness', currency: 'ILS', notes: '', billing: 'monthly', amountAgorot: 10000,
  offer: 'regular', discountAgorot: 0, nextCharge: day(2026, 7, 1), discountEnd: day(2027, 1, 1), term: 'open',
  termEnd: day(2027, 5, 1), reviewMonths: 6, ...o,
});
const save = (o: Partial<SubscriptionForm> = {}, existing?: Subscription): Subscription =>
  ({ id: 's', userId: 'u', createdAt: day(2026, 6, 15), updatedAt: day(2026, 6, 15), ...existing, ...subscriptionDetails(form(o), existing, 7) });
/** Opens a saved subscription in the form and saves it without touching anything. */
const resave = (sub: Subscription) => {
  const { nextCharge, discountEnd, termEnd, ...answers } = answersFromSubscription(sub);
  return save({ ...answers, ...(nextCharge && { nextCharge }), ...(discountEnd && { discountEnd }), ...(termEnd && { termEnd }) }, sub);
};

const cases: [string, Partial<SubscriptionForm>, Partial<Subscription>][] = [
  ['month to month', {}, { billingDayOfMonth: 1, hasFixedPeriod: false, renewalType: undefined, freeReviewReminderMonths: 6 }],
  ['monthly with a commitment', { term: 'commitment' }, { hasFixedPeriod: true, commitmentEndDate: day(2027, 5, 1), renewalType: 'auto', freeReviewReminderMonths: undefined }],
  ['monthly that ends', { term: 'fixed' }, { hasFixedPeriod: true, commitmentEndDate: day(2027, 5, 1), renewalType: 'manual' }],
  ['monthly on a trial', { offer: 'trial' }, { amountAgorot: 0, isFreeTrial: true, priceAfterTrialAgorot: 10000, trialEndsDate: day(2026, 7, 1) }],
  ['monthly with a discount', { offer: 'discount', discountAgorot: 5000 }, { amountAgorot: 10000, specialPeriodPriceAgorot: 5000, trialEndsDate: day(2027, 1, 1) }],
  ['annual', { billing: 'annual' }, { nextBillingDate: day(2026, 7, 1), renewalType: 'auto', billingDayOfMonth: undefined, hasFixedPeriod: undefined }],
  ['annual that ends', { billing: 'annual', term: 'fixed' }, { renewalType: 'manual', commitmentEndDate: undefined }],
  ['annual on a trial', { billing: 'annual', offer: 'trial' }, { trialEndsDate: day(2026, 7, 1), nextBillingDate: day(2027, 7, 1) }],
  ['annual on a trial that ends', { billing: 'annual', offer: 'trial', term: 'fixed' }, { nextBillingDate: day(2027, 7, 1), renewalType: 'manual' }],
  ['free', { billing: 'free' }, { isFree: true, amountAgorot: 0, currency: undefined, freeReviewReminderMonths: 6, renewalType: undefined }],
  ['free, with no review', { billing: 'free', reviewMonths: 0 }, { freeReviewReminderMonths: undefined, noReviewReminder: true }],
  ['a free club with a birthday benefit', { kind: 'club', billing: 'free', reviewMonths: 0, perk: 'birthday', perkMonth: 3 },
    { category: 'loyalty', isFree: true, noReviewReminder: true, perkType: 'birthday', perkMonth: 3 }],
  ['a club with a fee until a date', { kind: 'club', billing: 'annual', term: 'fixed', perk: 'anniversary', perkMonth: 9 },
    { category: 'loyalty', isFree: false, amountAgorot: 10000, nextBillingDate: day(2026, 7, 1), renewalType: 'manual', perkType: 'anniversary', perkMonth: 9 }],
  ['a club without a benefit', { kind: 'club', billing: 'free', perk: 'none', perkMonth: 3 }, { perkType: undefined, perkMonth: undefined }],
];

it.each(cases)('%s: is stored right, and an untouched edit changes nothing', (_name, answers, expected) => {
  const sub = save(answers);
  expect(sub).toMatchObject(expected);
  expect(sub.serviceName).toBe('Gym');
  expect(resave(sub)).toEqual(sub);
});

it('a club is never monthly, on a trial, or out of the club category', () => {
  expect(save({ kind: 'club', billing: 'monthly', offer: 'trial', category: 'fitness' }))
    .toMatchObject({ isFree: true, isFreeTrial: false, category: 'loyalty' });
});

it('a service saved as a subscription leaves the club category', () => {
  expect(save({ billing: 'free', category: 'loyalty' }).category).toBe('other');
  // A paid monthly one is not a club anyway
  expect(save({ category: 'loyalty' }).category).toBe('loyalty');
});

it('an older free subscription in the club category opens as a club', () => {
  const old = { ...save({ billing: 'free' }), category: 'loyalty' };
  expect(answersFromSubscription(old)).toMatchObject({ kind: 'club', perk: 'none', reviewMonths: 6 });
});

it('the paid year of an annual trial starts when the trial ends', () => {
  const sub = save({ billing: 'annual', offer: 'trial', term: 'fixed' });
  expect(getNextBillingDate(sub)).toEqual(day(2026, 7, 1));
  expect(getCurrentAmountAgorot(sub)).toBe(0);
  setToday(2026, 7, 1);
  const paid = { ...sub, ...getDueUpdate(sub) };
  expect(getCurrentAmountAgorot(paid)).toBe(10000);
  expect(subscriptionNeedsRenewalConfirmation(paid)).toBe(false);
  expect(getNextBillingDate(paid)).toEqual(day(2027, 7, 1));
});

it('keeps a billing day of 31 when edited in a shorter month', () => {
  const sub = { ...save(), billingDayOfMonth: 31 };
  expect(getNextBillingDate(sub)).toEqual(day(2026, 6, 30));
  expect(resave(sub).billingDayOfMonth).toBe(31);
  expect(save({ nextCharge: day(2026, 7, 5) }, sub).billingDayOfMonth).toBe(5);
});

it('saving an ended subscription again brings it back', () => {
  const ended = { ...save(), status: 'cancelled', cancelledAt: day(2026, 1, 1), expiredAt: day(2026, 1, 1) } as Subscription;
  expect(resave(ended)).toMatchObject({ status: 'active', cancelledAt: undefined, expiredAt: undefined });
});

it('an edit does not confirm an overdue manual renewal', () => {
  const sub = { ...save({ billing: 'annual', term: 'fixed' }), nextBillingDate: day(2026, 6, 1) };
  expect(resave(sub).nextBillingDate).toEqual(day(2026, 6, 1));
  expect(subscriptionNeedsRenewalConfirmation(resave(sub))).toBe(true);
});

it('reads records of older versions', () => {
  const old = { ...save(), hasFixedPeriod: undefined, freeReviewReminderMonths: undefined };
  expect(answersFromSubscription(old)).toMatchObject({ term: 'open', reviewMonths: 6 });
  // A trial measured in months from a signup date, with a year counted from signup
  const trial: Subscription = {
    ...save({ billing: 'annual', offer: 'trial' }), registrationDate: day(2026, 6, 1), nextBillingDate: day(2027, 6, 1),
    specialPeriodUnit: 'months', specialPeriodMonths: 1, freeTrialMonths: 1,
  };
  expect(resave(trial)).toMatchObject({ nextBillingDate: day(2027, 6, 1), trialEndsDate: day(2026, 7, 1), registrationDate: day(2026, 6, 1), specialPeriodMonths: undefined });
  // An ended discount is history
  setToday(2028, 1, 1);
  expect(answersFromSubscription(save({ offer: 'discount', discountAgorot: 1 })).offer).toBe('regular');
});

it('suggests a next charge that fits the kind of subscription', () => {
  expect(defaultNextCharge('monthly', 'regular')).toEqual(day(2026, 7, 15));
  expect(defaultNextCharge('annual', 'regular')).toEqual(day(2027, 6, 15));
  expect(defaultNextCharge('annual', 'trial')).toEqual(day(2026, 7, 15));
});
