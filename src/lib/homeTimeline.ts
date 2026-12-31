import { CreditStatus, type Credit } from '@/types/creditTypes';
import { documentTypeInfo } from '@/constants/documentTypes';
import type { Document } from '@/types/documentTypes';
import type { Occasion } from '@/types/occasionTypes';
import { SubscriptionStatus, type Subscription } from '@/types/subscriptionTypes';
import { WarrantyStatus, type Warranty } from '@/types/warrantyTypes';
import { endOfThisMonth, isPerkMonth } from './clubs';
import { calendarDaysUntil, normalizeTimestamp, startOfDay } from './dateUtils';
import { getDocumentExpirationDate } from './documentUtils';
import { daysUntilOccasion, getNextOccasionDate } from './hebrewDate';
import { getNextReminderInfo, type ReminderType } from './subscriptionUtils';
import { expiryTone, occasionTone, subscriptionTone, type Tone } from './urgency';

/**
 * What the home screen shows: every date in the next months that the user may
 * want to act on, from all five lists, nearest first.
 */

export type HomeEntry =
  | (Base & { kind: 'credit'; item: Credit })
  /** 'perk': a club's benefit month is on, until its last day. */
  | (Base & { kind: 'subscription'; item: Subscription; reason: ReminderType | 'perk' })
  | (Base & { kind: 'warranty'; item: Warranty })
  /**
   * Ends further away than home looks, but matters sooner (a passport, half a year ahead):
   * `remindOn`, its reminder is near; `isDue`, that reminder has come.
   */
  | (Base & { kind: 'document'; item: Document; remindOn?: Date; isDue?: boolean })
  | (Base & { kind: 'occasion'; item: Occasion });

export type HomeKind = HomeEntry['kind'];

interface Base {
  /** Unique across kinds. */
  key: string;
  /** The day itself, at midnight. */
  date: Date;
  /** Calendar days from today: 0 = today, negative = already passed (a document to renew). */
  days: number;
  tone: Tone;
}

export type HomeSectionKey = 'week' | 'month' | 'later';

export interface HomeSection {
  key: HomeSectionKey;
  entries: HomeEntry[];
}

export interface HomeLists {
  credits: Credit[];
  subscriptions: Subscription[];
  warranties: Warranty[];
  documents: Document[];
  occasions: Occasion[];
}

/** Days in each section. Anything further away is left to the tabs. */
export const WEEK_DAYS = 7;
export const MONTH_DAYS = 31;
export const LATER_DAYS = 120;
/** "Later" is a glimpse, not a second list. */
export const LATER_LIMIT = 6;
/** An expired document still asks to be renewed for this long, then the vault keeps it. */
export const OVERDUE_DAYS = 30;

const NO_REMINDERS: ReadonlyMap<string, Date> = new Map();

function day(date: Date, now: Date): Pick<Base, 'date' | 'days'> {
  return { date: startOfDay(date), days: calendarDaysUntil(date, now) };
}

function addDays(now: Date, days: number): Date {
  const date = startOfDay(now);
  date.setDate(date.getDate() + days);
  return date;
}

/**
 * The subscription date that matters: a trial or discount ending, an annual
 * renewal, a commitment ending. Never a monthly billing day, and nothing for a
 * free or month-to-month one: those have no date to act on.
 */
function subscriptionEntry(sub: Subscription, now: Date): HomeEntry | null {
  if (sub.status !== SubscriptionStatus.ACTIVE || sub.isFree) return null;
  const info = getNextReminderInfo(sub);
  if (!info || info.type === 'review') return null;
  return {
    kind: 'subscription',
    key: `subscription:${sub.id}`,
    item: sub,
    reason: info.type,
    date: addDays(now, info.days),
    days: info.days,
    tone: subscriptionTone(info.days),
  };
}

/**
 * Every dated entry up to LATER_DAYS away, nearest first. `documentReminders`:
 * the next reminder of each document by its id, so that one whose reminder is
 * near shows even when its expiry is not.
 */
export function buildHomeEntries(
  lists: HomeLists,
  now: Date = new Date(),
  documentReminders: ReadonlyMap<string, Date> = NO_REMINDERS,
): HomeEntry[] {
  const entries: HomeEntry[] = [];

  for (const credit of lists.credits) {
    if (credit.status !== CreditStatus.ACTIVE) continue;
    const expiry = normalizeTimestamp(credit.expirationDate);
    if (!expiry) continue;
    const d = day(expiry, now);
    if (d.days < 0) continue; // the listener is about to mark it expired
    entries.push({ kind: 'credit', key: `credit:${credit.id}`, item: credit, ...d, tone: expiryTone(d.days) });
  }

  for (const sub of lists.subscriptions) {
    const entry = subscriptionEntry(sub, now);
    if (entry) entries.push(entry);
    if (sub.status === SubscriptionStatus.ACTIVE && isPerkMonth(sub, now)) {
      const d = day(endOfThisMonth(now), now);
      entries.push({ kind: 'subscription', key: `subscription:${sub.id}:perk`, item: sub, reason: 'perk', ...d, tone: 'accent' });
    }
  }

  for (const warranty of lists.warranties) {
    if (warranty.status !== WarrantyStatus.ACTIVE || warranty.noExpiry) continue;
    const expiry = normalizeTimestamp(warranty.expirationDate);
    if (!expiry) continue;
    const d = day(expiry, now);
    if (d.days < 0) continue;
    entries.push({ kind: 'warranty', key: `warranty:${warranty.id}`, item: warranty, ...d, tone: expiryTone(d.days) });
  }

  for (const doc of lists.documents) {
    const expiry = getDocumentExpirationDate(doc);
    if (!expiry) continue;
    const d = day(expiry, now);
    if (d.days < -OVERDUE_DAYS) continue;
    // Some are to be renewed long before they end (a passport): from their first reminder on they stay here
    const isDue = d.days > LATER_DAYS && d.days <= (documentTypeInfo(doc.type).earlyReminderDays ?? 0);
    const reminder = d.days > LATER_DAYS && !isDue ? documentReminders.get(doc.id) : undefined;
    const remindOn = reminder && calendarDaysUntil(reminder, now) <= LATER_DAYS ? reminder : undefined;
    entries.push({ kind: 'document', key: `document:${doc.id}`, item: doc, ...d, tone: expiryTone(Math.max(d.days, 0)), ...(remindOn && { remindOn }), ...(isDue && { isDue }) });
  }

  for (const occasion of lists.occasions) {
    const days = daysUntilOccasion(occasion);
    entries.push({
      kind: 'occasion',
      key: `occasion:${occasion.id}`,
      item: occasion,
      date: startOfDay(getNextOccasionDate(occasion)),
      days,
      tone: occasionTone(days),
    });
  }

  return entries
    .filter((e) => e.days <= LATER_DAYS || (e.kind === 'document' && (!!e.remindOn || !!e.isDue)))
    .sort((a, b) => a.days - b.days || KIND_ORDER[a.kind] - KIND_ORDER[b.kind]);
}

/** On the same day, money first. */
const KIND_ORDER: Record<HomeKind, number> = { credit: 0, subscription: 1, document: 2, warranty: 3, occasion: 4 };

function comesUp(e: HomeEntry): number {
  if (e.kind !== 'document') return e.date.getTime();
  return e.isDue ? 0 : startOfDay(e.remindOn ?? e.date).getTime();
}

/** This week (and anything overdue), the coming month, and a few beyond. Empty sections are left out. */
export function groupHomeEntries(entries: HomeEntry[]): HomeSection[] {
  const week = entries.filter((e) => e.days < WEEK_DAYS);
  const month = entries.filter((e) => e.days >= WEEK_DAYS && e.days <= MONTH_DAYS);
  // The nearest by when they come up (a passport by its reminder), shown by their dates
  const later = entries.filter((e) => e.days > MONTH_DAYS)
    .sort((a, b) => comesUp(a) - comesUp(b))
    .slice(0, LATER_LIMIT)
    .sort((a, b) => a.days - b.days);
  return ([
    { key: 'week', entries: week },
    { key: 'month', entries: month },
    { key: 'later', entries: later },
  ] as HomeSection[]).filter((s) => s.entries.length > 0);
}

export interface StripDay {
  date: Date;
  /** 0 = today. */
  offset: number;
  /** The loudest tone among the day's entries, or null for a free day. */
  tone: Tone | null;
  count: number;
}

const TONE_WEIGHT: Record<Tone, number> = { danger: 4, warning: 3, accent: 2, neutral: 1, success: 0 };

/** What falls on the day `offset` days from today: overdue entries count as today, past days have none. */
function markDay(entries: HomeEntry[], now: Date, offset: number): StripDay {
  const onDay = offset < 0 ? [] : entries.filter((e) => Math.max(e.days, 0) === offset);
  const tone = onDay.reduce<Tone | null>(
    (loudest, e) => (!loudest || TONE_WEIGHT[e.tone] > TONE_WEIGHT[loudest] ? e.tone : loudest),
    null,
  );
  return { date: addDays(now, offset), offset, tone, count: onDay.length };
}

/** The seven days from today, each with a dot for what falls on it. Overdue documents count as today. */
export function buildWeekStrip(entries: HomeEntry[], now: Date = new Date()): StripDay[] {
  return Array.from({ length: WEEK_DAYS }, (_, offset) => markDay(entries, now, offset));
}

export interface MonthDay extends StripDay {
  /** False for the days of the months before and after that fill its first and last week. */
  inMonth: boolean;
}

/**
 * The calendar month `monthOffset` months from today's (the wide home screen's
 * calendar), in whole weeks from Sunday, each day marked as in the week strip.
 */
export function buildMonthGrid(entries: HomeEntry[], now: Date = new Date(), monthOffset = 0): { month: Date; days: MonthDay[] } {
  const month = new Date(now.getFullYear(), now.getMonth() + monthOffset, 1, 12);
  const last = new Date(month.getFullYear(), month.getMonth() + 1, 0, 12);
  const first = calendarDaysUntil(month, now) - month.getDay();
  const end = calendarDaysUntil(last, now) + (6 - last.getDay());
  const days = Array.from({ length: end - first + 1 }, (_, i) => {
    const mark = markDay(entries, now, first + i);
    return { ...mark, inMonth: mark.date.getMonth() === month.getMonth() };
  });
  return { month, days };
}
