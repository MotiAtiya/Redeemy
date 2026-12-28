import { addMonths, calendarDaysUntil, startOfDay } from './dateUtils';

/**
 * How long until a day, said the way people say it: exact while it is close,
 * then in bigger units with "almost", "over" or "and a half" when a plain
 * number would be far off. A plain number never promises more time than is
 * left; "almost" says there is a little less.
 *
 * - under 14 days: days
 * - under 2 calendar months: whole weeks
 * - under a year: calendar months ("almost" from 3 weeks into the next one); 6 = half a year
 * - a year and more: by what is left over the whole years — under 3 months: the
 *   years, 3–5: over, 6–8: and a half, 9–11: almost the next one
 */

export type TimeUnit = 'day' | 'week' | 'month' | 'halfYear' | 'year';
export type TimeQualifier = 'exact' | 'almost' | 'over' | 'half';

export interface TimeLeft {
  unit: TimeUnit;
  count: number;
  qualifier: TimeQualifier;
}

/** Leftover days from which a month counts as "almost" the next one. */
const ALMOST_MONTH_DAYS = 21;

/** How to say `days` calendar days after `from` (0 = that day). */
export function measureTimeLeft(days: number, from: Date = new Date()): TimeLeft {
  if (days < 14) return { unit: 'day', count: days, qualifier: 'exact' };

  const start = startOfDay(from);
  const target = new Date(start);
  target.setDate(target.getDate() + days);
  let months = (target.getFullYear() - start.getFullYear()) * 12 + target.getMonth() - start.getMonth();
  if (addMonths(start, months) > target) months--;

  if (months < 2) return { unit: 'week', count: Math.floor(days / 7), qualifier: 'exact' };

  if (months < 12) {
    const leftover = calendarDaysUntil(target, addMonths(start, months));
    const almost = leftover >= ALMOST_MONTH_DAYS;
    const shown = almost ? months + 1 : months;
    const qualifier = almost ? 'almost' : 'exact';
    if (shown === 12) return { unit: 'year', count: 1, qualifier };
    if (shown === 6) return { unit: 'halfYear', count: 1, qualifier };
    return { unit: 'month', count: shown, qualifier };
  }

  const years = Math.floor(months / 12);
  const rest = months % 12;
  if (rest < 3) return { unit: 'year', count: years, qualifier: 'exact' };
  if (rest < 6) return { unit: 'year', count: years, qualifier: 'over' };
  if (rest < 9) return { unit: 'year', count: years, qualifier: 'half' };
  return { unit: 'year', count: years + 1, qualifier: 'almost' };
}

type Translate = (key: string, params?: Record<string, unknown>) => string;

/** The amount of time alone: "שבועיים", "כמעט שנתיים", "שנה וחצי". */
function durationText({ unit, count, qualifier }: TimeLeft, t: Translate): string {
  const suffix = qualifier === 'exact' ? '' : qualifier[0].toUpperCase() + qualifier.slice(1);
  return t(`timeLeft.duration.${unit}${suffix}`, { count });
}

interface FormatOptions {
  /** The day counted from (default: today). A reminder counts from the day it is sent. */
  from?: Date;
  /** For a text that stands alone: "Tomorrow", "In 2 weeks" (English). */
  capitalize?: boolean;
}

/** "מחר", "בעוד שבועיים": until something happens, `days` calendar days after `from`. */
export function formatTimeUntil(days: number, t: Translate, { from, capitalize }: FormatOptions = {}): string {
  const text = days <= 0 ? t('timeLeft.today')
    : days === 1 ? t('timeLeft.tomorrow')
      : t('timeLeft.in', { duration: durationText(measureTimeLeft(days, from), t) });
  return capitalize ? text.charAt(0).toUpperCase() + text.slice(1) : text;
}

/** "נותרו שבועיים": what is left of something that ends. `days` ≥ 1: the last day and after have their own words. */
export function formatTimeRemaining(days: number, t: Translate, { from }: Pick<FormatOptions, 'from'> = {}): string {
  const left = measureTimeLeft(days, from);
  // Hebrew agrees the verb with the unit: נותר חודש, נותרה שנה
  return t('timeLeft.left', { context: left.unit, count: left.count, duration: durationText(left, t) });
}
