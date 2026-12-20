import { Alert } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useItemAction } from '@/hooks/useItemAction';
import { confirmSubscriptionRenewal, declineSubscriptionRenewal } from '@/lib/firestoreSubscriptions';
import { blockedOffline } from '@/lib/itemDialogs';
import { suggestedRenewalEnd, renewUntil } from '@/lib/subscriptionUtils';
import { useSubscriptionsStore } from '@/stores/subscriptionsStore';
import { SubscriptionStatus, type Subscription } from '@/types/subscriptionTypes';
import { RenewalPrompt } from './RenewalPrompt';

interface Props {
  subscription: Subscription;
  /** Leaves the screen after a successful action. */
  onResolved: () => void;
}

/**
 * Shown once the term of a subscription that doesn't renew by itself is over:
 * it was renewed (until when?), or it has ended. The detail screen decides when.
 */
export function SubscriptionRenewalPrompt({ subscription, onResolved }: Props) {
  const { t } = useTranslation();
  const { busy, run } = useItemAction();
  const { updateSubscription } = useSubscriptionsStore.getState();
  const undo = () => updateSubscription(subscription.id, subscription);

  function renew(end: Date) {
    const patch = renewUntil(subscription, end);
    void run({
      apply: () => updateSubscription(subscription.id, patch),
      save: () => confirmSubscriptionRenewal(subscription.id, patch),
      undo,
      toast: t('toasts.subscriptionRenewed'),
      error: t('subscription.cancel.error'),
      onDone: onResolved,
    });
  }

  function decline() {
    if (blockedOffline()) return;
    Alert.alert(t('subscription.renewalPrompt.confirmDeclineTitle'), t('subscription.renewalPrompt.confirmDeclineMessage'), [
      { text: t('common.cancel'), style: 'cancel' },
      {
        text: t('subscription.renewalPrompt.declineConfirm'),
        style: 'destructive',
        onPress: () => {
          void run({
            apply: () => updateSubscription(subscription.id, { status: SubscriptionStatus.EXPIRED, expiredAt: new Date() }),
            save: () => declineSubscriptionRenewal(subscription.id),
            undo: () => updateSubscription(subscription.id, { status: subscription.status, expiredAt: subscription.expiredAt }),
            toast: t('toasts.subscriptionExpired'),
            error: t('subscription.cancel.error'),
            onDone: onResolved,
          });
        },
      },
    ]);
  }

  return (
    <RenewalPrompt
      title={t('subscription.renewalPrompt.title')}
      body={t('subscription.renewalPrompt.body')}
      renewLabel={t('subscription.renewalPrompt.confirm')}
      declineLabel={t('subscription.renewalPrompt.decline')}
      dateTitle={t('subscription.renewalPrompt.pickDateTitle')}
      suggestedDate={suggestedRenewalEnd(subscription)}
      busy={busy}
      onRenew={renew}
      onDecline={decline}
    />
  );
}
