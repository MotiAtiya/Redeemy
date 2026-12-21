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
  /** The listener reported an error and has stopped: the list may be empty or out of date. */
  failed: Record<Feature, boolean>;
  setFailed: (feature: Feature, value: boolean) => void;
  /** Raised by retry(); the listeners re-subscribe when it changes. */
  attempt: number;
  retry: () => void;
}

export const useSyncStore = create<SyncStore>()((set) => ({
  confirmed: NONE,
  setConfirmed: (feature, value) =>
    set((s) => (s.confirmed[feature] === value ? s : { confirmed: { ...s.confirmed, [feature]: value } })),
  failed: NONE,
  setFailed: (feature, value) =>
    set((s) => (s.failed[feature] === value ? s : { failed: { ...s.failed, [feature]: value } })),
  attempt: 0,
  retry: () => set((s) => ({ attempt: s.attempt + 1, failed: NONE })),
}));
