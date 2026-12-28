import type { Occasion } from '@/types/occasionTypes';
import type { ListReminderLevel } from '@/types/occasionListTypes';

/**
 * - before: N days before, at the user's hour
 * - start: an occasion kept by the Hebrew date, at the sunset its day begins with
 * - day: on the day itself, at the user's hour
 */
export type OccasionReminderTime = { kind: 'before'; days: number } | { kind: 'start' } | { kind: 'day' };

export interface OccasionReminderSettings {
  occasionEarlyReminderDays: number;
  occasionOnDayAlert: boolean;
}

/**
 * When the user is reminded of an occasion each year, by the same rules as
 * computeReminders: their settings, or what they chose for the shared list it is in.
 * For the detail screen, which says it in words.
 *
 * A Hebrew day begins at sunset, so an occasion kept by the Hebrew date (a
 * yahrzeit like any other) is reminded of then, instead of on its morning. A
 * reminder the day before would come the same day, so it is left out too.
 */
export function occasionReminderTimes(
  occasion: Pick<Occasion, 'type' | 'useHebrewDate'>,
  settings: OccasionReminderSettings,
  level: ListReminderLevel = 'all',
): OccasionReminderTime[] {
  if (level === 'none') return [];
  const early = level === 'day' ? 0 : settings.occasionEarlyReminderDays;
  const onDay = level === 'day' || settings.occasionOnDayAlert;
  const hebrew = !!occasion.useHebrewDate;
  const times: OccasionReminderTime[] = [];
  if (early > 1 || (early === 1 && !hebrew)) times.push({ kind: 'before', days: early });
  if (hebrew && (early > 0 || onDay)) times.push({ kind: 'start' });
  if (onDay && !hebrew) times.push({ kind: 'day' });
  return times;
}
