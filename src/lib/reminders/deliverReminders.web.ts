import { setNextReminder } from '@/lib/push';
import type { Reminder } from './computeReminders';

/**
 * A browser cannot schedule notifications: the server job sends them. It tells
 * the job when the next one is due (they are sorted), so a change made here is
 * sent on time without the job loading everyone's items every run.
 */
export async function deliverReminders(reminders: Reminder[]): Promise<void> {
  await setNextReminder(reminders[0]?.date ?? null).catch(() => {});
}

/** Browsers ask only from a tap, so there is nothing to hold back. */
export function leavePermissionToScreen(_on: boolean): void {}
