import { create } from 'zustand';

export type Feature = 'credits' | 'warranties' | 'subscriptions' | 'occasions' | 'documents';

const NONE: Record<Feature, boolean> = {
  credits: false,
  warranties: false,
  subscriptions: false,
  occasions: false,
  documents: false,
};

interface SyncStore {
  /**
   * True once the server has confirmed the list (a cached snapshot does not count).
   * Until then an item missing from a store may simply not have arrived yet, and
   * stored dates may be stale, so nothing should be expired or un-scheduled.
   */
  confirmed: Record<Feature, boolean>;
  setConfirmed: (feature: Feature, value: boolean) => void;
}

export const useSyncStore = create<SyncStore>()((set) => ({
  confirmed: NONE,
  setConfirmed: (feature, value) =>
    set((s) => (s.confirmed[feature] === value ? s : { confirmed: { ...s.confirmed, [feature]: value } })),
}));
