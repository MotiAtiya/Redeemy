import { useEffect } from 'react';
import type { Unsubscribe } from 'firebase/firestore';
import { subscribeToListOccasions } from '@/lib/firestoreOccasions';
import { subscribeToOccasionLists } from '@/lib/firestoreOccasionLists';
import { useOccasionListsStore } from '@/stores/occasionListsStore';
import { useOccasionsStore } from '@/stores/occasionsStore';
import { useSyncStore } from '@/stores/syncStore';
import type { OccasionList } from '@/types/occasionListTypes';

/**
 * Listens to the shared occasion lists the user is in, and to the occasions of
 * each one: a list joined or left (on any device) starts or stops its listener.
 * Call once from the root layout.
 */
export function useOccasionListsListener(userId: string | null): void {
  const attempt = useSyncStore((s) => s.attempt);

  useEffect(() => {
    if (!userId) return;
    const unsubscribe = subscribeToOccasionLists(userId);
    return () => {
      unsubscribe();
      useOccasionListsStore.getState().clear();
    };
  }, [userId, attempt]);

  useEffect(() => {
    if (!userId) return;
    const listeners = new Map<string, Unsubscribe>();
    const follow = (lists: OccasionList[]) => {
      const ids = new Set(lists.map((list) => list.id));
      for (const [id, stop] of listeners) {
        if (ids.has(id)) continue;
        stop();
        listeners.delete(id);
        useOccasionsStore.getState().removeSource(`list:${id}`);
        useOccasionListsStore.getState().setAnswered(id, false);
      }
      for (const id of ids) if (!listeners.has(id)) listeners.set(id, subscribeToListOccasions(id));
    };
    follow(useOccasionListsStore.getState().lists);
    const unsubscribe = useOccasionListsStore.subscribe((s) => follow(s.lists));
    return () => {
      unsubscribe();
      for (const [id, stop] of listeners) {
        stop();
        useOccasionsStore.getState().removeSource(`list:${id}`);
      }
    };
  }, [userId, attempt]);
}
