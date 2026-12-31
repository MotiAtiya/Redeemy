import { Alert } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { BillingDayQuestion } from '@/components/redeemy/BillingDayQuestion';
import { DetailCard, DetailRow } from '@/components/redeemy/DetailRow';
import { DetailScreen } from '@/components/redeemy/DetailScreen';
import { HeroCard } from '@/components/redeemy/HeroCard';
import { LinkRow } from '@/components/redeemy/LinkRow';
import { MissingItem } from '@/components/redeemy/MissingItem';
import { NotesRow } from '@/components/redeemy/NotesRow';
import { PrimaryButton } from '@/components/redeemy/PrimaryButton';
import type { Badge } from '@/components/redeemy/StatusBadge';
import { SubscriptionRenewalPrompt } from '@/components/redeemy/SubscriptionRenewalPrompt';
import { SUBSCRIPTION_CATEGORIES } from '@/constants/subscriptionCategories';
import { useItemAction } from '@/hooks/useItemAction';
import { isClub, isPerkMonth, perkMonth } from '@/lib/clubs';
import { calendarDaysUntil, normalizeTimestamp } from '@/lib/dateUtils';
import { logEvent } from '@/lib/eventLog';
import { exitScreen } from '@/lib/exitScreen';
import { deleteSubscription, updateSubscription } from '@/lib/firestoreSubscriptions';
import { formatCurrency } from '@/lib/formatCurrency';
import { formatDate } from '@/lib/formatDate';
import { nextReviewReminder } from '@/lib/reminders/nextReview';
import {
  getCurrentAmountAgorot,
  getNextChargeDate,
  getRegularAmountAgorot,
  isBillingDayUnknown,
  isSpecialPeriodActive,
  isTrialSubscription,
  subscriptionNeedsRenewalConfirmation,
} from '@/lib/subscriptionUtils';
import { formatTimeUntil } from '@/lib/timeLeft';
import { subscriptionTone } from '@/lib/urgency';
import { CURRENCY_SYMBOLS, useSettingsStore } from '@/stores/settingsStore';
import { useSubscriptionsStore } from '@/stores/subscriptionsStore';
import { SubscriptionBillingCycle, SubscriptionStatus } from '@/types/subscriptionTypes';

export default function SubscriptionDetailScreen() {
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { t } = useTranslation();
  const settings = useSettingsStore();
  const { dateFormat } = settings;
  const subscription = useSubscriptionsStore((s) => s.subscriptions.find((item) => item.id === id));
  const { updateSubscription: updateInStore, removeSubscription } = useSubscriptionsStore.getState();
  const { busy, run } = useItemAction();

  if (!subscription) return <MissingItem feature="subscriptions" message={t('subscription.notFound')} />;
  const sub = subscription;

  const symbol = CURRENCY_SYMBOLS[sub.currency ?? 'ILS'];
  const price = (agorot: number) => formatCurrency(agorot, symbol);
  const date = (value: Date) => formatDate(value, dateFormat);
  const isAnnual = sub.billingCycle === SubscriptionBillingCycle.ANNUAL;
  const isManual = sub.renewalType === 'manual';
  const perPeriod = (agorot: number) =>
    t(isAnnual ? 'subscription.detail.yearlyPrice' : 'subscription.detail.monthlyAmount', { amount: price(agorot) });

  const isActive = sub.status === SubscriptionStatus.ACTIVE;
  const awaitingRenewal = subscriptionNeedsRenewalConfirmation(sub);
  const nextCharge = getNextChargeDate(sub);
  const isOnTrial = isTrialSubscription(sub) && isSpecialPeriodActive(sub);
  const regularAmount = getRegularAmountAgorot(sub);
  // Set while a trial or a discount lasts: the first day of the regular price
  const regularPriceFrom = !sub.isFree && isSpecialPeriodActive(sub) ? normalizeTimestamp(sub.trialEndsDate) : undefined;
  // The last day of the term: a monthly commitment, or a year that doesn't renew by itself
  const commitmentEnd = isActive && !awaitingRenewal
    ? sub.hasFixedPeriod
      ? normalizeTimestamp(sub.commitmentEndDate)
      : isAnnual && isManual ? normalizeTimestamp(sub.nextBillingDate) : undefined
    : undefined;
  const nextReview = isActive ? nextReviewReminder(sub, settings) : null;
  const registrationDate = normalizeTimestamp(sub.registrationDate);
  const club = isClub(sub);
  const perk = perkMonth(sub);
  // Club texts where they differ: a membership, not a service
  const cancelKey = club ? 'club.cancel' : 'subscription.cancel';

  function editForm() {
    router.push(`/add-subscription?subscriptionId=${sub.id}`);
  }

  function markCancelled() {
    const patch = { status: SubscriptionStatus.CANCELLED, cancelledAt: new Date() };
    void run({
      apply: () => updateInStore(sub.id, patch),
      save: async () => {
        await updateSubscription(sub.id, patch, { silent: true });
        void logEvent('subscription_cancelled', { itemCategory: 'subscription', itemId: sub.id });
      },
      undo: () => updateInStore(sub.id, { status: sub.status, cancelledAt: sub.cancelledAt }),
      toast: t('toasts.subscriptionCancelled'),
      error: t('subscription.cancel.error'),
      onDone: () => exitScreen('/(tabs)/subscriptions'),
    });
  }

  function confirmCancel() {
    Alert.alert(t(`${cancelKey}.title`), t(`${cancelKey}.message`, { name: sub.serviceName }), [
      // "Cancel" next to "mark as cancelled" would say two things
      { text: t('common.goBack'), style: 'cancel' },
      { text: t(`${cancelKey}.confirm`), style: 'destructive', onPress: markCancelled },
    ]);
  }

  /** "כל 12 חודשים", and under it when the next one comes. */
  function reviewText(months: number): string {
    const every = t('subscription.detail.reviewReminderValue', { count: months });
    if (nextReview) {
      return `${every}\n${t('subscription.detail.reviewNext', { date: date(nextReview), time: formatTimeUntil(calendarDaysUntil(nextReview), t) })}`;
    }
    return isActive && !settings.notificationsEnabled ? `${every}\n${t('subscription.detail.reviewOff')}` : every;
  }

  function endedNote(): string {
    const isCancelled = sub.status === SubscriptionStatus.CANCELLED;
    const endedAt = normalizeTimestamp(isCancelled ? sub.cancelledAt : sub.expiredAt);
    const key = isCancelled ? 'cancelled' : 'expired';
    return endedAt ? t(`subscriptionCard.${key}On`, { date: date(endedAt) }) : t(`subscriptionCard.${key}`);
  }

  function getBadge(): Badge | null {
    if (awaitingRenewal) return { text: t('subscriptionCard.needsRenewal'), tone: 'warning' };
    if (!nextCharge) return null;
    const count = calendarDaysUntil(nextCharge);
    return {
      // A club's fee comes with renewing the membership
      text: t(club ? 'club.renewsIn' : 'subscriptionCard.nextCharge', { time: formatTimeUntil(count, t) }),
      tone: subscriptionTone(count),
    };
  }

  return (
    <DetailScreen
      feature="subscriptions"
      kind="subscription"
      title={club ? t('club.detailTitle') : undefined}
      item={sub}
      onEdit={editForm}
      // The old dates are over, so coming back means answering them again
      ended={isActive ? null : { note: endedNote(), onRestore: editForm }}
      deletion={{
        message: t('subscription.delete.message', { name: sub.serviceName }),
        removeFromStore: () => removeSubscription(sub.id),
        deleteFromServer: () => deleteSubscription(sub.id),
      }}
      footer={
        <PrimaryButton
          label={t(`${cancelKey}.confirm`)}
          icon="close-circle-outline"
          variant="dangerOutline"
          onPress={confirmCancel}
          loading={busy}
        />
      }
    >
      <HeroCard
        icon={SUBSCRIPTION_CATEGORIES.find((c) => c.id === sub.category)?.icon ?? 'repeat-outline'}
        name={sub.serviceName}
        main={sub.isFree
          ? t(club ? 'club.noFee' : 'subscription.detail.free')
          : isOnTrial ? t('subscription.detail.freeTrialBilling') : price(getCurrentAmountAgorot(sub))}
        isAmount={!sub.isFree && !isOnTrial}
        mainNote={sub.isFree || isOnTrial ? undefined : t(club ? 'club.fee' : isAnnual ? 'subscription.detail.perYear' : 'subscriptionCard.perMonth')}
        detail={isAnnual && !club && !sub.isFree && !isOnTrial
          ? t('addSubscription.price.perMonth', { amount: price(Math.round(getCurrentAmountAgorot(sub) / 12)) })
          : undefined}
        badge={isActive ? getBadge() : null}
      />

      {awaitingRenewal && (
        <SubscriptionRenewalPrompt subscription={sub} onResolved={() => exitScreen('/(tabs)/subscriptions')} />
      )}

      {isActive && !awaitingRenewal && isBillingDayUnknown(sub) && <BillingDayQuestion subscription={sub} />}

      <DetailCard>
        {!!perk && (
          <DetailRow
            icon="gift-outline"
            label={t('club.perkLabel')}
            value={t(isPerkMonth(sub) ? `club.perkValueNow_${sub.perkType}` : `club.perkValue_${sub.perkType}`, {
              month: t(`home.month.${perk - 1}`),
            })}
          />
        )}
        {regularPriceFrom && (
          <DetailRow
            icon="pricetag-outline"
            label={t('subscription.detail.thenPrice')}
            value={t('subscription.detail.thenPriceValue', { price: perPeriod(regularAmount), date: date(regularPriceFrom) })}
          />
        )}
        {nextCharge && (
          <DetailRow icon="calendar-outline" label={t(club ? 'club.renews' : 'subscription.detail.nextBilling')} value={date(nextCharge)} />
        )}
        {commitmentEnd && (
          <DetailRow
            icon="lock-closed-outline"
            label={t(isManual ? 'subscription.detail.endsLabel' : 'subscription.detail.commitmentLabel')}
            value={t(isManual ? 'subscription.detail.endsValue' : 'subscription.detail.commitmentValue', { date: date(commitmentEnd) })}
          />
        )}
        {/* Yearly only: for a monthly one the row above says it */}
        {isAnnual && !!sub.renewalType && (
          <DetailRow
            icon={isManual ? 'hand-left-outline' : 'refresh-outline'}
            label={t('subscription.detail.renewalType')}
            value={t(isManual ? 'subscription.detail.manualRenewal' : 'subscription.detail.autoRenewal')}
          />
        )}
        {!!sub.freeReviewReminderMonths && (
          <DetailRow
            icon="alarm-outline"
            label={t('subscription.detail.reviewReminder')}
            value={reviewText(sub.freeReviewReminderMonths)}
          />
        )}
        {registrationDate && (
          <DetailRow icon="log-in-outline" label={t('subscription.detail.registrationDate')} value={date(registrationDate)} />
        )}
        {!!sub.link && <LinkRow label={t(club ? 'club.link' : 'subscription.detail.link')} url={sub.link} />}
        {!!sub.notes && <NotesRow label={t('subscription.detail.notes')} notes={sub.notes} />}
      </DetailCard>
    </DetailScreen>
  );
}
