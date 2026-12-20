import type { TFunction } from 'i18next';
import type { Badge } from '@/components/redeemy/StatusBadge';
import { calendarDaysUntil, splitDaysLeft } from './dateUtils';
import { expiryTone } from './urgency';

/** How much time is left until something expires. `undefined` = it never does. */
export function expiryBadge(expirationDate: Date | undefined, t: TFunction): Badge {
  if (!expirationDate) return { text: t('badge.noExpiry'), tone: expiryTone(undefined) };
  const days = calendarDaysUntil(expirationDate);
  return { text: timeLeft(days, t), tone: expiryTone(days) };
}

function timeLeft(days: number, t: TFunction): string {
  if (days < 0) return t('badge.expired');
  if (days === 0) return t('badge.today');
  if (days < 7) return t('badge.days', { count: days });
  const { weeks, months } = splitDaysLeft(days);
  if (months === 0) return t('badge.weeks', { count: weeks });
  if (months < 12) return t('badge.months', { count: months });
  return t('badge.years', { count: Math.floor(months / 12) });
}
