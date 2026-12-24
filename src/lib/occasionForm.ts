import type { HDate } from '@hebcal/core';
import type { Occasion, OccasionType } from '@/types/occasionTypes';
import { normalizeTimestampOrNow } from './dateUtils';
import { getOriginalHebrewDate, toHebrewDate } from './hebrewDate';
import { hebrewDateFields, resolveHebrewDate, type HebrewDateFields } from './hebrewDateInput';

/**
 * The occasion form asks two separate things about the date:
 * - which calendar the user types it in (`entry`), only a way of entering it;
 * - which calendar it is marked by every year (`marking`): stored as `useHebrewDate`.
 *
 * Whether it was in the evening, after sunset, matters only when the two differ:
 * then the date is carried from one calendar to the other, and a Hebrew day starts
 * at sunset. A date typed and marked in the same calendar is exact as it is.
 */
export type Calendar = 'gregorian' | 'hebrew';

export interface OccasionDateAnswers {
  entry: Calendar;
  /** Unset on a new occasion until the user picks: then it follows `defaultMarking`. */
  marking: Calendar | null;
  /** The day picked in the Gregorian calendar. */
  gregorianDate: Date | null;
  /** The day picked in the Hebrew calendar. */
  hebrewFields: HebrewDateFields;
  /** The answer to "was it in the evening?", applied only when it is asked. */
  afterSunset: boolean;
}

export interface OccasionDate {
  /** The Gregorian day it happened on, for `eventDate`. Empty while the date is incomplete. */
  eventDate: Date | null;
  afterSunset: boolean;
  /** Its Hebrew date. */
  hebrewDate: HDate | null;
}

/** A yahrzeit is kept by the Hebrew date; anything else by the calendar it was typed in. */
export function defaultMarking(type: OccasionType, entry: Calendar): Calendar {
  return type === 'yahrzeit' ? 'hebrew' : entry;
}

export function markingOf(answers: OccasionDateAnswers, type: OccasionType): Calendar {
  return answers.marking ?? defaultMarking(type, answers.entry);
}

/** The evening question is asked only when the date crosses from one calendar to the other. */
export function asksSunset(entry: Calendar, marking: Calendar): boolean {
  return entry !== marking;
}

/** The date the answers describe, if it were marked by `marking`. */
export function occasionDate(answers: OccasionDateAnswers, marking: Calendar): OccasionDate {
  const afterSunset = asksSunset(answers.entry, marking) && answers.afterSunset;
  if (answers.entry === 'gregorian') {
    const eventDate = answers.gregorianDate;
    return { eventDate, afterSunset, hebrewDate: eventDate ? toHebrewDate(eventDate, afterSunset) : null };
  }
  const hebrewDate = resolveHebrewDate(answers.hebrewFields).date ?? null;
  if (!hebrewDate) return { eventDate: null, afterSunset, hebrewDate: null };
  // The Hebrew day began the evening before its Gregorian day
  const eventDate = hebrewDate.greg();
  if (afterSunset) eventDate.setDate(eventDate.getDate() - 1);
  return { eventDate, afterSunset, hebrewDate };
}

/**
 * Typing the date in the other calendar keeps the date it is marked by: the
 * fields of the new calendar are filled from the current answers.
 */
export function switchEntry(answers: OccasionDateAnswers, type: OccasionType, entry: Calendar): OccasionDateAnswers {
  if (entry === answers.entry) return answers;
  const { eventDate, afterSunset, hebrewDate } = occasionDate(answers, markingOf(answers, type));
  const next = { ...answers, entry, afterSunset };
  if (!eventDate || !hebrewDate) return next;
  return entry === 'hebrew'
    ? { ...next, hebrewFields: hebrewDateFields(hebrewDate) }
    : { ...next, gregorianDate: eventDate };
}

/**
 * The answers of a saved occasion. It opens in the calendar that keeps it exactly
 * as saved: the calendar it is marked by, unless it was in the evening, which is
 * only known when the date was carried over from the other calendar.
 */
export function occasionDateAnswers(occasion: Occasion): OccasionDateAnswers {
  const marking: Calendar = occasion.useHebrewDate ? 'hebrew' : 'gregorian';
  const other: Calendar = marking === 'hebrew' ? 'gregorian' : 'hebrew';
  const gregorianDate = normalizeTimestampOrNow(occasion.eventDate);
  return {
    entry: occasion.afterSunset ? other : marking,
    marking,
    gregorianDate,
    hebrewFields: hebrewDateFields(getOriginalHebrewDate({ ...occasion, eventDate: gregorianDate })),
    afterSunset: occasion.afterSunset,
  };
}

/** The answers of a new occasion. */
export function newOccasionDateAnswers(type: OccasionType): OccasionDateAnswers {
  return { entry: defaultMarking(type, 'gregorian'), marking: null, gregorianDate: null, hebrewFields: {}, afterSunset: false };
}
