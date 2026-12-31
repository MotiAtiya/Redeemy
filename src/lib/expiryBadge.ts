import type { TFunction } from 'i18next';
import type { Badge } from '@/components/redeemy/StatusBadge';
import { calendarDaysUntil } from './dateUtils';
import { formatTimeRemaining } from './timeLeft';
import { expiryTone } from './urgency';

/** How much time is left until something expires. `undefined` = it never does, unless the date is still to be given. */
export function expiryBadge(expirationDate: Date | undefined, t: TFunction, dateMissing = false): Badge {
  if (!expirationDate && dateMissing) return { text: t('badge.dateMissing'), tone: 'warning' };
  if (!expirationDate) return { text: t('badge.noExpiry'), tone: expiryTone(undefined) };
  const days = calendarDaysUntil(expirationDate);
  const text = days < 0 ? t('badge.expired') : days === 0 ? t('badge.today') : formatTimeRemaining(days, t);
  return { text, tone: expiryTone(days) };
}
