import { create } from 'zustand';
import type { OccasionList } from '@/types/occasionListTypes';

interface OccasionListsStore {
  /** The shared lists the user is in. */
  lists: OccasionList[];
  /** Set once the server has answered (an empty list then really means none). */
  loaded: boolean;
  /** The lists listener stopped with an error: `lists` may be out of date. */
  failed: boolean;
  /**
   * The lists whose occasions have been answered: by the server, or by an error
   * (the last known occasions are then kept). Until then they may be missing.
   */
  answered: Record<string, true>;
  setLists: (lists: OccasionList[], fromServer: boolean) => void;
  setFailed: (failed: boolean) => void;
  setAnswered: (listId: string, answered: boolean) => void;
  clear: () => void;
}

export const useOccasionListsStore = create<OccasionListsStore>()((set) => ({
  lists: [],
  loaded: false,
  failed: false,
  answered: {},
  setLists: (lists, fromServer) => set((s) => ({ lists, loaded: s.loaded || fromServer, failed: false })),
  setFailed: (failed) => set({ failed }),
  setAnswered: (listId, answered) =>
    set((s) => {
      if (!!s.answered[listId] === answered) return s;
      const next = { ...s.answered };
      if (answered) next[listId] = true;
      else delete next[listId];
      return { answered: next };
    }),
  clear: () => set({ lists: [], loaded: false, failed: false, answered: {} }),
}));

export function useOccasionList(listId: string | undefined | null): OccasionList | undefined {
  return useOccasionListsStore((s) => (listId ? s.lists.find((l) => l.id === listId) : undefined));
}

/**
 * Whether everything the lists hold is known: every list, and every list's
 * occasions. Before that, an occasion missing from the store may just not have
 * arrived, so its reminders must not be cancelled. A listener that failed counts
 * as answered: it keeps what it had and shows the load error.
 */
export function listsSettled(s: Pick<OccasionListsStore, 'lists' | 'loaded' | 'failed' | 'answered'>): boolean {
  if (s.failed) return true;
  return s.loaded && s.lists.every((list) => s.answered[list.id]);
}
