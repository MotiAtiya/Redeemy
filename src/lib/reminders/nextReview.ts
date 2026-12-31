import type { Subscription } from '@/types/subscriptionTypes';
import { computeReminders, type ReminderSettings } from './computeReminders';

/**
 * When the next "still worth it?" reminder of a subscription really comes, or null
 * when there is none (another kind of subscription, or reminders are off). Asked
 * from computeReminders itself, so the screen can never promise another day: it
 * knows the reminder hour, short months, and Shabbat and festivals.
 */
export function nextReviewReminder(sub: Subscription, settings: ReminderSettings, now: Date = new Date()): Date | null {
  const reminders = computeReminders(
    { credits: [], warranties: [], subscriptions: [sub], occasions: [], documents: [] },
    settings,
    // Only the date is read, so the words don't matter
    { now, language: 'he', t: (key) => key, formatAmount: String },
  );
  return reminders.find((r) => r.key === `subscription:${sub.id}:review`)?.date ?? null;
}
