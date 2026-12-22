import { create } from 'zustand';
import type { OccasionList } from '@/types/occasionListTypes';

interface OccasionListsStore {
  /** The shared lists the user is in. */
  lists: OccasionList[];
  /** Set once the server has answered (an empty list then really means none). */
  loaded: boolean;
  setLists: (lists: OccasionList[], fromServer: boolean) => void;
  clear: () => void;
}

export const useOccasionListsStore = create<OccasionListsStore>()((set) => ({
  lists: [],
  loaded: false,
  setLists: (lists, fromServer) => set((s) => ({ lists, loaded: s.loaded || fromServer })),
  clear: () => set({ lists: [], loaded: false }),
}));

export function useOccasionList(listId: string | undefined | null): OccasionList | undefined {
  return useOccasionListsStore((s) => (listId ? s.lists.find((l) => l.id === listId) : undefined));
}
