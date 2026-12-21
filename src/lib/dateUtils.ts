// Pure date helpers with no Firebase dependency. Living separately from
// firestoreUtils.ts so they can be imported from test-friendly modules
// (subscriptionUtils, etc.) without dragging in the firebase ESM bundle —
// jest's CommonJS pipeline can't parse `export *` from firebase/firestore.

type FirestoreTimestampLike = { toDate: () => Date };

/** Converts a Firestore Timestamp, Date, string, or number to a JS Date.
 *  Returns undefined if the value is null/undefined. */
export function normalizeTimestamp(value: unknown): Date | undefined {
  if (value == null) return undefined;
  if (typeof (value as FirestoreTimestampLike).toDate === 'function') {
    return (value as FirestoreTimestampLike).toDate();
  }
  return new Date(value as string | number | Date);
}

/** Same as normalizeTimestamp but falls back to `new Date()` instead of undefined. */
export function normalizeTimestampOrNow(value: unknown): Date {
  return normalizeTimestamp(value) ?? new Date();
}

// ---------------------------------------------------------------------------
// Calendar days
// ---------------------------------------------------------------------------

const MS_PER_DAY = 86_400_000;

/**
 * The stored form of a value that is only a day (expiry, birthday, renewal): noon of
 * that local day. A timestamp at midnight shows as the day before anywhere west of
 * where it was saved; noon stays on the same day within ±11 hours, also on the
 * reminders server, which runs in UTC.
 */
export function atNoon(date: Date): Date {
  const result = new Date(date);
  result.setHours(12, 0, 0, 0);
  return result;
}

export function startOfDay(date: Date): Date {
  const result = new Date(date);
  result.setHours(0, 0, 0, 0);
  return result;
}

/**
 * Number of calendar days from `from` to `date`, whatever the time of day:
 * 0 = the same day, 1 = the next day, negative = already passed.
 */
export function calendarDaysUntil(date: Date, from: Date = new Date()): number {
  // Rounded because a day with a clock change lasts 23 or 25 hours.
  return Math.round((startOfDay(date).getTime() - startOfDay(from).getTime()) / MS_PER_DAY);
}

/** True from the day after `date`. Something that expires on `date` is valid through that whole day. */
export function hasDayPassed(date: Date): boolean {
  return calendarDaysUntil(date) < 0;
}

/**
 * Adds calendar months and stays within the target month: 31 Jan + 1 → 28/29 Feb
 * (plain `setMonth` overflows to March). When stepping repeatedly, always add to
 * the original date (`addMonths(anchor, n * step)`) so the day doesn't drift.
 * `dayOfMonth` overrides the day to aim for.
 */
export function addMonths(date: Date, months: number, dayOfMonth: number = date.getDate()): Date {
  const result = new Date(date);
  result.setDate(1);
  result.setMonth(result.getMonth() + months);
  result.setDate(Math.min(dayOfMonth, lastDayOfMonth(result)));
  return result;
}

/** Adds calendar years: 29 Feb + 1 → 28 Feb. */
export function addYears(date: Date, years: number): Date {
  return addMonths(date, years * 12);
}

/** The number of the last day in the month of `date` (28–31). */
export function lastDayOfMonth(date: Date): number {
  return new Date(date.getFullYear(), date.getMonth() + 1, 0).getDate();
}

/**
 * Expresses a number of days from today as whole weeks and whole calendar
 * months. Rounds down, so a label never promises more time than is left.
 */
export function splitDaysLeft(days: number): { weeks: number; months: number } {
  const today = startOfDay(new Date());
  const target = new Date(today);
  target.setDate(target.getDate() + days);
  let months =
    (target.getFullYear() - today.getFullYear()) * 12 + target.getMonth() - today.getMonth();
  if (addMonths(today, months) > target) months--;
  return { weeks: Math.floor(days / 7), months };
}
