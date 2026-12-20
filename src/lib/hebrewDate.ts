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
export function hebrewMonthName(month: number, isLeap: boolean): string {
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
  'type' | 'eventDate' | 'afterSunset' | 'useHebrewDate' | 'hebrewDay' | 'hebrewMonth' | 'adarCustom'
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
 * True when the family's custom decides the date in leap years: a yahrzeit of a
 * death in the only Adar of a regular year. Shulchan Aruch (Orach Chaim 568:7)
 * keeps it in Adar II, the Rema in Adar I, and some keep both.
 * Every other case has one answer: a death in Adar I or II stays in that Adar,
 * and a birthday or anniversary from a regular Adar is in Adar II (55:10).
 */
export function dependsOnAdarCustom(type: Occasion['type'], original: HDate): boolean {
  return type === 'yahrzeit' && original.getMonth() >= months.ADAR_I && !original.isLeapYear();
}

const ADAR_MONTHS = {
  first: [months.ADAR_I],
  second: [months.ADAR_II],
  // A reminder too many is better than a missed yahrzeit, so this is also the default
  both: [months.ADAR_I, months.ADAR_II],
};

/**
 * The dates of a Hebrew anniversary in the given Hebrew year, by the customary
 * rules for Adar and for a 30th that doesn't exist every year. These differ
 * between a yahrzeit and other occasions. Empty before the first anniversary.
 */
function getHebrewAnniversaries(
  { type, adarCustom }: Pick<Occasion, 'type' | 'adarCustom'>,
  original: HDate,
  hebrewYear: number,
): HDate[] {
  if (dependsOnAdarCustom(type, original) && HDate.isLeapYear(hebrewYear)) {
    if (hebrewYear <= original.getFullYear()) return [];
    return ADAR_MONTHS[adarCustom ?? 'both'].map((month) => new HDate(original.getDate(), month, hebrewYear));
  }
  // Always pass a copy: getYahrzeit modifies the HDate it is given.
  const date = new HDate(original);
  const anniversary = type === 'yahrzeit'
    ? HebrewCalendar.getYahrzeit(hebrewYear, date)
    : HebrewCalendar.getBirthdayOrAnniversary(hebrewYear, date);
  return anniversary ? [anniversary] : [];
}

/**
 * The next `count` yearly dates of an occasion, at local midnight, starting from
 * today (an occasion that falls today is included).
 */
export function getNextOccasionDates(occasion: OccasionDateFields, count: number = 5): Date[] {
  const today = startOfDay(new Date());
  let datesInYear: (yearsFromNow: number) => Date[];

  if (occasion.useHebrewDate) {
    const original = getOriginalHebrewDate(occasion);
    const firstYear = Math.max(new HDate(today).getFullYear(), original.getFullYear());
    datesInYear = (n) => getHebrewAnniversaries(occasion, original, firstYear + n).map((d) => d.greg());
  } else {
    const event = normalizeTimestampOrNow(occasion.eventDate);
    // The day of death itself is not a yahrzeit.
    const firstEventYear = event.getFullYear() + (occasion.type === 'yahrzeit' ? 1 : 0);
    const firstYear = Math.max(today.getFullYear(), firstEventYear);
    // 29 February is marked on 1 March in a regular year: only then has a full year passed
    datesInYear = (n) => [new Date(firstYear + n, event.getMonth(), event.getDate())];
  }

  const results: Date[] = [];
  // At most the first year has no upcoming date.
  for (let n = 0; n <= count && results.length < count; n++) {
    results.push(...datesInYear(n).map(startOfDay).filter((date) => date >= today));
  }
  return results.slice(0, count);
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
