import { nextReviewReminder } from '@/lib/reminders/nextReview';
import type { ReminderSettings } from '@/lib/reminders/computeReminders';
import { SubscriptionBillingCycle, SubscriptionStatus, type Subscription } from '@/types/subscriptionTypes';

const NOW = new Date(2026, 11, 31, 8);
const SETTINGS = {
  notificationsEnabled: true, notificationHour: 9, notificationMinute: 0, subscriptionReminderDays: 3, subscriptionLastDayAlert: true,
} as ReminderSettings;
const sub = (o: Partial<Subscription> = {}) =>
  ({ id: 's', serviceName: 'Max', status: SubscriptionStatus.ACTIVE, isFree: false, billingCycle: SubscriptionBillingCycle.MONTHLY, billingDayOfMonth: 31, hasFixedPeriod: false, registrationDate: new Date(2026, 0, 31), freeReviewReminderMonths: 12, ...o }) as Subscription;

describe('when the next review reminder comes', () => {
  it('is a whole number of periods after the registration, at the reminder hour', () => {
    expect(nextReviewReminder(sub(), SETTINGS, NOW)).toEqual(new Date(2027, 0, 31, 9));
    expect(nextReviewReminder(sub({ freeReviewReminderMonths: 6 }), SETTINGS, NOW)).toEqual(new Date(2027, 0, 31, 9));
  });

  it('is the day it is really sent, before Shabbat', () => {
    // 2 January 2027 is a Shabbat
    const s = sub({ registrationDate: new Date(2026, 0, 2) });
    expect(nextReviewReminder(s, SETTINGS, NOW)).toEqual(new Date(2027, 0, 2, 9));
    expect(nextReviewReminder(s, { ...SETTINGS, shabbatMode: true }, NOW)).toEqual(new Date(2027, 0, 1, 9));
  });

  it('is nothing when no such reminder will come', () => {
    expect(nextReviewReminder(sub({ noReviewReminder: true }), SETTINGS, NOW)).toBeNull();
    expect(nextReviewReminder(sub(), { ...SETTINGS, notificationsEnabled: false }, NOW)).toBeNull();
    expect(nextReviewReminder(sub({ status: SubscriptionStatus.CANCELLED }), SETTINGS, NOW)).toBeNull();
    expect(nextReviewReminder(sub({ billingCycle: SubscriptionBillingCycle.ANNUAL, nextBillingDate: new Date(2027, 5, 1) }), SETTINGS, NOW)).toBeNull();
  });
});
