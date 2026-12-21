import { useEffect } from 'react';
import { useSyncStore } from '@/stores/syncStore';
import { subscribeToOccasions } from '@/lib/firestoreOccasions';
import { useOccasionsStore } from '@/stores/occasionsStore';

/**
 * Sets up an onSnapshot listener for occasions.
 * Tears down and re-subscribes when userId or familyId changes.
 */
export function useOccasionsListener(
  userId: string | null,
  familyId: string | null | undefined
): void {
  const setLoading = useOccasionsStore((s) => s.setLoading);
  const attempt = useSyncStore((s) => s.attempt);

  useEffect(() => {
    if (!userId) return;
    setLoading(true);
    const unsubscribe = subscribeToOccasions(userId, familyId);
    return unsubscribe;
  }, [userId, familyId, setLoading, attempt]);
}
