import { useEffect } from 'react';
import { subscribeToSubscriptions, updateSubscription } from '@/lib/firestoreSubscriptions';
import { useSubscriptionsStore } from '@/stores/subscriptionsStore';
import type { Subscription } from '@/types/subscriptionTypes';
import { getDueUpdate } from '@/lib/subscriptionUtils';
import { useSyncStore } from '@/stores/syncStore';

// Track which subscriptions we already processed this app session so we don't
// re-enter the advance path while Firestore propagates our write.
const processedThisSession = new Set<string>();

async function maybeAdvance(sub: Subscription): Promise<void> {
  if (sub.id.startsWith('temp-') || processedThisSession.has(sub.id)) return;

  const patch = getDueUpdate(sub);
  if (!patch) return;

  processedThisSession.add(sub.id);
  try {
    // The passing of time is not a user action.
    await updateSubscription(sub.id, patch, { silent: true });
  } catch {
    // Best-effort: let next snapshot retry.
    processedThisSession.delete(sub.id);
  }
}

/**
 * Sets up an onSnapshot listener for subscriptions.
 * Also applies what time changed: a trial or commitment that ended, a new annual term. Tears down and re-subscribes when userId or familyId changes.
 */
export function useSubscriptionsListener(
  userId: string | null,
  familyId: string | null | undefined
): void {
  const setLoading = useSubscriptionsStore((s) => s.setLoading);
  const attempt = useSyncStore((s) => s.attempt);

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
  }, [userId, familyId, setLoading, attempt]);
}
