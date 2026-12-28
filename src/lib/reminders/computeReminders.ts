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
import { clubsByPerkMonth, isClub } from '@/lib/clubs';
import { addMonths, calendarDaysUntil, normalizeTimestamp } from '@/lib/dateUtils';
import { getDocumentTypeLabel } from '@/lib/documentUtils';
import { getNextOccasionDates } from '@/lib/hebrewDate';
import { getOccasionTitle } from '@/lib/occasionTitle';
import { formatTimeUntil } from '@/lib/timeLeft';
import { getWarrantyDisplayName } from '@/lib/warrantyUtils';
import { occasionReminderTimes } from './occasionReminderTimes';
import { restDayOf, restWindowAt, sunsetOn, type RestWindow } from './restDays';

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
  /**
   * No reminders on Shabbat and festivals: one that would come then comes before
   * candle lighting, or after Havdalah when it can wait. Optional: older browsers'
   * saved settings don't have it.
   */
  shabbatMode?: boolean;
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
  /**
   * Must not come between candle lighting and Havdalah: everything with
   * `shabbatMode`, and a yahrzeit's (it says to light a candle). The server job
   * leaves such a reminder out if it is late into Shabbat.
   */
  notOnShabbat?: boolean;
}

const OCCURRENCES_AHEAD = 2;
const HOUR = 60 * 60_000;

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

/**
 * Where a reminder goes when it would come on Shabbat or a festival (with
 * `shabbatMode`):
 * - before: earlier is safe, later may be too late. Almost everything: a review
 *   falls on the day a subscription renews, and an occasion is better known in
 *   time to prepare for it
 * - after: nothing is lost by waiting, and earlier would be wrong (the month's
 *   club benefits, on its 1st: the day before is another month)
 * - fixed: placed by its own rules (the start of a Hebrew day)
 */
type RestTiming = 'before' | 'after' | 'fixed';

interface Draft {
  key: string;
  /** Reminders about the same thing: one moved onto the day of another is left out. */
  group: string;
  /** The day it is about. */
  day: Date;
  time: Date;
  timing: RestTiming;
  /** Its words, by when it is really sent: `days` calendar days before `day`. */
  text: (days: number, sentAt: Date) => { title: string; body: string };
  url: string;
  /** When its item was saved: a reminder moved to before then could not have come. */
  savedAt: Date | null;
  notOnShabbat: boolean;
}

const sameDay = (a: Date, b: Date) => calendarDaysUntil(a, b) === 0;
const addDays = (day: Date, days: number) => new Date(day.getFullYear(), day.getMonth(), day.getDate() + days);
const dayKey = (d: Date) => `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;

export function computeReminders(
  items: ReminderItems,
  settings: ReminderSettings,
  ctx: ReminderContext,
): Reminder[] {
  if (!settings.notificationsEnabled) return [];
  const { t, now } = ctx;
  const drafts: Draft[] = [];

  /** The user's reminder time, `daysBefore` calendar days before `date`. */
  const at = (date: Date, daysBefore = 0) =>
    new Date(
      date.getFullYear(),
      date.getMonth(),
      date.getDate() - daysBefore,
      settings.notificationHour,
      settings.notificationMinute,
    );
  /** "מחר", "בעוד שבועיים": `days` after the day the reminder is sent. */
  const until = (days: number, sentAt: Date, capitalize = false) => formatTimeUntil(days, t, { from: sentAt, capitalize });
  /** The item whose reminders are being drafted: when it was saved. Set at the top of each loop. */
  let savedAt: Date | null = null;
  const savedOf = (item: { createdAt?: unknown; updatedAt?: unknown }) => normalizeTimestamp(item.updatedAt ?? item.createdAt) ?? null;
  const draft = (
    key: string, group: string, day: Date, time: Date, timing: RestTiming, text: Draft['text'], url: string, notOnShabbat = false,
  ) => drafts.push({ key, group, day, time, timing, text, url, savedAt, notOnShabbat });
  const fixed = (title: string, body: string) => () => ({ title, body });
  /**
   * How many days ahead to remind: as in the settings, or a day before for an item
   * that was added (or given its date) when that day had already passed.
   */
  const leadDays = (date: Date, days: number, item: { createdAt: unknown; updatedAt?: unknown }) => {
    const saved = savedOf(item);
    return days > 1 && saved && at(date, days) <= saved ? 1 : days;
  };
  const saved = <T extends { id: string }>(list: T[]) => list.filter((item) => !item.id.startsWith('temp-'));

  /** Before Shabbat or a festival: the user's hour on its eve, or an hour before candle lighting if that is later. */
  const beforeRest = (rest: RestWindow) => {
    const usual = at(rest.eve);
    const latest = new Date(rest.start.getTime() - HOUR);
    return usual < latest ? usual : latest;
  };
  const place = (d: Draft): Date | null => {
    if (!settings.shabbatMode || d.timing === 'fixed') return d.time;
    const rest = restWindowAt(d.time);
    if (!rest) return d.time;
    if (d.timing === 'after') return rest.end;
    const before = beforeRest(rest);
    if (before > now) return before;
    // Too late for before Shabbat, because the item was saved after that moment
    // (otherwise the reminder came already): after Havdalah, if its day is not over
    return d.savedAt && d.savedAt > before && calendarDaysUntil(d.day, rest.end) >= 0 ? rest.end : null;
  };

  for (const c of saved(items.credits)) {
    savedAt = savedOf(c);
    const expiry = normalizeTimestamp(c.expirationDate);
    if (c.status !== CreditStatus.ACTIVE || !expiry) continue;
    const params = { storeName: c.storeName, amount: ctx.formatAmount(c.amount, c.currency) };
    const url = `/credit/${c.id}`;
    const text = (days: number, sentAt: Date) => days <= 0
      ? { title: t('reminders.credit.lastDayTitle'), body: t('reminders.credit.lastDayBody', params) }
      : { title: t('reminders.credit.title'), body: t('reminders.credit.body', { ...params, time: until(days, sentAt) }) };
    const days = leadDays(expiry, settings.creditReminderDays, c);
    if (days > 0) draft(`credit:${c.id}:soon`, `credit:${c.id}`, expiry, at(expiry, days), 'before', text, url);
    if (settings.creditLastDayAlert) draft(`credit:${c.id}:last`, `credit:${c.id}`, expiry, at(expiry), 'before', text, url);
  }

  for (const w of saved(items.warranties)) {
    savedAt = savedOf(w);
    const expiry = normalizeTimestamp(w.expirationDate);
    if (w.status !== WarrantyStatus.ACTIVE || w.noExpiry || !expiry) continue;
    const product = getWarrantyDisplayName(w, ctx.language) || w.storeName;
    const params = { name: w.brand ? t('reminders.warranty.productWithBrand', { product, brand: w.brand }) : product };
    const url = `/warranty/${w.id}`;
    const text = (days: number, sentAt: Date) => days <= 0
      ? { title: t('reminders.warranty.lastDayTitle'), body: t('reminders.warranty.lastDayBody', params) }
      : { title: t('reminders.warranty.title'), body: t('reminders.warranty.body', { ...params, time: until(days, sentAt) }) };
    const days = leadDays(expiry, settings.warrantyReminderDays, w);
    if (days > 0) draft(`warranty:${w.id}:soon`, `warranty:${w.id}`, expiry, at(expiry, days), 'before', text, url);
    if (settings.warrantyLastDayAlert) draft(`warranty:${w.id}:last`, `warranty:${w.id}`, expiry, at(expiry), 'before', text, url);
  }

  for (const d of saved(items.documents)) {
    savedAt = savedOf(d);
    const expiry = normalizeTimestamp(d.expirationDate);
    if (!expiry || d.noExpiry) continue;
    const params = { name: `${getDocumentTypeLabel(d, t as TFunction)} — ${d.ownerName}` };
    const url = `/document/${d.id}`;
    const group = `document:${d.id}`;
    const text = (days: number, sentAt: Date) => days <= 0
      ? { title: t('reminders.document.lastDayTitle'), body: t('reminders.document.lastDayBody', params) }
      : { title: t('reminders.document.title'), body: t('reminders.document.body', { ...params, time: until(days, sentAt) }) };
    const days = leadDays(expiry, settings.documentReminderDays, d);
    // Some documents need acting on long before they end (a passport for travel, a lease)
    const early = documentTypeInfo(d.type).earlyReminderDays;
    if (early && settings.documentReminderDays > 0 && early > settings.documentReminderDays) {
      draft(`document:${d.id}:early`, `${group}:early`, expiry, at(expiry, early), 'before', fixed(t('reminders.document.title'), t(`reminders.document.early.${d.type}`, params)), url);
    }
    if (days > 0) draft(`document:${d.id}:soon`, group, expiry, at(expiry, days), 'before', text, url);
    if (settings.documentExpiryAlert) draft(`document:${d.id}:last`, group, expiry, at(expiry), 'before', text, url);
  }

  for (const s of saved(items.subscriptions)) {
    savedAt = savedOf(s);
    if (s.status !== SubscriptionStatus.ACTIVE) continue;
    const name = s.serviceName;
    const url = `/subscription/${s.id}`;
    // A club's membership is not a subscription to anything: its own words
    const section = isClub(s) ? 'club' : 'subscription';

    const specialEnd = normalizeTimestamp(s.trialEndsDate);
    if (s.reminderSpecialPeriodEnabled && specialEnd) {
      const kind = s.specialPeriodType === 'discounted' ? 'discount' : 'trial';
      const text = (days: number, sentAt: Date) => ({
        title: t(`reminders.subscription.${kind}Title`),
        body: t(`reminders.subscription.${kind}Body`, { name, time: until(days, sentAt) }),
      });
      const addSpecial = (key: string, days: number) =>
        draft(`subscription:${s.id}:${key}`, `subscription:${s.id}:special`, specialEnd, at(specialEnd, days), 'before', text, url);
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
      const due = addMonths(anchor, n * months);
      draft(`subscription:${s.id}:review`, `subscription:${s.id}:review`, due, at(due), 'before', fixed(t(`reminders.${section}.reviewTitle`), t(`reminders.${section}.reviewBody`, { name })), url);
      continue;
    }

    const manual = s.renewalType === 'manual';
    const kind = manual ? 'ends' : s.billingCycle === SubscriptionBillingCycle.ANNUAL ? 'renews' : 'commitment';
    const text = (days: number, sentAt: Date) => ({
      title: t(`reminders.${section}.${kind}Title`),
      body: t(`reminders.${section}.${kind}Body`, { name, time: until(days, sentAt) }),
    });
    const group = `subscription:${s.id}:term`;
    const days = leadDays(end, settings.subscriptionReminderDays, s);
    if (days > 1) draft(`subscription:${s.id}:soon`, group, end, at(end, days), 'before', text, url);
    if (manual || settings.subscriptionLastDayAlert || days === 1) {
      draft(`subscription:${s.id}:last`, group, end, at(end, 1), 'before', text, url);
    }
  }

  // One reminder on the 1st of each month with club benefits, for all of them
  for (const [month, clubs] of clubsByPerkMonth(saved(items.subscriptions))) {
    savedAt = null;
    let first = new Date(now.getFullYear(), month - 1, 1);
    if (at(first) <= now) first = new Date(now.getFullYear() + 1, month - 1, 1);
    const [only] = clubs;
    const body = clubs.length === 1
      ? t(`reminders.clubPerk.body_${only.perkType}`, { name: only.serviceName })
      : t('reminders.clubPerk.bodyMany', { names: clubs.map((c) => c.serviceName).join(', ') });
    draft(`club-perks:${month}`, `club-perks:${month}`, first, at(first), 'after', fixed(t('reminders.clubPerk.title'), body), clubs.length === 1 ? `/subscription/${only.id}` : '/subscriptions');
  }

  /**
   * When the Hebrew day of `date` begins: at sunset the evening before, for every
   * kind of occasion. With `shabbatMode`, a day that begins as Shabbat goes out is
   * reminded of after Havdalah, and one that begins as it comes in (or during it)
   * an hour before candle lighting.
   *
   * A yahrzeit does so whatever the setting: its reminder says to light a memorial
   * candle, and lighting one on Shabbat or a festival desecrates it. So it never
   * comes between candle lighting and Havdalah, for anyone.
   */
  const hebrewDayStart = (date: Date, yahrzeit: boolean, greeting: string | null, title: string) => {
    const eve = addDays(date, -1);
    const entering = restDayOf(date);
    let time = sunsetOn(eve);
    let situation = 'now';
    const rest = settings.shabbatMode || yahrzeit ? restWindowAt(time) : null;
    if (rest && sameDay(rest.end, eve)) {
      time = rest.end;
      situation = `out_${restDayOf(rest.days[rest.days.length - 1])}`;
    } else if (rest) {
      time = new Date(rest.start.getTime() - HOUR);
      situation = entering ? `in_${entering}` : 'now';
    }
    // The same moment for all; a yahrzeit has its own words (a memorial candle)
    const section = yahrzeit ? 'yahrzeit' : 'start';
    const text = (_days: number, sentAt: Date) => {
      const body = sameDay(sentAt, eve)
        ? t(`reminders.occasion.${section}.${situation}`)
        : t(`reminders.occasion.${section}.soon`, { time: until(calendarDaysUntil(eve, sentAt), sentAt) });
      return { title, body: greeting ? `${body}. ${greeting}` : body };
    };
    return { time, text };
  };

  for (const o of saved(items.occasions)) {
    savedAt = savedOf(o);
    if (!normalizeTimestamp(o.eventDate)) continue;
    const level = o.listId ? items.occasionListLevels?.[o.listId] ?? 'all' : 'all';
    const title = getOccasionTitle(o, t as TFunction);
    const greeting = o.type === 'birthday' || o.type === 'anniversary' ? t(`reminders.occasion.greeting_${o.type}`) : null;
    const url = `/occasion/${o.id}`;
    const text = (days: number, sentAt: Date) => ({
      title,
      body: days <= 0 ? t('reminders.occasion.todayBody') : t('reminders.occasion.soonBody', { time: until(days, sentAt, true) }),
    });
    for (const date of getNextOccasionDates(o, OCCURRENCES_AHEAD)) {
      // The full date: a Hebrew date can fall twice in one Gregorian year
      const when = dayKey(date);
      const group = `occasion:${o.id}:${when}`;
      const early = leadDays(date, settings.occasionEarlyReminderDays, o);
      // The same rules the occasion's screen describes
      const times = occasionReminderTimes(o, { occasionEarlyReminderDays: early, occasionOnDayAlert: settings.occasionOnDayAlert }, level);
      for (const time of times) {
        if (time.kind === 'before') {
          draft(`occasion:${o.id}:soon:${when}`, group, date, at(date, time.days), 'before', text, url);
        } else if (time.kind === 'day') {
          draft(`occasion:${o.id}:today:${when}`, group, date, at(date), 'before', text, url);
        } else {
          const start = hebrewDayStart(date, o.type === 'yahrzeit', greeting, title);
          draft(`occasion:${o.id}:${time.kind}:${when}`, group, date, start.time, 'fixed', start.text, url, o.type === 'yahrzeit');
        }
      }
    }
  }

  const placed = drafts.flatMap((d) => {
    const time = place(d);
    return time && time > now ? [{ d, time, moved: time !== d.time }] : [];
  });
  // Moved off Shabbat onto the day of another reminder about the same thing, it would only repeat it
  const taken = new Set(placed.filter((p) => !p.moved).map((p) => `${p.d.group}|${dayKey(p.time)}`));
  const reminders: Reminder[] = [];
  for (const { d, time, moved } of placed) {
    const slot = `${d.group}|${dayKey(time)}`;
    if (moved) {
      if (taken.has(slot)) continue;
      taken.add(slot);
    }
    const { title, body } = d.text(calendarDaysUntil(d.day, time), time);
    const notOnShabbat = settings.shabbatMode || d.notOnShabbat;
    reminders.push({ key: d.key, date: time, title, body, url: d.url, ...(notOnShabbat && { notOnShabbat }) });
  }
  return reminders.sort((a, b) => a.date.getTime() - b.date.getTime());
}
