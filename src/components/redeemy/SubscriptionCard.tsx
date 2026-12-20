import { useTranslation } from 'react-i18next';
import { SUBSCRIPTION_CATEGORIES } from '@/constants/subscriptionCategories';
import { calendarDaysUntil, normalizeTimestamp, splitDaysLeft } from '@/lib/dateUtils';
import { formatCurrencyCompact } from '@/lib/formatCurrency';
import { formatDate } from '@/lib/formatDate';
import {
  getNextChargeDate,
  getNextReminderInfo,
  isSpecialPeriodActive,
  isTrialSubscription,
  normalizeToMonthlyAgorot,
  subscriptionNeedsRenewalConfirmation,
  type ReminderType,
} from '@/lib/subscriptionUtils';
import { subscriptionTone } from '@/lib/urgency';
import { CURRENCY_SYMBOLS, useSettingsStore } from '@/stores/settingsStore';
import { SubscriptionBillingCycle, type Subscription } from '@/types/subscriptionTypes';
import { ItemCard } from './ItemCard';
import type { Badge } from './StatusBadge';

const BADGE_KEYS: Record<ReminderType, string> = {
  trial: 'badgeTrialEnds',
  discounted: 'badgeDiscountEnds',
  review: 'badgeReview',
  commitment: 'badgeCommitmentEnds',
  renews: 'badgeRenews',
  expires: 'badgeExpires',
};

interface Props {
  subscription: Subscription;
  onPress: () => void;
  variant?: 'active' | 'cancelled' | 'expired';
}

export function SubscriptionCard({ subscription: sub, onPress, variant = 'active' }: Props) {
  const { t } = useTranslation();
  const dateFormat = useSettingsStore((s) => s.dateFormat);
  const isPast = variant !== 'active';
  const needsRenewal = subscriptionNeedsRenewalConfirmation(sub);
  const isOnTrial = isSpecialPeriodActive(sub) && isTrialSubscription(sub);
  const isPriced = !sub.isFree && !isOnTrial;

  function timeText(days: number): string {
    if (days === 0) return t('subscriptionCard.badgeTimeToday');
    if (days < 7) return t('subscriptionCard.badgeTimeDays', { count: days });
    const { weeks, months } = splitDaysLeft(days);
    return months === 0
      ? t('subscriptionCard.badgeTimeWeeks', { count: weeks })
      : t('subscriptionCard.badgeTimeMonths', { count: months });
  }

  function getBadge(): Badge | null {
    if (isPast) {
      const endedAt = normalizeTimestamp(variant === 'cancelled' ? sub.cancelledAt : sub.expiredAt);
      const text = endedAt
        ? t(`subscriptionCard.${variant}On`, { date: formatDate(endedAt, dateFormat) })
        : t(`subscriptionCard.${variant}`);
      return { text, tone: 'neutral' };
    }
    if (needsRenewal) return { text: t('subscriptionCard.needsRenewal'), tone: 'warning' };
    const info = getNextReminderInfo(sub);
    return info && {
      text: t(`subscriptionCard.${BADGE_KEYS[info.type]}`, { time: timeText(info.days) }),
      tone: info.type === 'review' ? 'neutral' : subscriptionTone(info.days),
    };
  }

  function getNextCharge(): string | undefined {
    // The badge already tells when a trial ends and when a yearly subscription renews
    const badgeSaysIt = isOnTrial || (sub.billingCycle === SubscriptionBillingCycle.ANNUAL && !isSpecialPeriodActive(sub));
    const date = getNextChargeDate(sub);
    if (isPast || badgeSaysIt || !date) return undefined;
    const count = calendarDaysUntil(date);
    return count === 0 ? t('subscriptionCard.renewsToday') : t('subscriptionCard.renewsInDays', { count });
  }

  return (
    <ItemCard
      item={sub}
      icon={SUBSCRIPTION_CATEGORIES.find((c) => c.id === sub.category)?.icon ?? 'repeat-outline'}
      title={sub.serviceName}
      subtitle={getNextCharge()}
      badge={getBadge()}
      amount={isPriced
        ? formatCurrencyCompact(normalizeToMonthlyAgorot(sub), CURRENCY_SYMBOLS[sub.currency ?? 'ILS'])
        : t(sub.isFree ? 'subscriptionCard.free' : 'subscriptionCard.trial')}
      amountNote={isPriced ? t('subscriptionCard.perMonth') : undefined}
      isPast={isPast}
      onPress={onPress}
    />
  );
}
