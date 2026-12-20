import { addMonths, calendarDaysUntil, hasDayPassed } from './dateUtils';

/** The answer to "until when is it valid?". Both empty = not answered yet. */
export interface ExpiryAnswer {
  date: Date | null;
  noExpiry: boolean;
}

/**
 * The answer to start from. Nothing is suggested for a new item, and a date that
 * already passed has to be given again (`keepPast`: unless it may stay).
 */
export function initialExpiry(
  stored: { date?: Date | null; noExpiry: boolean } | undefined,
  { keepPast = false } = {},
): ExpiryAnswer {
  if (!stored) return { date: null, noExpiry: false };
  const date = stored.date && (keepPast || !hasDayPassed(stored.date)) ? stored.date : null;
  return { date: stored.noExpiry ? null : date, noExpiry: stored.noExpiry };
}

/** A date that passed is no answer, unless it is the stored one and was left alone. */
export function isExpiryAnswered({ date, noExpiry }: ExpiryAnswer, stored?: Date): boolean {
  if (noExpiry) return true;
  if (!date) return false;
  return !hasDayPassed(date) || (!!stored && calendarDaysUntil(date, stored) === 0);
}

/** Which of the quick choices stands for this date, if any. */
export function matchingMonths(date: Date | null, options: number[]): number | null {
  if (!date) return null;
  return options.find((months) => calendarDaysUntil(addMonths(new Date(), months), date) === 0) ?? null;
}
