import { useEffect } from 'react';
import { subscribeToSubscriptions, updateSubscription } from '@/lib/firestoreSubscriptions';
import { useSubscriptionsStore } from '@/stores/subscriptionsStore';
import { SubscriptionBillingCycle, SubscriptionStatus, type Subscription } from '@/types/subscriptionTypes';
import {
  advanceBillingCycle,
  endFreeTrialIfDue,
  subscriptionNeedsRenewalConfirmation,
} from '@/lib/subscriptionUtils';
import { useSyncStore } from '@/stores/syncStore';

// Track which subscriptions we already processed this app session so we don't
// re-enter the advance path while Firestore propagates our write.
const processedThisSession = new Set<string>();

async function maybeAdvance(sub: Subscription): Promise<void> {
  if (sub.status !== SubscriptionStatus.ACTIVE) return;
  if (sub.id.startsWith('temp-') || processedThisSession.has(sub.id)) return;

  // Manual-renewal subscriptions whose billing date has passed must NOT be
  // auto-advanced — the user has to explicitly confirm "I renewed". The
  // SubscriptionRenewalPrompt component drives that flow (Story 19.5).
  if (subscriptionNeedsRenewalConfirmation(sub)) return;

  // Monthly billing dates are derived at read time; only annual terms are stored.
  const patch =
    endFreeTrialIfDue(sub) ??
    (sub.billingCycle === SubscriptionBillingCycle.ANNUAL ? advanceBillingCycle(sub) : null);
  if (!patch) return;

  processedThisSession.add(sub.id);
  try {
    // Trial end / new annual term is an auto-tick, not a user action.
    await updateSubscription(sub.id, patch, { silent: true });
  } catch {
    // Best-effort: let next snapshot retry.
    processedThisSession.delete(sub.id);
  }
}

/**
 * Sets up an onSnapshot listener for subscriptions.
 * Also runs an auto-advance check: when a subscription's nextBillingDate has passed
 * (or its free trial has ended), we advance the billing cycle. Tears down and re-subscribes when userId or familyId changes.
 */
export function useSubscriptionsListener(
  userId: string | null,
  familyId: string | null | undefined
): void {
  const setLoading = useSubscriptionsStore((s) => s.setLoading);

  useEffect(() => {
    if (!userId) return;
    setLoading(true);
    processedThisSession.clear();
    const unsubscribe = subscribeToSubscriptions(userId, familyId);

    // Run the auto-advance check whenever the store updates.
    // Wait for the server: a cached date may already have been advanced elsewhere.
    const check = () => {
      if (!useSyncStore.getState().confirmed.subscriptions) return;
      for (const sub of useSubscriptionsStore.getState().subscriptions) void maybeAdvance(sub);
    };
    const storeUnsub = useSubscriptionsStore.subscribe(check);
    const syncUnsub = useSyncStore.subscribe(check);

    return () => {
      unsubscribe();
      storeUnsub();
      syncUnsub();
    };
  }, [userId, familyId, setLoading]);
}
