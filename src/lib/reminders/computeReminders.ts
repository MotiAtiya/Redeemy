import { CreditStatus, type Credit } from '@/types/creditTypes';
import { WarrantyStatus, type Warranty } from '@/types/warrantyTypes';
import {
  SubscriptionBillingCycle,
  SubscriptionStatus,
  type Subscription,
} from '@/types/subscriptionTypes';
import type { Occasion } from '@/types/occasionTypes';
import type { Document } from '@/types/documentTypes';
import { getWarrantyProductLabel } from '@/data/warrantyProductTypes';
import { normalizeTimestamp } from '@/lib/dateUtils';
import { getNextGregorianOccurrences, getNextHebrewOccurrences } from '@/lib/hebrewDate';

/**
 * Single source of truth for every reminder in the app.
 *
 * Pure: it only answers "which reminders should exist right now". Delivery is a
 * separate concern: phones reconcile their local schedule against this list, and
 * the web push job sends the ones that are due. Nothing about a schedule is
 * stored on the items, because items are shared between devices and people.
 */

export interface ReminderItems {
  credits: Credit[];
  warranties: Warranty[];
  subscriptions: Subscription[];
  occasions: Occasion[];
  documents: Document[];
}

export interface ReminderSettings {
  notificationsEnabled: boolean;
  notificationHour: number;
  notificationMinute: number;
  creditReminderDays: number;
  creditLastDayAlert: boolean;
  warrantyReminderDays: number;
  warrantyLastDayAlert: boolean;
  subscriptionReminderDays: number;
  subscriptionLastDayAlert: boolean;
  occasionEarlyReminderDays: number;
  occasionOnDayAlert: boolean;
  documentReminderDays: number;
  documentExpiryAlert: boolean;
}

export interface ReminderContext {
  /** Reminders go to the person who owns the item. */
  userId: string;
  now: Date;
  language: string;
  t: (key: string, params?: Record<string, unknown>) => string;
  formatAmount: (amount: number, currency: string | undefined) => string;
}

export interface Reminder {
  /** Stable per item and purpose, e.g. "credit:abc:soon". */
  key: string;
  date: Date;
  title: string;
  body: string;
  /** In-app route to open on tap. */
  url: string;
}

const OCCURRENCES_AHEAD = 2;

/** Adds months, clamped to the last day of the target month (31 Jan + 1 = 28/29 Feb). */
function addMonthsClamped(date: Date, months: number): Date {
  const target = new Date(date.getFullYear(), date.getMonth() + months, 1);
  const lastDay = new Date(target.getFullYear(), target.getMonth() + 1, 0).getDate();
  target.setDate(Math.min(date.getDate(), lastDay));
  return target;
}

/** Days before the end of a trial/discount: a week, or less for short day-based periods. */
export function specialPeriodLeadDays(
  sub: Pick<Subscription, 'specialPeriodUnit' | 'specialPeriodDays'>,
): number {
  if (sub.specialPeriodUnit === 'days' && sub.specialPeriodDays) {
    return Math.max(1, Math.min(Math.floor(sub.specialPeriodDays / 2), 3));
  }
  return 7;
}

/**
 * The end of the current paid term: annual term end, or the end of a monthly
 * commitment. Null for open-ended subscriptions. billingDayOfMonth is display
 * only and must never drive a reminder.
 */
function termEnd(sub: Subscription): Date | null {
  if (sub.billingCycle === SubscriptionBillingCycle.ANNUAL) {
    return normalizeTimestamp(sub.nextBillingDate) ?? null;
  }
  if (sub.hasFixedPeriod === false) return null;
  return normalizeTimestamp(sub.commitmentEndDate) ?? null;
}

export function computeReminders(
  items: ReminderItems,
  settings: ReminderSettings,
  ctx: ReminderContext,
): Reminder[] {
  if (!settings.notificationsEnabled) return [];
  const { t, now, userId } = ctx;
  const reminders: Reminder[] = [];

  /** The user's reminder time, `daysBefore` calendar days before `date`. */
  const at = (date: Date, daysBefore = 0) =>
    new Date(
      date.getFullYear(),
      date.getMonth(),
      date.getDate() - daysBefore,
      settings.notificationHour,
      settings.notificationMinute,
    );
  const add = (key: string, date: Date, title: string, body: string, url: string) => {
    if (date > now) reminders.push({ key, date, title, body, url });
  };
  const mine = <T extends { id: string; userId: string }>(list: T[]) =>
    list.filter((item) => item.userId === userId && !item.id.startsWith('temp-'));

  for (const c of mine(items.credits)) {
    const expiry = normalizeTimestamp(c.expirationDate);
    if (c.status !== CreditStatus.ACTIVE || !expiry) continue;
    const params = { storeName: c.storeName, amount: ctx.formatAmount(c.amount, c.currency) };
    const url = `/credit/${c.id}`;
    const days = settings.creditReminderDays;
    if (days > 0) {
      add(`credit:${c.id}:soon`, at(expiry, days), t('reminders.credit.title'), t('reminders.credit.body', { ...params, count: days }), url);
    }
    if (settings.creditLastDayAlert) {
      add(`credit:${c.id}:last`, at(expiry), t('reminders.credit.lastDayTitle'), t('reminders.credit.lastDayBody', params), url);
    }
  }

  for (const w of mine(items.warranties)) {
    const expiry = normalizeTimestamp(w.expirationDate);
    if (w.status !== WarrantyStatus.ACTIVE || w.noExpiry || !expiry) continue;
    const product = w.productType
      ? getWarrantyProductLabel(w.productType, ctx.language) || w.productType
      : w.productName || w.storeName;
    const params = { name: w.brand ? `${product} ${w.brand}` : product };
    const url = `/warranty/${w.id}`;
    const days = settings.warrantyReminderDays;
    if (days > 0) {
      add(`warranty:${w.id}:soon`, at(expiry, days), t('reminders.warranty.title'), t('reminders.warranty.body', { ...params, count: days }), url);
    }
    if (settings.warrantyLastDayAlert) {
      add(`warranty:${w.id}:last`, at(expiry), t('reminders.warranty.lastDayTitle'), t('reminders.warranty.lastDayBody', params), url);
    }
  }

  for (const d of mine(items.documents)) {
    const expiry = normalizeTimestamp(d.expirationDate);
    if (!expiry) continue;
    const type = d.type === 'other' && d.customTypeName ? d.customTypeName : t(`documents.types.${d.type}`);
    const params = { name: `${type} — ${d.ownerName}` };
    const url = `/document/${d.id}`;
    const days = settings.documentReminderDays;
    if (days > 0) {
      add(`document:${d.id}:soon`, at(expiry, days), t('reminders.document.title'), t('reminders.document.body', { ...params, count: days }), url);
    }
    if (settings.documentExpiryAlert) {
      add(`document:${d.id}:last`, at(expiry), t('reminders.document.lastDayTitle'), t('reminders.document.lastDayBody', params), url);
    }
  }

  for (const s of mine(items.subscriptions)) {
    if (s.status !== SubscriptionStatus.ACTIVE) continue;
    const name = s.serviceName;
    const url = `/subscription/${s.id}`;

    const specialEnd = normalizeTimestamp(s.trialEndsDate);
    if (s.reminderSpecialPeriodEnabled && specialEnd) {
      const lead = specialPeriodLeadDays(s);
      const kind = s.specialPeriodType === 'discounted' ? 'discount' : 'trial';
      add(`subscription:${s.id}:special`, at(specialEnd, lead), t(`reminders.subscription.${kind}Title`), t(`reminders.subscription.${kind}Body`, { name, count: lead }), url);
    }

    const end = s.isFree ? null : termEnd(s);
    if (!end) {
      const months = Math.max(1, s.freeReviewReminderMonths ?? 6);
      const anchor = normalizeTimestamp(s.registrationDate) ?? normalizeTimestamp(s.createdAt);
      if (!anchor) continue;
      let n = 1;
      while (at(addMonthsClamped(anchor, n * months)) <= now) n++;
      add(`subscription:${s.id}:review`, at(addMonthsClamped(anchor, n * months)), t('reminders.subscription.reviewTitle'), t('reminders.subscription.reviewBody', { name }), url);
      continue;
    }

    const manual = s.renewalType === 'manual';
    const kind = manual ? 'ends' : 'renews';
    const title = t(`reminders.subscription.${kind}Title`);
    const body = (count: number) => t(`reminders.subscription.${kind}Body`, { name, count });
    const days = settings.subscriptionReminderDays;
    if (days > 1) add(`subscription:${s.id}:soon`, at(end, days), title, body(days), url);
    if (manual || settings.subscriptionLastDayAlert || days === 1) {
      add(`subscription:${s.id}:last`, at(end, 1), title, body(1), url);
    }
  }

  for (const o of mine(items.occasions)) {
    const eventDate = normalizeTimestamp(o.eventDate);
    if (!eventDate) continue;
    const dates =
      o.useHebrewDate && o.hebrewDay != null && o.hebrewMonth != null
        ? getNextHebrewOccurrences(o.hebrewDay, o.hebrewMonth, OCCURRENCES_AHEAD)
        : getNextGregorianOccurrences(eventDate.getMonth(), eventDate.getDate(), OCCURRENCES_AHEAD);
    const name = o.nameNote ? `${o.name} (${o.nameNote})` : o.name;
    const title = t(`occasions.notification.${o.type}`, { name, label: o.customLabel ?? '' });
    const url = `/occasion/${o.id}`;
    const early = settings.occasionEarlyReminderDays;
    for (const date of dates) {
      const year = date.getFullYear();
      if (early > 0) {
        add(`occasion:${o.id}:soon:${year}`, at(date, early), title, t('reminders.occasion.soonBody', { count: early }), url);
      }
      if (settings.occasionOnDayAlert) {
        add(`occasion:${o.id}:today:${year}`, at(date), title, t('reminders.occasion.todayBody'), url);
      }
    }
  }

  return reminders.sort((a, b) => a.date.getTime() - b.date.getTime());
}
