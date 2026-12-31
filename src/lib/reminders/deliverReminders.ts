import * as Notifications from 'expo-notifications';
import { requestNotificationPermission } from '@/lib/notifications';
import type { Reminder } from './computeReminders';

/** iOS keeps at most 64 pending local notifications per app. */
const MAX_SCHEDULED = 60;

/**
 * A screen is about to ask for permission itself, with the reason beside it, so the
 * system's question must not come up first. After "later" it stays so until the app is
 * opened again.
 */
let askingElsewhere = false;
export function leavePermissionToScreen(on: boolean): void {
  askingElsewhere = on;
}

/** Same reminder, time and text → same id, so an unchanged reminder is left alone. */
export function reminderId(r: Reminder): string {
  let hash = 0;
  for (const ch of `${r.title}\n${r.body}`) hash = (hash * 31 + ch.charCodeAt(0)) | 0;
  return `${r.key}|${r.date.getTime()}|${hash}`;
}

/**
 * Makes this phone's pending notifications match `reminders` exactly: cancels
 * whatever should no longer fire (including leftovers of older app versions)
 * and schedules what is missing.
 */
async function reconcile(reminders: Reminder[]): Promise<void> {
  const wanted = new Map(reminders.slice(0, MAX_SCHEDULED).map((r) => [reminderId(r), r]));
  const pending = await Notifications.getAllScheduledNotificationsAsync();
  const pendingIds = new Set(pending.map((p) => p.identifier));

  for (const id of pendingIds) {
    if (!wanted.has(id)) await Notifications.cancelScheduledNotificationAsync(id);
  }

  const missing = [...wanted].filter(([id]) => !pendingIds.has(id));
  if (missing.length === 0) return;
  if (askingElsewhere && !(await Notifications.getPermissionsAsync()).granted) return;
  if (!(await requestNotificationPermission())) return;
  for (const [identifier, r] of missing) {
    await Notifications.scheduleNotificationAsync({
      identifier,
      content: { title: r.title, body: r.body, data: { url: r.url } },
      trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: r.date },
    });
  }
}

let queue: Promise<void> = Promise.resolve();

/** Runs are serialised: two overlapping runs could both schedule the same reminder. */
export function deliverReminders(reminders: Reminder[]): Promise<void> {
  queue = queue.then(() => reconcile(reminders)).catch((err) => {
    console.warn('[reminders] sync failed', err);
  });
  return queue;
}
