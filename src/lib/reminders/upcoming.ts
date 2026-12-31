import { computeReminders, type ReminderItems, type ReminderSettings } from './computeReminders';

export type UpcomingKind = 'credit' | 'warranty' | 'subscription' | 'occasion' | 'document' | 'club-perks';

export interface Upcoming {
  kind: UpcomingKind;
  /** The item's id; for club-perks, the month. */
  id: string;
  /** What the reminder is, e.g. "early", "review", "sunset". */
  purpose: string;
  date: Date;
}

export const NO_ITEMS: ReminderItems = { credits: [], warranties: [], subscriptions: [], occasions: [], documents: [] };

/**
 * The reminders that will really come, nearest first, for screens that tell the
 * user when. Asked from computeReminders itself, so a screen can never promise
 * another day. `evenIfOff`: as they would be once reminders are turned on.
 */
export function upcomingReminders(
  items: Partial<ReminderItems>,
  settings: ReminderSettings,
  { now = new Date(), evenIfOff = false }: { now?: Date; evenIfOff?: boolean } = {},
): Upcoming[] {
  return computeReminders(
    { ...NO_ITEMS, ...items },
    evenIfOff ? { ...settings, notificationsEnabled: true } : settings,
    // Only the key and the date are read, so the words don't matter
    { now, language: 'he', t: (key) => key, formatAmount: String },
  ).map(({ key, date }) => {
    const [kind, id, purpose = ''] = key.split(':');
    return { kind: kind as UpcomingKind, id, purpose, date };
  });
}
