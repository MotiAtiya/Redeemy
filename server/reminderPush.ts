import {
  computeReminders,
  type Reminder,
  type ReminderItems,
  type ReminderSettings,
} from '../src/lib/reminders/computeReminders';

/** One browser that asked for reminders. Settings travel with it because they are per device. */
export interface PushSubscriptionDoc {
  id: string;
  userId: string;
  endpoint: string;
  keys: { p256dh: string; auth: string };
  language: 'he' | 'en';
  settings: ReminderSettings;
  /** YYYY-MM-DD of the last fully delivered day. */
  lastSentDay?: string;
}

export interface PushDeps {
  loadSubscriptions: () => Promise<PushSubscriptionDoc[]>;
  /** Everything the user sees in the app: their own items, or the whole family's. */
  loadItems: (userId: string) => Promise<ReminderItems>;
  /** Resolves when the push service accepted it; rejects with { statusCode } otherwise. */
  send: (sub: PushSubscriptionDoc, payload: string) => Promise<void>;
  markSent: (id: string, day: string) => Promise<void>;
  remove: (id: string) => Promise<void>;
  translate: (language: 'he' | 'en') => (key: string, params?: Record<string, unknown>) => string;
  formatAmount: (amount: number, currency: string | undefined) => string;
}

export interface PushResult {
  sent: number;
  skipped: number;
  removed: number;
  failed: number;
}

export function dayKey(d: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** Every reminder that belongs to the calendar day of `now`, whatever its hour. */
export function remindersForToday(
  items: ReminderItems,
  settings: ReminderSettings,
  ctx: { now: Date; language: string; t: ReturnType<PushDeps['translate']>; formatAmount: PushDeps['formatAmount'] },
): Reminder[] {
  const { now } = ctx;
  const start = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const end = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
  return computeReminders(items, settings, { ...ctx, now: new Date(start.getTime() - 1) }).filter((r) => r.date < end);
}

/**
 * Sends today's reminders to every registered browser. Runs once a day and is
 * safe to run again: a browser already marked for today is skipped, and one that
 * failed is retried. The notification tag makes a retry replace, not repeat.
 */
export async function sendDueReminders(deps: PushDeps, now: Date): Promise<PushResult> {
  const result: PushResult = { sent: 0, skipped: 0, removed: 0, failed: 0 };
  const today = dayKey(now);
  const itemsByUser = new Map<string, Promise<ReminderItems>>();

  for (const sub of await deps.loadSubscriptions()) {
    if (sub.lastSentDay === today) {
      result.skipped++;
      continue;
    }
    try {
      if (!itemsByUser.has(sub.userId)) itemsByUser.set(sub.userId, deps.loadItems(sub.userId));
      const due = remindersForToday(await itemsByUser.get(sub.userId)!, sub.settings, {
        now,
        language: sub.language,
        t: deps.translate(sub.language),
        formatAmount: deps.formatAmount,
      });
      for (const r of due) {
        await deps.send(sub, JSON.stringify({ title: r.title, body: r.body, url: r.url, tag: r.key, lang: sub.language }));
        result.sent++;
      }
      await deps.markSent(sub.id, today);
    } catch (err) {
      const status = (err as { statusCode?: number })?.statusCode;
      if (status === 404 || status === 410) {
        // The browser withdrew the permission or the site was removed from the home screen
        await deps.remove(sub.id);
        result.removed++;
      } else {
        result.failed++;
      }
    }
  }
  return result;
}
