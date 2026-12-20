import type { Reminder } from './computeReminders';

/** A browser cannot schedule local notifications; the push job on the server sends them. */
export async function deliverReminders(_reminders: Reminder[]): Promise<void> {}
