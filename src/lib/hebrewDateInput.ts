import { gematriya, HDate, months } from '@hebcal/core';
import { hebrewMonthName } from './hebrewDate';

/** Adar is a choice of its own: a leap year has Adar I and II, any other year has one Adar. */
export type HebrewMonthChoice = number | 'adar';

/** A Hebrew date being filled in, field by field and in any order. */
export interface HebrewDateFields {
  day?: number;
  month?: HebrewMonthChoice;
  year?: number;
}

export type HebrewDateProblem = 'chooseAdar' | 'singleAdar' | 'shortMonth' | 'future';

const FIRST_HALF: HebrewMonthChoice[] = [
  months.TISHREI, months.CHESHVAN, months.KISLEV, months.TEVET, months.SHVAT,
];
const SECOND_HALF: HebrewMonthChoice[] = [
  months.NISAN, months.IYYAR, months.SIVAN, months.TAMUZ, months.AV, months.ELUL,
];
const YEARS_BACK = 200;

export const hebrewDayLabel = (day: number) => gematriya(day);
/** Without the thousands, as people write it: תשמ״ה. */
export const hebrewYearLabel = (year: number) => gematriya(year);
export const hebrewMonthLabel = (month: HebrewMonthChoice) =>
  month === 'adar' ? hebrewMonthName(months.ADAR_I, false) : hebrewMonthName(month, true);

/** The months of a year, from Tishrei. Before the year is known, every kind of Adar is offered. */
export function hebrewMonthOptions(year?: number): HebrewMonthChoice[] {
  const adars: HebrewMonthChoice[] = [months.ADAR_I, months.ADAR_II];
  if (year === undefined) adars.unshift('adar');
  else if (!HDate.isLeapYear(year)) adars.splice(0, 2, 'adar');
  return [...FIRST_HALF, ...adars, ...SECOND_HALF];
}

/** From the current year back. */
export function hebrewYearOptions(): number[] {
  // Tomorrow, because after sunset on the eve of Rosh Hashana the new year has begun
  const current = tomorrow().getFullYear();
  return Array.from({ length: YEARS_BACK + 1 }, (_, i) => current - i);
}

export function hebrewDateFields(date: HDate): HebrewDateFields {
  const month = date.getMonth();
  return {
    day: date.getDate(),
    month: month === months.ADAR_I && !date.isLeapYear() ? 'adar' : month,
    year: date.getFullYear(),
  };
}

/**
 * The chosen date, or what is wrong with it. A date that doesn't exist is never
 * changed to a near one: the user would not notice. Empty while fields are missing.
 */
export function resolveHebrewDate({ day, month, year }: HebrewDateFields): {
  date?: HDate;
  problem?: HebrewDateProblem;
} {
  if (day === undefined || month === undefined || year === undefined) return {};
  const isLeap = HDate.isLeapYear(year);
  if (month === 'adar' && isLeap) return { problem: 'chooseAdar' };
  if ((month === months.ADAR_I || month === months.ADAR_II) && !isLeap) return { problem: 'singleAdar' };

  const monthNumber = month === 'adar' ? months.ADAR_I : month;
  if (day > HDate.daysInMonth(monthNumber, year)) return { problem: 'shortMonth' };

  const date = new HDate(day, monthNumber, year);
  return date.abs() > tomorrow().abs() ? { problem: 'future' } : { date };
}

/** The latest Hebrew date that can have begun: today's evening belongs to tomorrow. */
function tomorrow(): HDate {
  return new HDate().next();
}
