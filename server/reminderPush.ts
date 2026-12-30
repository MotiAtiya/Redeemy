import { SITE_URL } from '../src/lib/occasionLists';
import { restWindowAt } from '../src/lib/reminders/restDays';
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
  /** Everything due up to this moment was sent. */
  sentUntil?: Date;
  /**
   * When its next reminder is due, or null for none. Written here after each run,
   * and by the browser whenever its items or settings change, so a run loads
   * nobody's items until something is due.
   */
  nextAt?: Date | null;
  /** The older daily job: YYYY-MM-DD of the last day sent in full. */
  lastSentDay?: string;
}

export interface PushDeps {
  loadSubscriptions: () => Promise<PushSubscriptionDoc[]>;
  /** Everything the user sees in the app: their own items, or the whole family's. */
  loadItems: (userId: string) => Promise<ReminderItems>;
  /** Resolves when the push service accepted it; rejects with { statusCode } otherwise. */
  send: (sub: PushSubscriptionDoc, payload: string) => Promise<void>;
  /** Keeps a stored `nextAt` that is earlier and still ahead: the browser may have written it during the run. */
  markSent: (id: string, sentUntil: Date, nextAt: Date | null) => Promise<void>;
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

/** A reminder missed by more than this (the job did not run) is not sent late. */
const LATE_LIMIT_MS = 12 * 60 * 60 * 1000;

export function dayKey(d: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

const startOfDay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate());

/** Up to when this browser already has its reminders. */
export function sentUntilOf(sub: PushSubscriptionDoc, now: Date): Date {
  if (sub.sentUntil) return sub.sentUntil;
  if (sub.lastSentDay !== dayKey(now)) return startOfDay(now);
  // The older job sent the day's reminders in the morning, all at the hour the
  // browser could not change. Later ones (at sunset) did not exist then.
  const { notificationHour = 9, notificationMinute = 0 } = sub.settings ?? {};
  const hour = new Date(now.getFullYear(), now.getMonth(), now.getDate(), notificationHour, notificationMinute);
  return hour > now ? hour : now;
}

/**
 * Whether a run has to look at this browser: a reminder is due, or it was not
 * looked at yet today (a relative's change made elsewhere reaches it that way).
 */
export function isDue(sub: PushSubscriptionDoc, now: Date): boolean {
  if (sub.nextAt === undefined || sentUntilOf(sub, now) <= startOfDay(now)) return true;
  return sub.nextAt !== null && sub.nextAt <= now;
}

/**
 * The reminders due since `sentUntil` (at most LATE_LIMIT_MS back) up to `now`,
 * when the next one is due, and up to when this covers. One that must not come
 * on Shabbat is left out if a late or retried run reaches it during Shabbat.
 */
export function dueReminders(
  items: ReminderItems,
  settings: ReminderSettings,
  sentUntil: Date,
  ctx: { now: Date; language: string; t: ReturnType<PushDeps['translate']>; formatAmount: PushDeps['formatAmount'] },
): { due: Reminder[]; nextAt: Date | null; until: Date } {
  const { now } = ctx;
  const from = new Date(Math.max(sentUntil.getTime(), now.getTime() - LATE_LIMIT_MS));
  const all = computeReminders(items, settings, { ...ctx, now: from });
  const resting = restWindowAt(now) !== null;
  return {
    due: all.filter((r) => r.date <= now && !(resting && r.notOnShabbat)),
    nextAt: all.find((r) => r.date > now)?.date ?? null,
    until: from > now ? from : now,
  };
}

/**
 * What is sent for one reminder, in two forms:
 * - `web_push` + `notification`: a declarative message (Safari, iOS 18.4 and later).
 *   The iPhone shows it and opens `navigate` by itself. It must, because iOS does not
 *   always tell sw.js about a tap (WebKit bugs 268797, 282935): the app then just came
 *   forward on whatever it showed before, usually home. `navigate` has to be a full address.
 * - the rest: what public/sw.js shows and opens in every other browser.
 */
export function pushPayload({ title, body, url, key: tag }: Reminder, lang: 'he' | 'en'): string {
  return JSON.stringify({
    web_push: 8030,
    notification: { title, body, tag, lang, dir: lang === 'he' ? 'rtl' : 'ltr', navigate: new URL(url, SITE_URL).href },
    title, body, url, tag, lang,
  });
}

/**
 * Sends every browser the reminders that came due since the last run. Runs every
 * quarter of an hour and is safe to run again: what was sent is marked, and the
 * notification tag makes a retry replace, not repeat. A browser that failed is
 * retried on the next run.
 */
export async function sendDueReminders(deps: PushDeps, now: Date): Promise<PushResult> {
  const result: PushResult = { sent: 0, skipped: 0, removed: 0, failed: 0 };
  const itemsByUser = new Map<string, Promise<ReminderItems>>();

  for (const sub of await deps.loadSubscriptions()) {
    if (!isDue(sub, now)) {
      result.skipped++;
      continue;
    }
    try {
      if (!itemsByUser.has(sub.userId)) itemsByUser.set(sub.userId, deps.loadItems(sub.userId));
      const { due, nextAt, until } = dueReminders(await itemsByUser.get(sub.userId)!, sub.settings, sentUntilOf(sub, now), {
        now,
        language: sub.language,
        t: deps.translate(sub.language),
        formatAmount: deps.formatAmount,
      });
      for (const r of due) {
        await deps.send(sub, pushPayload(r, sub.language));
        result.sent++;
      }
      await deps.markSent(sub.id, until, nextAt);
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
