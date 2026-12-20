import { HDate, HebrewCalendar, months } from '@hebcal/core';
import type { Occasion } from '@/types/occasionTypes';
import { calendarDaysUntil, normalizeTimestampOrNow, startOfDay } from './dateUtils';

// ---------------------------------------------------------------------------
// Hebrew numerals (gematria)
// ---------------------------------------------------------------------------

const ONES = ['', 'א', 'ב', 'ג', 'ד', 'ה', 'ו', 'ז', 'ח', 'ט'];
const TENS = ['', 'י', 'כ', 'ל', 'מ', 'נ', 'ס', 'ע', 'פ', 'צ'];
const HUNDREDS = ['', 'ק', 'ר', 'ש', 'ת', 'תק', 'תר', 'תש', 'תת', 'תתק'];

/**
 * Converts an integer to Hebrew letter numerals (gematria).
 * Handles special cases 15=טו, 16=טז to avoid writing God's name.
 * Supports values up to 9999.
 */
export function toHebrewNumerals(num: number): string {
  let result = '';
  let n = num;

  // Thousands (1–9)
  if (n >= 1000) {
    result += ONES[Math.floor(n / 1000)];
    n = n % 1000;
  }

  // Hundreds
  if (n >= 100) {
    result += HUNDREDS[Math.floor(n / 100)];
    n = n % 100;
  }

  // Special cases to avoid writing divine names
  if (n === 15) return result + 'טו';
  if (n === 16) return result + 'טז';

  // Tens
  if (n >= 10) {
    result += TENS[Math.floor(n / 10)];
    n = n % 10;
  }

  // Ones
  result += ONES[n];

  return result;
}

// ---------------------------------------------------------------------------
// Hebrew month names
// ---------------------------------------------------------------------------

const HEBREW_MONTHS: Record<number, string> = {
  1: 'ניסן',
  2: 'אייר',
  3: 'סיוון',
  4: 'תמוז',
  5: 'אב',
  6: 'אלול',
  7: 'תשרי',
  8: 'חשוון',
  9: 'כסלו',
  10: 'טבת',
  11: 'שבט',
  12: 'אדר א׳',
  13: 'אדר ב׳',
};

/**
 * In @hebcal/core month 12 is the single Adar of a regular year and Adar I of a
 * leap year; month 13 (Adar II) exists in leap years only.
 */
function hebrewMonthName(month: number, isLeap: boolean): string {
  if (month >= months.ADAR_I && !isLeap) return 'אדר';
  return HEBREW_MONTHS[month] ?? '';
}

// ---------------------------------------------------------------------------
// Conversion
// ---------------------------------------------------------------------------

/**
 * Converts a Gregorian date to a Hebrew date.
 * If afterSunset is true, adds one day before converting (the Hebrew day
 * starts at nightfall the previous evening).
 */
export function toHebrewDate(gregorianDate: Date, afterSunset: boolean): HDate {
  if (afterSunset) {
    const next = new Date(gregorianDate);
    next.setDate(next.getDate() + 1);
    return new HDate(next);
  }
  return new HDate(gregorianDate);
}

/**
 * Returns a human-readable Hebrew date string, e.g. "יד בניסן התשפד".
 * Day and year are rendered as Hebrew letter numerals.
 */
export function formatHebrewDate(hdate: HDate): string {
  const day = hdate.getDate();
  const month = hdate.getMonth();
  const year = hdate.getFullYear();
  const isLeap = HDate.isLeapYear(year);
  const monthName = hebrewMonthName(month, isLeap);
  const dayStr = toHebrewNumerals(day);
  const yearStr = toHebrewNumerals(year);
  return `${dayStr} ב${monthName} ${yearStr}`;
}

// ---------------------------------------------------------------------------
// Occasions
// ---------------------------------------------------------------------------

/** The fields of an occasion that determine its yearly date. */
export type OccasionDateFields = Pick<
  Occasion,
  'type' | 'eventDate' | 'afterSunset' | 'useHebrewDate' | 'hebrewDay' | 'hebrewMonth'
>;

/**
 * The full Hebrew date of the original event. Only the day and month are stored;
 * the year (needed for the Adar rules and for counting years) comes from
 * eventDate. The stored day and month win when they differ: eventDate is a moment
 * in time, which in another time zone can fall on the neighbouring day.
 */
export function getOriginalHebrewDate(occasion: OccasionDateFields): HDate {
  const { hebrewDay, hebrewMonth } = occasion;
  const fromEvent = toHebrewDate(
    normalizeTimestampOrNow(occasion.eventDate),
    occasion.afterSunset,
  );
  if (hebrewDay == null || hebrewMonth == null) return fromEvent;

  const distance = (d: HDate) => Math.abs(d.abs() - fromEvent.abs());
  const year = fromEvent.getFullYear();
  return [year, year - 1, year + 1]
    .map((y) => new HDate(hebrewDay, hebrewMonth, y))
    .reduce((closest, d) => (distance(d) < distance(closest) ? d : closest));
}

/** The Hebrew date to display. Use this, not the saved `hebrewDateStr`: older records hold a wrong Adar. */
export function formatOccasionHebrewDate(occasion: OccasionDateFields): string {
  return formatHebrewDate(getOriginalHebrewDate(occasion));
}

/**
 * The date of a Hebrew anniversary in the given Hebrew year, by the customary
 * rules for Adar and for a 30th that doesn't exist every year. These differ
 * between a yahrzeit and other occasions. Undefined before the first anniversary.
 */
function getHebrewAnniversary(
  type: Occasion['type'],
  original: HDate,
  hebrewYear: number,
): HDate | undefined {
  // Always pass a copy: getYahrzeit modifies the HDate it is given.
  const date = new HDate(original);
  return type === 'yahrzeit'
    ? HebrewCalendar.getYahrzeit(hebrewYear, date)
    : HebrewCalendar.getBirthdayOrAnniversary(hebrewYear, date);
}

/**
 * The next `count` yearly dates of an occasion, at local midnight, starting from
 * today (an occasion that falls today is included).
 */
export function getNextOccasionDates(occasion: OccasionDateFields, count: number = 5): Date[] {
  const today = startOfDay(new Date());
  let dateInYear: (yearsFromNow: number) => Date | undefined;

  if (occasion.useHebrewDate) {
    const original = getOriginalHebrewDate(occasion);
    const firstYear = Math.max(new HDate(today).getFullYear(), original.getFullYear());
    dateInYear = (n) => getHebrewAnniversary(occasion.type, original, firstYear + n)?.greg();
  } else {
    const event = normalizeTimestampOrNow(occasion.eventDate);
    // The day of death itself is not a yahrzeit.
    const firstEventYear = event.getFullYear() + (occasion.type === 'yahrzeit' ? 1 : 0);
    const firstYear = Math.max(today.getFullYear(), firstEventYear);
    dateInYear = (n) => new Date(firstYear + n, event.getMonth(), event.getDate());
  }

  const results: Date[] = [];
  // At most the first year has no upcoming date.
  for (let n = 0; n <= count && results.length < count; n++) {
    const date = dateInYear(n);
    if (date && startOfDay(date) >= today) results.push(startOfDay(date));
  }
  return results;
}

/** The next date of an occasion — today, if it falls today. */
export function getNextOccasionDate(occasion: OccasionDateFields): Date {
  return getNextOccasionDates(occasion, 1)[0] ?? startOfDay(new Date());
}

/** Calendar days until the next date of an occasion (0 = today). */
export function daysUntilOccasion(occasion: OccasionDateFields): number {
  return calendarDaysUntil(getNextOccasionDate(occasion));
}

/**
 * How many years the occasion will mark on its next date, counted in the calendar
 * it follows: the Hebrew and Gregorian years don't change on the same day.
 */
export function getOccasionYears(occasion: OccasionDateFields): number {
  const next = getNextOccasionDate(occasion);
  return occasion.useHebrewDate
    ? new HDate(next).getFullYear() - getOriginalHebrewDate(occasion).getFullYear()
    : next.getFullYear() - normalizeTimestampOrNow(occasion.eventDate).getFullYear();
}

// ---------------------------------------------------------------------------
// Older helpers — they don't get the occasion type and year, so they can't apply
// the Adar rules. Kept until the detail screen and the reminders use the above.
// ---------------------------------------------------------------------------

/** @deprecated Use getNextOccasionDates. */
export function getNextHebrewOccurrences(
  hebrewDay: number,
  hebrewMonth: number,
  count: number = 5,
): Date[] {
  const today = startOfDay(new Date());
  const firstYear = new HDate(today).getFullYear();
  const dates = Array.from({ length: count + 1 }, (_, n) =>
    startOfDay(new HDate(hebrewDay, hebrewMonth, firstYear + n).greg()),
  );
  return dates.filter((date) => date >= today).slice(0, count);
}

/** @deprecated Use getNextOccasionDates. `month` is 0-indexed. */
export function getNextGregorianOccurrences(
  month: number,
  day: number,
  count: number = 5,
): Date[] {
  const today = startOfDay(new Date());
  const dates = Array.from({ length: count + 1 }, (_, n) =>
    new Date(today.getFullYear() + n, month, day),
  );
  return dates.filter((date) => date >= today).slice(0, count);
}

/** @deprecated Use getNextOccasionDate. */
export function nextOccurrenceDate(
  eventDate: Date,
  useHebrewDate: boolean,
  hebrewDay?: number,
  hebrewMonth?: number,
): Date {
  return getNextOccasionDate({
    type: 'other',
    eventDate,
    afterSunset: false,
    useHebrewDate,
    hebrewDay,
    hebrewMonth,
  });
}

/** @deprecated Use daysUntilOccasion. */
export function daysUntilNextOccurrence(
  eventDate: Date,
  useHebrewDate: boolean,
  hebrewDay?: number,
  hebrewMonth?: number,
): number {
  return calendarDaysUntil(nextOccurrenceDate(eventDate, useHebrewDate, hebrewDay, hebrewMonth));
}
