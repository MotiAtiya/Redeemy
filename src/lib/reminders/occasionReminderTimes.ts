import type { Occasion } from '@/types/occasionTypes';
import type { ListReminderLevel } from '@/types/occasionListTypes';

export type OccasionReminderTime = { kind: 'before'; days: number } | { kind: 'eve' } | { kind: 'day' };

export interface OccasionReminderSettings {
  occasionEarlyReminderDays: number;
  occasionOnDayAlert: boolean;
}

/**
 * When the user is reminded of an occasion each year, by the same rules as
 * computeReminders: their settings, or what they chose for the shared list it is in.
 * For the detail screen, which says it in words.
 */
export function occasionReminderTimes(
  occasion: Pick<Occasion, 'type' | 'useHebrewDate'>,
  settings: OccasionReminderSettings,
  level: ListReminderLevel = 'all',
): OccasionReminderTime[] {
  if (level === 'none') return [];
  const early = level === 'day' ? 0 : settings.occasionEarlyReminderDays;
  const onDay = level === 'day' || settings.occasionOnDayAlert;
  // A Hebrew day starts in the evening, when a memorial candle is lit
  const startsOnEve = occasion.type === 'yahrzeit' && occasion.useHebrewDate;
  const times: OccasionReminderTime[] = [];
  if (early > 1 || (early === 1 && !startsOnEve)) times.push({ kind: 'before', days: early });
  if (startsOnEve && (early > 0 || onDay)) times.push({ kind: 'eve' });
  if (onDay) times.push({ kind: 'day' });
  return times;
}
