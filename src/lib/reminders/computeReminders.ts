import type { TFunction } from 'i18next';
import { CreditStatus, type Credit } from '@/types/creditTypes';
import { WarrantyStatus, type Warranty } from '@/types/warrantyTypes';
import {
  SubscriptionBillingCycle,
  SubscriptionStatus,
  type Subscription,
} from '@/types/subscriptionTypes';
import type { Occasion } from '@/types/occasionTypes';
import type { ListReminderLevel } from '@/types/occasionListTypes';
import type { Document } from '@/types/documentTypes';
import { documentTypeInfo } from '@/constants/documentTypes';
import { getWarrantyProductLabel } from '@/data/warrantyProductTypes';
import { clubsByPerkMonth, isClub } from '@/lib/clubs';
import { addMonths, calendarDaysUntil, normalizeTimestamp } from '@/lib/dateUtils';
import { getDocumentTypeLabel } from '@/lib/documentUtils';
import { getNextOccasionDates } from '@/lib/hebrewDate';
import { formatTimeUntil } from '@/lib/timeLeft';
import { occasionReminderTimes } from './occasionReminderTimes';

/**
 * Single source of truth for every reminder in the app.
 *
 * Pure: it only answers "which reminders should exist right now". Delivery is a
 * separate concern: phones reconcile their local schedule against this list, and
 * the web push job sends the ones that are due. Nothing about a schedule is
 * stored on the items, because items are shared between devices and people.
 *
 * `items` is everything the user sees, so family members get reminders for each
 * other's items too, each by their own settings.
 */

export interface ReminderItems {
  credits: Credit[];
  warranties: Warranty[];
  subscriptions: Subscription[];
  occasions: Occasion[];
  documents: Document[];
  /**
   * For occasions in shared lists, by list id: which reminders this user chose
   * there. 'day' = only on the day itself, 'none' = none. Missing = all.
   */
  occasionListLevels?: Record<string, ListReminderLevel>;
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

/** Days before the end of a trial/discount: a week, or less when the whole period is short. */
export function specialPeriodLeadDays(
  sub: Pick<Subscription, 'trialEndsDate' | 'registrationDate' | 'createdAt'>,
): number {
  const end = normalizeTimestamp(sub.trialEndsDate);
  const start = normalizeTimestamp(sub.registrationDate) ?? normalizeTimestamp(sub.createdAt);
  const length = start && end ? calendarDaysUntil(end, start) : Infinity;
  return length >= 28 ? 7 : Math.max(1, Math.min(Math.floor(length / 2), 3));
}

/**
 * The end of the current paid term: annual term end, or the end of a monthly
 * commitment. Null for open-ended subscriptions. billingDayOfMonth is display
 * only and must never drive a reminder.
 *
 * The app moves these dates on when it is opened. The server may run long before
 * that, so a term that renews by itself is moved on here as well.
 */
function termEnd(sub: Subscription, now: Date): Date | null {
  const isAnnual = sub.billingCycle === SubscriptionBillingCycle.ANNUAL;
  if (!isAnnual && sub.hasFixedPeriod === false) return null;
  const end = normalizeTimestamp(isAnnual ? sub.nextBillingDate : sub.commitmentEndDate);
  if (!end) return null;
  if (sub.renewalType === 'manual' || calendarDaysUntil(end, now) >= 0) return end;
  if (!isAnnual) return null;
  let months = 12;
  while (calendarDaysUntil(addMonths(end, months), now) < 0) months += 12;
  return addMonths(end, months);
}

export function computeReminders(
  items: ReminderItems,
  settings: ReminderSettings,
  ctx: ReminderContext,
): Reminder[] {
  if (!settings.notificationsEnabled) return [];
  const { t, now } = ctx;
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
  /** "מחר", "בעוד שבועיים": as said by a reminder sent `daysBefore` days before `date`. */
  const until = (date: Date, daysBefore: number, capitalize = false) =>
    formatTimeUntil(daysBefore, t, { from: at(date, daysBefore), capitalize });
  const add = (key: string, date: Date, title: string, body: string, url: string) => {
    if (date > now) reminders.push({ key, date, title, body, url });
  };
  /**
   * How many days ahead to remind: as in the settings, or a day before for an item
   * that was added (or given its date) when that day had already passed.
   */
  const leadDays = (date: Date, days: number, item: { createdAt: unknown; updatedAt?: unknown }) => {
    const savedAt = normalizeTimestamp(item.updatedAt ?? item.createdAt);
    return days > 1 && savedAt && at(date, days) <= savedAt ? 1 : days;
  };
  const saved = <T extends { id: string }>(list: T[]) => list.filter((item) => !item.id.startsWith('temp-'));

  for (const c of saved(items.credits)) {
    const expiry = normalizeTimestamp(c.expirationDate);
    if (c.status !== CreditStatus.ACTIVE || !expiry) continue;
    const params = { storeName: c.storeName, amount: ctx.formatAmount(c.amount, c.currency) };
    const url = `/credit/${c.id}`;
    const days = leadDays(expiry, settings.creditReminderDays, c);
    if (days > 0) {
      add(`credit:${c.id}:soon`, at(expiry, days), t('reminders.credit.title'), t('reminders.credit.body', { ...params, time: until(expiry, days) }), url);
    }
    if (settings.creditLastDayAlert) {
      add(`credit:${c.id}:last`, at(expiry), t('reminders.credit.lastDayTitle'), t('reminders.credit.lastDayBody', params), url);
    }
  }

  for (const w of saved(items.warranties)) {
    const expiry = normalizeTimestamp(w.expirationDate);
    if (w.status !== WarrantyStatus.ACTIVE || w.noExpiry || !expiry) continue;
    const product = w.productType
      ? getWarrantyProductLabel(w.productType, ctx.language) || w.productType
      : w.productName || w.storeName;
    const params = { name: w.brand ? `${product} ${w.brand}` : product };
    const url = `/warranty/${w.id}`;
    const days = leadDays(expiry, settings.warrantyReminderDays, w);
    if (days > 0) {
      add(`warranty:${w.id}:soon`, at(expiry, days), t('reminders.warranty.title'), t('reminders.warranty.body', { ...params, time: until(expiry, days) }), url);
    }
    if (settings.warrantyLastDayAlert) {
      add(`warranty:${w.id}:last`, at(expiry), t('reminders.warranty.lastDayTitle'), t('reminders.warranty.lastDayBody', params), url);
    }
  }

  for (const d of saved(items.documents)) {
    const expiry = normalizeTimestamp(d.expirationDate);
    if (!expiry || d.noExpiry) continue;
    const params = { name: `${getDocumentTypeLabel(d, t as TFunction)} — ${d.ownerName}` };
    const url = `/document/${d.id}`;
    const days = leadDays(expiry, settings.documentReminderDays, d);
    // Some documents need acting on long before they end (a passport for travel, a lease)
    const early = documentTypeInfo(d.type).earlyReminderDays;
    if (early && settings.documentReminderDays > 0 && early > settings.documentReminderDays) {
      add(`document:${d.id}:early`, at(expiry, early), t('reminders.document.title'), t(`reminders.document.early.${d.type}`, params), url);
    }
    if (days > 0) {
      add(`document:${d.id}:soon`, at(expiry, days), t('reminders.document.title'), t('reminders.document.body', { ...params, time: until(expiry, days) }), url);
    }
    if (settings.documentExpiryAlert) {
      add(`document:${d.id}:last`, at(expiry), t('reminders.document.lastDayTitle'), t('reminders.document.lastDayBody', params), url);
    }
  }

  for (const s of saved(items.subscriptions)) {
    if (s.status !== SubscriptionStatus.ACTIVE) continue;
    const name = s.serviceName;
    const url = `/subscription/${s.id}`;
    // A club's membership is not a subscription to anything: its own words
    const section = isClub(s) ? 'club' : 'subscription';

    const specialEnd = normalizeTimestamp(s.trialEndsDate);
    if (s.reminderSpecialPeriodEnabled && specialEnd) {
      const kind = s.specialPeriodType === 'discounted' ? 'discount' : 'trial';
      const addSpecial = (key: string, days: number) =>
        add(`subscription:${s.id}:${key}`, at(specialEnd, days), t(`reminders.subscription.${kind}Title`), t(`reminders.subscription.${kind}Body`, { name, time: until(specialEnd, days) }), url);
      const lead = specialPeriodLeadDays(s);
      addSpecial('special', lead);
      // The last chance to leave a trial before paying
      if (kind === 'trial' && lead > 1) addSpecial('special-last', 1);
    }

    const end = s.isFree ? null : termEnd(s, now);
    if (!end) {
      if (s.noReviewReminder) continue;
      const months = Math.max(1, s.freeReviewReminderMonths ?? 6);
      const anchor = normalizeTimestamp(s.registrationDate) ?? normalizeTimestamp(s.createdAt);
      if (!anchor) continue;
      let n = 1;
      while (at(addMonths(anchor, n * months)) <= now) n++;
      add(`subscription:${s.id}:review`, at(addMonths(anchor, n * months)), t(`reminders.${section}.reviewTitle`), t(`reminders.${section}.reviewBody`, { name }), url);
      continue;
    }

    const manual = s.renewalType === 'manual';
    const kind = manual ? 'ends' : s.billingCycle === SubscriptionBillingCycle.ANNUAL ? 'renews' : 'commitment';
    const title = t(`reminders.${section}.${kind}Title`);
    const body = (daysBefore: number) => t(`reminders.${section}.${kind}Body`, { name, time: until(end, daysBefore) });
    const days = leadDays(end, settings.subscriptionReminderDays, s);
    if (days > 1) add(`subscription:${s.id}:soon`, at(end, days), title, body(days), url);
    if (manual || settings.subscriptionLastDayAlert || days === 1) {
      add(`subscription:${s.id}:last`, at(end, 1), title, body(1), url);
    }
  }

  // One reminder on the 1st of each month with club benefits, for all of them
  for (const [month, clubs] of clubsByPerkMonth(saved(items.subscriptions))) {
    let first = new Date(now.getFullYear(), month - 1, 1);
    if (at(first) <= now) first = new Date(now.getFullYear() + 1, month - 1, 1);
    const [only] = clubs;
    const body = clubs.length === 1
      ? t(`reminders.clubPerk.body_${only.perkType}`, { name: only.serviceName })
      : t('reminders.clubPerk.bodyMany', { names: clubs.map((c) => c.serviceName).join(', ') });
    add(`club-perks:${month}`, at(first), t('reminders.clubPerk.title'), body, clubs.length === 1 ? `/subscription/${only.id}` : '/subscriptions');
  }

  for (const o of saved(items.occasions)) {
    if (!normalizeTimestamp(o.eventDate)) continue;
    const level = o.listId ? items.occasionListLevels?.[o.listId] ?? 'all' : 'all';
    const name = o.nameNote ? `${o.name} (${o.nameNote})` : o.name;
    const title = t(`occasions.notification.${o.type}`, { name, label: o.customLabel ?? '' });
    const url = `/occasion/${o.id}`;
    for (const date of getNextOccasionDates(o, OCCURRENCES_AHEAD)) {
      // The full date: a Hebrew date can fall twice in one Gregorian year
      const when = `${date.getFullYear()}-${date.getMonth() + 1}-${date.getDate()}`;
      const early = leadDays(date, settings.occasionEarlyReminderDays, o);
      // The same rules the occasion's screen describes
      const times = occasionReminderTimes(o, { occasionEarlyReminderDays: early, occasionOnDayAlert: settings.occasionOnDayAlert }, level);
      for (const time of times) {
        if (time.kind === 'before') {
          add(`occasion:${o.id}:soon:${when}`, at(date, time.days), title, t('reminders.occasion.soonBody', { time: until(date, time.days, true) }), url);
        } else if (time.kind === 'eve') {
          add(`occasion:${o.id}:eve:${when}`, at(date, 1), title, t('reminders.occasion.eveBody'), url);
        } else {
          add(`occasion:${o.id}:today:${when}`, at(date), title, t('reminders.occasion.todayBody'), url);
        }
      }
    }
  }

  return reminders.sort((a, b) => a.date.getTime() - b.date.getTime());
}
